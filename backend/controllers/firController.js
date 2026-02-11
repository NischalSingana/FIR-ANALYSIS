/**
 * FIR Controller — Upload, Store, and Retrieve Accident Data
 * ===========================================================
 */

const axios = require('axios');
const fs = require('fs');
const path = require('path');
const db = require('../db');
const { uploadToR2, deleteFromR2 } = require('../services/r2Storage');
const Groq = require('groq-sdk');

// ========================================================================
// POST /api/upload — Process FIR and save to database
// ========================================================================

exports.uploadFIR = async (req, res) => {
    try {
        if (!req.file) {
            return res.status(400).json({ error: 'No file uploaded.' });
        }

        const filePath = req.file.path;
        const fileName = req.file.filename;

        // Step 1: Send file to AI Service for OCR + NLP
        const FormData = require('form-data');
        const form = new FormData();
        form.append('file', fs.createReadStream(filePath));

        const aiServiceUrl = process.env.AI_SERVICE_URL || 'http://localhost:8000/process_fir';
        console.log(`\n📤 Sending ${fileName} to AI service...`);

        const aiResponse = await axios.post(aiServiceUrl, form, {
            headers: { ...form.getHeaders() },
            timeout: 120000,
        });

        let data = aiResponse.data;
        console.log(`✅ AI extracted (Basic): FIR#${data.fir_number}, Severity: ${data.severity}`);

        // Step 1.5: Enhance with Llama-3 (Groq) if raw_text is available
        const apiKey = process.env.GROQ_KEY_1 || process.env.GROQ_KEY_2 || process.env.GROQ_API_KEY;
        if (data.raw_text && apiKey) {
            try {
                console.log('🧠 Enhancing data with Llama-3 (Groq)...');
                const groq = new Groq({ apiKey });
                
                const prompt = `
                    You are an expert legal data analyst. Analyze the following FIR text (which may contain OCR errors) and extract structured accident data in STRICT JSON format.
                    
                    Text:
                    """
                    ${data.raw_text.substring(0, 15000)}
                    """

                    Extract the following:
                    1. fir_number: The FIR number (e.g., "16/2026").
                    2. date_time: Incident date and time in "DD/MM/YYYY HH:MM" format.
                    3. cause: Detailed reason for the accident (e.g., "Rash and negligent driving", "Drunk driving").
                    4. severity: "Fatal", "Grievous", "Simple", or "Unknown".
                    5. location: Object with { "address": "...", "area": "...", "city": "Vijayawada", "lat": 16.5, "lng": 80.6 }. Estimate lat/lng if possible, else use default Vijayawada (16.5062, 80.6480).
                    6. victims: List of objects { "age": int, "gender": "Male"/"Female", "injury": "...", "name": "..." }.
                    8. ai_analysis: Object with { "contributing_factors": ["..."], "preventative_measure": "...", "severity_justification": "..." }.

                    Return ONLY the JSON object. Do not include markdown formatting.
                `;

                const chatCompletion = await groq.chat.completions.create({
                    messages: [{ role: 'user', content: prompt }],
                    model: 'llama-3.3-70b-versatile',
                    temperature: 0.1,
                    response_format: { type: 'json_object' }
                });

                const enhancedData = JSON.parse(chatCompletion.choices[0].message.content);
                
                // Merge enhanced data (prefer LLM)
                data = { ...data, ...enhancedData };
                // Ensure victims/vehicles are arrays
                data.victims = Array.isArray(enhancedData.victims) ? enhancedData.victims : data.victims;
                data.vehicles = Array.isArray(enhancedData.vehicles) ? enhancedData.vehicles : data.vehicles;
                data.confidence_score = 0.95; // LLM is usually accurate

                console.log(`✨ Llama-3 Enhanced: FIR#${data.fir_number}, Severity: ${data.severity}, Victims: ${data.victims.length}`);

            } catch (llmErr) {
               console.error('⚠️ Llama-3 Enhancement failed:', llmErr.message);
            }
        }

        // Step 2: Upload PDF to Cloudflare R2
        let pdfUrl = filePath;
        let r2Key = null;
        try {
            const r2Result = await uploadToR2(filePath, req.file.originalname);
            if (r2Result.success) {
                pdfUrl = r2Result.url;
                r2Key = r2Result.key;
                console.log(`☁️  PDF stored in R2: ${r2Result.key}`);
                // Clean up local file after successful R2 upload
                fs.unlink(filePath, () => {});
            } else {
                console.log(`⚠️  R2 upload skipped: ${r2Result.error}, keeping local file`);
            }
        } catch (r2Err) {
            console.error('⚠️  R2 upload error (continuing with local):', r2Err.message);
        }

        // Step 3: Save to Database
        let dbSaved = false;
        let accidentId = null;

        try {
            const client = await db.pool.connect();
            try {
                await client.query('BEGIN');

                // Insert accident
                const accResult = await client.query(`
                    INSERT INTO accidents 
                        (fir_number, incident_date, cause, severity, pdf_url, status, confidence_score, ai_analysis)
                    VALUES ($1, $2, $3, $4, $5, 'Processed', $6, $7)
                    RETURNING id
                `, [
                    data.fir_number,
                    data.date_time !== 'UNKNOWN' ? parseDate(data.date_time) : null,
                    data.cause,
                    data.severity,
                    pdfUrl,
                    data.confidence_score,
                    data.ai_analysis || null
                ]);
                accidentId = accResult.rows[0].id;

                // Insert location
                if (data.location) {
                    await client.query(`
                        INSERT INTO locations (accident_id, address, area, city, latitude, longitude)
                        VALUES ($1, $2, $3, $4, $5, $6)
                    `, [
                        accidentId,
                        data.location.address,
                        data.location.area,
                        data.location.city,
                        data.location.lat,
                        data.location.lng
                    ]);
                }

                if (data.victims && data.victims.length > 0) {
                    for (const v of data.victims) {
                        await client.query(`
                            INSERT INTO victims (accident_id, age, gender, injury_severity, is_fatality, victim_name)
                            VALUES ($1, $2, $3, $4, $5, $6)
                        `, [
                            accidentId,
                            v.age,
                            v.gender,
                            v.injury,
                            data.severity === 'Fatal',
                            v.name || null
                        ]);
                    }
                }

                // Insert vehicles
                if (data.vehicles && data.vehicles.length > 0) {
                    for (const v of data.vehicles) {
                        await client.query(`
                            INSERT INTO vehicles (accident_id, vehicle_type, vehicle_number, driver_name)
                            VALUES ($1, $2, $3, $4)
                        `, [accidentId, v.type, v.number, v.driver_name]);
                    }
                }

                await client.query('COMMIT');
                dbSaved = true;
                console.log(`💾 Saved to database: accident_id=${accidentId}`);

            } catch (dbErr) {
                await client.query('ROLLBACK');
                console.error('❌ DB transaction error:', dbErr.message);
            } finally {
                client.release();
            }
        } catch (connErr) {
            console.error('❌ DB connection error:', connErr.message);
        }

        res.json({
            success: true,
            message: dbSaved ? 'FIR Processed & Saved Successfully' : 'FIR Processed (DB save failed)',
            db_saved: dbSaved,
            accident_id: accidentId,
            data,
        });

    } catch (error) {
        console.error('❌ Error processing FIR:', error.message);
        if (error.code === 'ECONNREFUSED') {
            return res.status(503).json({ error: 'AI Service is not running. Start it on port 8000.' });
        }
        res.status(500).json({ error: 'Failed to process FIR', details: error.message });
    }
};

// ========================================================================
// GET /api/accidents — List all accidents with location info
// ========================================================================

exports.getAccidents = async (req, res) => {
    try {
        const result = await db.query(`
            SELECT 
                a.id, a.fir_number, a.incident_date, a.cause, a.severity,
                a.status, a.confidence_score, a.created_at,
                l.address, l.area, l.city, l.latitude, l.longitude,
                (SELECT COUNT(*) FROM victims v WHERE v.accident_id = a.id) as victim_count,
                (SELECT COUNT(*) FROM vehicles vh WHERE vh.accident_id = a.id) as vehicle_count
            FROM accidents a
            LEFT JOIN locations l ON l.accident_id = a.id
            ORDER BY a.created_at DESC
        `);
        res.json({ success: true, count: result.rows.length, data: result.rows });
    } catch (err) {
        console.error('❌ getAccidents error:', err.message);
        res.status(500).json({ error: err.message });
    }
};

// ========================================================================
// GET /api/accidents/:id — Full accident detail with all relations
// ========================================================================

exports.getAccidentById = async (req, res) => {
    try {
        const { id } = req.params;
        const [accident, location, victims, vehicles] = await Promise.all([
            db.query('SELECT * FROM accidents WHERE id = $1', [id]),
            db.query('SELECT * FROM locations WHERE accident_id = $1', [id]),
            db.query('SELECT * FROM victims WHERE accident_id = $1', [id]),
            db.query('SELECT * FROM vehicles WHERE accident_id = $1', [id]),
        ]);

        if (accident.rows.length === 0) {
            return res.status(404).json({ error: 'Accident not found' });
        }

        res.json({
            success: true,
            data: {
                ...accident.rows[0],
                location: location.rows[0] || null,
                victims: victims.rows,
                vehicles: vehicles.rows,
            },
        });
    } catch (err) {
        console.error('❌ getAccidentById error:', err.message);
        res.status(500).json({ error: err.message });
    }
};

// ========================================================================
// GET /api/stats — Aggregated statistics for dashboard
// ========================================================================

exports.getStats = async (req, res) => {
    try {
        const [
            totalRes,
            severityRes,
            timeRes,
            causeRes,
            ageRes,
            vehicleRes,
            monthlyRes
        ] = await Promise.all([
            db.query('SELECT COUNT(*) as total FROM accidents'),
            db.query('SELECT severity, COUNT(*)::int as count FROM accidents GROUP BY severity ORDER BY count DESC'),
            db.query(`
                SELECT EXTRACT(HOUR FROM incident_date)::int as hour, COUNT(*)::int as count
                FROM accidents WHERE incident_date IS NOT NULL
                GROUP BY hour ORDER BY hour
            `),
            db.query(`
                SELECT cause, COUNT(*)::int as count FROM accidents 
                WHERE cause IS NOT NULL AND cause != 'Under Investigation'
                GROUP BY cause ORDER BY count DESC LIMIT 10
            `),
            db.query(`
                SELECT 
                    CASE
                        WHEN age BETWEEN 0 AND 17 THEN '0-17'
                        WHEN age BETWEEN 18 AND 25 THEN '18-25'
                        WHEN age BETWEEN 26 AND 35 THEN '26-35'
                        WHEN age BETWEEN 36 AND 50 THEN '36-50'
                        WHEN age > 50 THEN '50+'
                        ELSE 'Unknown'
                    END as age_group,
                    COUNT(*)::int as count
                FROM victims WHERE age IS NOT NULL
                GROUP BY age_group ORDER BY count DESC
            `),
            db.query(`
                SELECT vehicle_type, COUNT(*)::int as count FROM vehicles
                WHERE vehicle_type IS NOT NULL AND vehicle_type != 'Unknown'
                GROUP BY vehicle_type ORDER BY count DESC
            `),
            db.query(`
                SELECT TO_CHAR(created_at, 'YYYY-MM') as month, COUNT(*)::int as count
                FROM accidents
                GROUP BY month ORDER BY month
            `)
        ]);

        res.json({
            success: true,
            total_accidents: parseInt(totalRes.rows[0]?.total) || 0,
            severity: severityRes.rows,
            time_analysis: timeRes.rows,
            top_causes: causeRes.rows,
            age_distribution: ageRes.rows,
            vehicle_types: vehicleRes.rows,
            monthly_trend: monthlyRes.rows,
        });
    } catch (err) {
        console.error('❌ getStats error:', err.message);
        res.json({
            success: true,
            total_accidents: 0,
            severity: [],
            time_analysis: [],
            top_causes: [],
            age_distribution: [],
            vehicle_types: [],
            monthly_trend: [],
        });
    }
};

// ========================================================================
// DELETE /api/accidents/:id — Delete an accident record
// ========================================================================

exports.deleteAccident = async (req, res) => {
    try {
        const { id } = req.params;

        // Get file path/url before deleting
        const fileRes = await db.query('SELECT pdf_url FROM accidents WHERE id = $1', [id]);
        
        if (fileRes.rows.length === 0) {
            return res.status(404).json({ error: 'Accident not found' });
        }

        const pdfUrl = fileRes.rows[0].pdf_url;

        // Delete from DB
        await db.query('DELETE FROM accidents WHERE id = $1', [id]);

        // Cleanup file
        if (pdfUrl) {
            if (pdfUrl.includes('r2.cloudflarestorage.com') || (process.env.R2_PUBLIC_URL && pdfUrl.includes(process.env.R2_PUBLIC_URL))) {
                // It's an R2 URL — extract key
                // Key format: .../fir-pdfs/timestamp-filename.pdf
                const parts = pdfUrl.split('/fir-pdfs/');
                if (parts.length > 1) {
                    const key = `fir-pdfs/${parts[1]}`;
                    await deleteFromR2(key);
                }
            } else {
                // It's a local file path
                if (fs.existsSync(pdfUrl)) {
                    fs.unlink(pdfUrl, (err) => {
                        if (err) console.error('❌ Failed to delete local file:', err);
                        else console.log('🗑️  Deleted local file:', pdfUrl);
                    });
                }
            }
        }

        res.json({ success: true, message: `Accident ${id} deleted` });
    } catch (err) {
        console.error('❌ deleteAccident error:', err.message);
        res.status(500).json({ error: err.message });
    }
};

// ========================================================================
// GET /api/search?q=keyword — Search across FIR data
// ========================================================================

exports.searchAccidents = async (req, res) => {
    try {
        const { q } = req.query;
        if (!q || q.trim().length < 2) {
            return res.status(400).json({ error: 'Search query must be at least 2 characters' });
        }

        const searchTerm = `%${q.trim()}%`;
        const result = await db.query(`
            SELECT DISTINCT a.id, a.fir_number, a.incident_date, a.cause, a.severity,
                   a.confidence_score, a.created_at,
                   l.address, l.area, l.city
            FROM accidents a
            LEFT JOIN locations l ON l.accident_id = a.id
            LEFT JOIN victims v ON v.accident_id = a.id
            LEFT JOIN vehicles vh ON vh.accident_id = a.id
            WHERE 
                a.fir_number ILIKE $1 OR
                a.cause ILIKE $1 OR
                a.severity ILIKE $1 OR
                l.address ILIKE $1 OR
                l.area ILIKE $1 OR
                l.city ILIKE $1 OR
                vh.vehicle_number ILIKE $1 OR
                vh.vehicle_type ILIKE $1
            ORDER BY a.created_at DESC
            LIMIT 50
        `, [searchTerm]);

        res.json({ success: true, count: result.rows.length, query: q, data: result.rows });
    } catch (err) {
        console.error('❌ searchAccidents error:', err.message);
        res.status(500).json({ error: err.message });
    }
};

// ========================================================================
// HELPERS
// ========================================================================

function parseDate(dateStr) {
    if (!dateStr || dateStr === 'UNKNOWN') return null;
    // Try DD-MM-YYYY or DD/MM/YYYY format
    const match = dateStr.match(/(\d{1,2})[-/](\d{1,2})[-/](\d{2,4})\s*(\d{1,2}):?(\d{2})?/);
    if (match) {
        let [, day, month, year, hour, minute] = match;
        if (year.length === 2) year = '20' + year;
        return new Date(year, month - 1, day, hour || 0, minute || 0);
    }
    // Fallback: let JS try
    const d = new Date(dateStr);
    return isNaN(d.getTime()) ? null : d;
}
