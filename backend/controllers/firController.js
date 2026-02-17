/**
 * FIR Controller — Upload, Store, and Retrieve Accident Data
 * ===========================================================
 * Handles detailed accident reconstruction, legal analysis, and precise location mapping.
 */

const axios = require('axios');
const fs = require('fs');
const path = require('path');
const db = require('../db');
const { geocodeAddress } = require('../services/geocoder');
const { uploadToR2, deleteFromR2, getFileStream, listR2Files, downloadR2ToLocal } = require('../services/r2Storage');

// ... (existing code)



// ========================================================================
// HELPERS
// ========================================================================
const Groq = require('groq-sdk');

// ========================================================================
// HELPER: AI Analysis
// ========================================================================
async function analyzeFIRText(text) {
    const apiKey = process.env.GROQ_KEY_1 || process.env.GROQ_KEY_2 || process.env.GROQ_API_KEY;
    if (!text || !apiKey) return null;

    try {
        console.log('🧠 Enhancing data with Llama-3 (Groq)...');
        const groq = new Groq({ apiKey });
        
        const prompt = `
            You are a Senior Traffic Safety Analyst reporting directly to the NTR Police Commissioner. 
            Analyze the following FIR text (which may contain OCR errors and multi-lingual content like Telugu).
            Translate any non-English text internally to extract accurate information.
            
            Text:
            """
            ${text.substring(0, 15000)}
            """

            Extract and Analyze the following in STRICT JSON format:

            1. fir_number: The FIR number (e.g., "16/2026").
            2. date_time: Incident date and time in "DD/MM/YYYY HH:MM" format.
            3. cause: A concise technical cause.
            4. severity: Classification based on injuries:
               - "Fatal": Victim died (spot or hospital).
               - "Grievous": Bone fracture, head injury, loss of limb/sight, or hospitalization > 48hrs.
               - "Simple": Abrasions, bruises, pain, minor cuts.
               - "Non-Injury": Only vehicle damage.
            5. location: Object with { 
               "address": "Full extracted address", 
               "area": "SEARCHABLE landmark/village name (e.g. 'Chillakallu', 'Benz Circle'). Priority: 1. Village/Mandal Name, 2. Prominent Landmark.", 
               "city": "City Name (default Vijayawada/NTR District)", 
               "lat": 16.5, "lng": 80.6 
            }. If the text contains GPS coordinates (e.g., 16.123, 80.123), EXTRACT THEM.
            6. victims: List of objects { "age": int, "gender": "Male"/"Female", "injury": "detailed injury description", "name": "..." }.
            7. vehicles: List of objects { "type": "Vehicle type", "number": "Registration number", "driver_name": "..." }.
            8. ai_analysis: Object with the following COMPREHENSIVE structure:
               {
                 "accident_reconstruction": "A detailed 3-4 sentence professional reconstruction of exactly how the accident unfolded. Include vehicle movements, point of impact, and aftermath.",
                 "contributing_factors": ["List 3-5 specific factors like 'Over-speeding above 80 km/h', 'No street lighting at curve', 'Driver fatigue (late night)', 'No helmet worn'"],
                 "road_conditions": "Describe the road type, surface condition, and geometry (e.g., 'Two-lane National Highway, paved surface, curved section near railway bridge')",
                 "visibility": "Light and visibility conditions (e.g., 'Daytime - clear visibility', 'Night - no street lighting', 'Dawn - poor visibility due to fog')",
                 "weather_conditions": "Weather at time of incident (e.g., 'Clear', 'Rainy', 'Foggy', 'Unknown if not stated')",
                 "helmet_seatbelt": "Safety gear usage status (e.g., 'Victim was NOT wearing a helmet', 'Seatbelt usage unknown', 'Rider had no protective gear')",
                 "alcohol_drugs": "Any mention of intoxication (e.g., 'Driver suspected of drunk driving', 'No mention of alcohol', 'Breath test pending')",
                 "speed_analysis": "Speed assessment if inferable (e.g., 'Estimated high speed based on impact severity and skid marks', 'Within speed limit')",
                 "legal_analysis": {
                    "applicable_sections": "List specific IPC and MV Act sections (e.g., 'IPC 304A (Death by negligence), IPC 279 (Rash driving), MV Act 184 (Dangerous driving)')",
                    "charges_explanation": "Brief explanation of why each section applies to this specific case",
                    "penalty_range": "Potential penalties (e.g., 'Imprisonment up to 2 years and/or fine under IPC 304A')"
                 },
                 "recommendations": {
                    "engineering": "2-3 specific infrastructure improvements with location context (e.g., '1. Install reflective road markers at railway bridge curve 2. Add speed breakers 200m before the bridge 3. Install solar-powered warning signage')",
                    "enforcement": "2-3 specific police enforcement actions (e.g., '1. Deploy mobile speed camera unit on NH-65 near Chillakallu 2. Night patrolling at identified stretch 3. Drunk driving checkpoint at Jaggaiahpet junction')",
                    "education": "2-3 awareness campaign suggestions (e.g., '1. Helmet awareness drive targeting two-wheeler riders in Chillakallu 2. School road safety program in Jaggaiahpet mandal 3. Community meeting on NH-65 dangers')"
                 },
                 "emergency_response": "Assessment of emergency response (e.g., 'Victim transported to Government Hospital within 30 minutes', 'Delayed response due to remote location')",
                 "blackspot_prediction": "High/Medium/Low probability with detailed reasoning (e.g., 'HIGH - NH-65 curve near railway bridge has poor lighting, no barriers, and high truck traffic')",
                 "risk_score": 7,
                 "similar_case_pattern": "Brief note on whether this fits a known accident pattern (e.g., 'Matches a pattern of late-night NH accidents involving two-wheelers and heavy vehicles')"
               }

            Return ONLY the generated JSON. Do not include markdown formatting.
        `;

        const chatCompletion = await groq.chat.completions.create({
            messages: [{ role: 'user', content: prompt }],
            model: 'llama-3.3-70b-versatile',
            temperature: 0.1,
            response_format: { type: 'json_object' }
        });

        return JSON.parse(chatCompletion.choices[0].message.content);

    } catch (llmErr) {
        console.error('⚠️ Llama-3 Enhancement failed:', llmErr.message);
        return null;
    }
}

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
        const enhancedData = await analyzeFIRText(data.raw_text);
        
        if (enhancedData) {
             // Merge enhanced data (prefer LLM)
             data = { ...data, ...enhancedData };
             // Ensure victims/vehicles are arrays
             data.victims = Array.isArray(enhancedData.victims) ? enhancedData.victims : data.victims;
             data.vehicles = Array.isArray(enhancedData.vehicles) ? enhancedData.vehicles : data.vehicles;
             data.confidence_score = 0.95; // LLM is usually accurate

             console.log(`✨ Llama-3 Enhanced: FIR#${data.fir_number}, Severity: ${data.severity}, Victims: ${data.victims.length}`);
        }

        // --- FINAL SAFETY CHECK: Reject form headers as data ---
        const boilerplateBlacklist = [
            "reasons for delay in reporting", "s for delay in reporting", "informant", 
            "delay in reporting", "complainant", "ion report", "first information report",
            "p.s.", "police station", "date and time", "landmark"
        ];
        
        if (data.cause) {
            const causeLower = data.cause.toLowerCase().trim();
            if (boilerplateBlacklist.some(bp => causeLower === bp || (causeLower.length < 50 && causeLower.startsWith(bp)))) {
                console.log(`   🚨 SAFETY: Rejecting boilerplate cause: "${data.cause}"`);
                data.cause = "Under Investigation";
            }
        }
        
        if (data.location && data.location.address) {
            const locLower = data.location.address.toLowerCase().trim();
            if (boilerplateBlacklist.some(bp => locLower === bp || (locLower.length < 50 && locLower.startsWith(bp)))) {
                console.log(`   🚨 SAFETY: Rejecting boilerplate location: "${data.location.address}"`);
                data.location.address = data.location.area || "NTR District";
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
                        (fir_number, incident_date, cause, severity, pdf_url, status, confidence_score, ai_analysis, raw_text)
                    VALUES ($1, $2, $3, $4, $5, 'Processed', $6, $7, $8)
                    RETURNING id
                `, [
                    data.fir_number,
                    data.date_time !== 'UNKNOWN' ? parseDate(data.date_time) : null,
                    data.cause,
                    data.severity,
                    pdfUrl,
                    data.confidence_score,
                    data.ai_analysis || null,
                    data.raw_text || null
                ]);
                accidentId = accResult.rows[0].id;

                // Insert location — ALWAYS geocode via Google Maps, never trust AI's lat/lng
                if (data.location) {
                    let geoLat = null;
                    let geoLng = null;

                    // Build the best possible address string for geocoding
                    const fullAddress = [
                        data.location.address,
                        data.location.area,
                        data.location.city
                    ].filter(Boolean).join(', ');

                    if (fullAddress.length > 3) {
                        console.log(`📍 Geocoding location for FIR: "${fullAddress}"`);
                        const geo = await geocodeAddress(fullAddress);
                        if (geo) {
                            geoLat = geo.lat;
                            geoLng = geo.lng;
                            console.log(`   ✅ Geocoded: [${geoLat}, ${geoLng}]`);
                        } else {
                            console.log(`   ❌ Geocoding returned null for: "${fullAddress}"`);
                        }
                    }

                    await client.query(`
                        INSERT INTO locations (accident_id, address, area, city, latitude, longitude)
                        VALUES ($1, $2, $3, $4, $5, $6)
                    `, [
                        accidentId,
                        data.location.address,
                        data.location.area,
                        data.location.city || 'NTR District',
                        geoLat,
                        geoLng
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

        let accidentData = accident.rows[0];

        // CHECK: If AI Analysis is missing but raw_text exists, perform analysis now (Lazy Loading)
        if ((!accidentData.ai_analysis || Object.keys(accidentData.ai_analysis).length === 0) && accidentData.raw_text) {
             console.log(`🔄 Performing lazy AI analysis for Accident #${id}`);
             const enhancedData = await analyzeFIRText(accidentData.raw_text);

             if (enhancedData && enhancedData.ai_analysis) {
                 // Update Database
                 await db.query(`
                    UPDATE accidents 
                    SET ai_analysis = $1, cause = COALESCE(cause, $2), severity = COALESCE(severity, $3)
                    WHERE id = $4
                 `, [
                    enhancedData.ai_analysis, 
                    enhancedData.cause, // fallback update if null
                    enhancedData.severity, // fallback update if null
                    id
                 ]);

                 // Update local object
                 accidentData.ai_analysis = enhancedData.ai_analysis;
                 if (!accidentData.cause) accidentData.cause = enhancedData.cause;
                 if (!accidentData.severity) accidentData.severity = enhancedData.severity;
                 
                 console.log(`✅ Lazy analysis complete & saved for Accident #${id}`);
             }
        }

        // CHECK: If location is missing lat/lng or has default/placeholder coords, re-geocode
        if (location.rows[0]) {
             const loc = location.rows[0];
             const lat = loc.latitude ? parseFloat(loc.latitude) : null;
             const lng = loc.longitude ? parseFloat(loc.longitude) : null;

             // Detect default/placeholder coordinates from AI prompts
             const isDefault = !lat || !lng
                 || (Math.abs(lat - 16.5) < 0.01 && Math.abs(lng - 80.6) < 0.01)   // LLM default
                 || (Math.abs(lat - 16.5062) < 0.01 && Math.abs(lng - 80.648) < 0.01); // Old Vijayawada center

             if (isDefault) {
                 // Build full address for geocoding
                 const parts = [loc.address, loc.area, loc.city].filter(Boolean);
                 let addressStr = parts.join(', ');
                 
                 if (!addressStr || addressStr.length < 5) addressStr = loc.area || loc.city || 'NTR District';
                 
                 console.log(`📍 Re-geocoding (had default coords): "${addressStr}"`);
                 const geo = await geocodeAddress(addressStr);
                 
                 if (geo) {
                     await db.query(`UPDATE locations SET latitude=$1, longitude=$2 WHERE id=$3`, [geo.lat, geo.lng, loc.id]);
                     loc.latitude = geo.lat;
                     loc.longitude = geo.lng;
                     console.log(`✅ Location updated: ${geo.lat}, ${geo.lng}`);
                 } else {
                     console.log(`❌ Geocoding failed for: "${addressStr}"`);
                 }
             }
        }

        res.json({
            success: true,
            data: {
                ...accidentData,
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
// GET /api/accidents/:id/pdf — Download/View Original FIR
// ========================================================================

exports.downloadFIR = async (req, res) => {
    try {
        const { id } = req.params;
        const result = await db.query('SELECT pdf_url, fir_number FROM accidents WHERE id = $1', [id]);

        if (result.rows.length === 0) {
            return res.status(404).json({ error: 'Accident not found' });
        }

        const { pdf_url, fir_number } = result.rows[0];
        if (!pdf_url) {
            return res.status(404).json({ error: 'No PDF attached to this record' });
        }

        console.log(`📂 Attempting to serve PDF: ${pdf_url}`);

        // Strategy 1: Cloudflare R2 (Key or URL)
        const isR2Key = pdf_url.startsWith('fir-pdfs/');
        const isR2Url = pdf_url.includes('r2.cloudflarestorage.com') || 
                       (process.env.R2_PUBLIC_URL && pdf_url.includes(process.env.R2_PUBLIC_URL));

        if (isR2Key || isR2Url) {
            let key = pdf_url;
            if (isR2Url && !isR2Key) {
                const parts = pdf_url.split('/fir-pdfs/');
                if (parts.length > 1) {
                    key = `fir-pdfs/${parts[1]}`;
                }
            }

            console.log(`☁️ Proxying from R2: ${key}`);
            try {
                const stream = await getFileStream(key);
                if (stream) {
                    res.setHeader('Content-Type', 'application/pdf');
                    // Clean up filename for header
                    res.setHeader('Content-Disposition', `inline; filename="FIR_${fir_number.replace(/\//g, '_')}.pdf"`);
                    
                    if (stream.pipe) {
                        return stream.pipe(res);
                    } else {
                        const chunks = [];
                        for await (const chunk of stream) {
                            chunks.push(chunk);
                        }
                        return res.send(Buffer.concat(chunks));
                    }
                }
            } catch (r2Err) {
                console.error('❌ R2 error:', r2Err.message);
                if (isR2Url) return res.redirect(pdf_url);
            }
        }

        // Strategy 2: Local File
        // Check both absolute and relative to project root
        const pathsToTry = [
            pdf_url,
            path.join(__dirname, '..', pdf_url),
            path.join(__dirname, '..', 'uploads', path.basename(pdf_url))
        ];

        for (const p of pathsToTry) {
            if (fs.existsSync(p) && fs.lstatSync(p).isFile()) {
                console.log(`🏠 Serving local file: ${p}`);
                res.setHeader('Content-Type', 'application/pdf');
                res.setHeader('Content-Disposition', `inline; filename="FIR_${fir_number.replace(/\//g, '_')}.pdf"`);
                return fs.createReadStream(p).pipe(res);
            }
        }

        // Strategy 3: External Redirect
        if (pdf_url.startsWith('http')) {
            console.log(`🌐 Redirecting to: ${pdf_url}`);
            return res.redirect(pdf_url);
        }

        res.status(404).json({ error: 'PDF file not found' });
    } catch (err) {
        console.error('❌ downloadFIR error:', err.message);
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
            monthlyRes,
            confidenceRes,
            recentRes,
            victimCountRes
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
                SELECT TO_CHAR(incident_date, 'YYYY-MM') as month, COUNT(*)::int as count
                FROM accidents WHERE incident_date IS NOT NULL
                GROUP BY month ORDER BY month
            `),
            // Average confidence score
            db.query('SELECT ROUND(AVG(confidence_score)::numeric, 2) as avg_confidence FROM accidents WHERE confidence_score > 0'),
            // Recent 5 accidents
            db.query(`
                SELECT a.id, a.fir_number, a.severity, a.cause, a.incident_date, a.created_at,
                       l.area, l.city
                FROM accidents a 
                LEFT JOIN locations l ON l.accident_id = a.id
                ORDER BY a.created_at DESC LIMIT 5
            `),
            // Total victims count
            db.query('SELECT COUNT(*)::int as total FROM victims')
        ]);

        // Compute most dangerous hour
        const peakHour = timeRes.rows.length > 0 
            ? timeRes.rows.reduce((max, row) => row.count > max.count ? row : max, timeRes.rows[0])
            : null;

        // Compute fatality rate
        const totalAccidents = parseInt(totalRes.rows[0]?.total) || 0;
        const fatalCount = severityRes.rows.find(s => s.severity === 'Fatal')?.count || 0;
        const fatalityRate = totalAccidents > 0 ? ((fatalCount / totalAccidents) * 100).toFixed(1) : '0';

        res.json({
            success: true,
            total_accidents: totalAccidents,
            severity: severityRes.rows,
            time_analysis: timeRes.rows,
            top_causes: causeRes.rows,
            age_distribution: ageRes.rows,
            vehicle_types: vehicleRes.rows,
            monthly_trend: monthlyRes.rows,
            avg_confidence: parseFloat(confidenceRes.rows[0]?.avg_confidence) || 0,
            recent_accidents: recentRes.rows,
            total_victims: victimCountRes.rows[0]?.total || 0,
            fatality_rate: parseFloat(fatalityRate),
            peak_hour: peakHour ? { hour: peakHour.hour, count: peakHour.count } : null,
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
            avg_confidence: 0,
            recent_accidents: [],
            total_victims: 0,
            fatality_rate: 0,
            peak_hour: null,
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
// GET /api/trends — Trend analysis data
// ========================================================================

exports.getTrends = async (req, res) => {
    try {
        const [monthlyRes, dayOfWeekRes, severityMonthlyRes] = await Promise.all([
            // Monthly accidents
            db.query(`
                SELECT TO_CHAR(incident_date, 'YYYY-MM') as month, 
                       TO_CHAR(incident_date, 'Mon YYYY') as label,
                       COUNT(*)::int as count
                FROM accidents WHERE incident_date IS NOT NULL
                GROUP BY month, label ORDER BY month
            `),
            // Day of week distribution
            db.query(`
                SELECT EXTRACT(DOW FROM incident_date)::int as day_num,
                       TO_CHAR(incident_date, 'Day') as day_name,
                       COUNT(*)::int as count
                FROM accidents WHERE incident_date IS NOT NULL
                GROUP BY day_num, day_name ORDER BY day_num
            `),
            // Monthly severity breakdown
            db.query(`
                SELECT TO_CHAR(incident_date, 'YYYY-MM') as month,
                       TO_CHAR(incident_date, 'Mon YYYY') as label,
                       severity,
                       COUNT(*)::int as count
                FROM accidents WHERE incident_date IS NOT NULL AND severity IS NOT NULL
                GROUP BY month, label, severity ORDER BY month
            `)
        ]);

        // Process severity monthly data into stacked format
        const severityByMonth = {};
        severityMonthlyRes.rows.forEach((row) => {
            if (!severityByMonth[row.month]) {
                severityByMonth[row.month] = { month: row.month, label: row.label.trim(), Fatal: 0, Grievous: 0, Simple: 0, 'Non-Injury': 0 };
            }
            const key = row.severity;
            if (key in severityByMonth[row.month]) {
                severityByMonth[row.month][key] = row.count;
            }
        });

        res.json({
            success: true,
            monthly: monthlyRes.rows.map((r) => ({ name: r.label.trim(), count: r.count })),
            day_of_week: dayOfWeekRes.rows.map((r) => ({ name: r.day_name.trim(), count: r.count })),
            severity_monthly: Object.values(severityByMonth),
        });
    } catch (err) {
        console.error('❌ getTrends error:', err.message);
        res.status(500).json({ error: err.message });
    }
};

let isBulkProcessingStopped = false;

// ========================================================================
// POST /api/bulk/stop — Stop the active bulk process
// ========================================================================
exports.stopBulkProcess = (req, res) => {
    isBulkProcessingStopped = true;
    console.log('🛑 Bulk processing stop requested');
    res.json({ success: true, message: 'Processing will stop after the current file finishes.' });
};

// ========================================================================
// GET /api/bulk/list — List all PDFs in R2 bucket (preview before processing)
// ========================================================================
exports.listR2FIRs = async (req, res) => {
    try {
        const prefix = req.query.prefix || 'fir-pdfs/';
        const files = await listR2Files(prefix);

        // Check which ones are already processed
        const existingRes = await db.query('SELECT pdf_url FROM accidents');
        const existingUrls = new Set(existingRes.rows.map(r => r.pdf_url));

        const enriched = files.map(f => ({
            ...f,
            already_processed: existingUrls.has(f.key) || 
                [...existingUrls].some(url => url && url.includes(path.basename(f.key))),
        }));

        const unprocessed = enriched.filter(f => !f.already_processed);

        res.json({
            success: true,
            total: files.length,
            already_processed: files.length - unprocessed.length,
            to_process: unprocessed.length,
            files: enriched,
        });
    } catch (err) {
        console.error('❌ listR2FIRs error:', err.message);
        res.status(500).json({ error: err.message });
    }
};

// ========================================================================
// POST /api/bulk/process — Bulk process all unprocessed PDFs from R2
// ========================================================================
exports.bulkProcessFromR2 = async (req, res) => {
    try {
        const prefix = req.body.prefix || 'fir-pdfs/';
        const batchSize = Math.min(parseInt(req.body.batch_size) || 50, 1000); // 1000 limit for 8GB server
        const delayMs = parseInt(req.body.delay_ms) || 2000; // Delay between files (rate limiting)

        console.log(`\n${'='.repeat(60)}`);
        console.log(`🚀 BULK PROCESSING — Fetching PDFs from R2 (prefix: ${prefix})`);
        console.log(`   Batch size: ${batchSize}, Delay: ${delayMs}ms`);
        console.log(`${'='.repeat(60)}\n`);

        // Initialize stop flag
        isBulkProcessingStopped = false;

        // Step 1: List all PDFs in bucket
        const allFiles = await listR2Files(prefix);
        if (allFiles.length === 0) {
            return res.json({ success: true, message: 'No PDFs found in R2 bucket', total: 0 });
        }

        // Step 2: Get already processed files
        const existingRes = await db.query('SELECT pdf_url FROM accidents');
        const existingUrls = new Set(existingRes.rows.map(r => r.pdf_url));

        const unprocessed = allFiles.filter(f => {
            const basename = path.basename(f.key);
            return !existingUrls.has(f.key) && 
                   ![...existingUrls].some(url => url && url.includes(basename));
        });

        console.log(`📊 Total PDFs: ${allFiles.length}, Already processed: ${allFiles.length - unprocessed.length}, To process: ${unprocessed.length}`);

        if (unprocessed.length === 0) {
            return res.json({ 
                success: true, 
                message: 'All PDFs are already processed!',
                total: allFiles.length,
                already_processed: allFiles.length,
                newly_processed: 0,
            });
        }

        // Step 3: Process in batches
        const batch = unprocessed.slice(0, batchSize);
        const results = { processed: 0, failed: 0, errors: [] };
        const aiServiceUrl = process.env.AI_SERVICE_URL || 'http://localhost:8000/process_fir';

        // Send initial response that processing has started
        // For large batches, we'll process async and return immediately
        if (batch.length > 10) {
            res.json({
                success: true,
                message: `Processing ${batch.length} FIRs in background. Check /api/stats for progress.`,
                total_in_bucket: allFiles.length,
                queued: batch.length,
                already_processed: allFiles.length - unprocessed.length,
            });
        }

        for (let i = 0; i < batch.length; i++) {
            if (isBulkProcessingStopped) {
                console.log('🛑 Bulk processing HAMMER STOPPED');
                break;
            }
            const file = batch[i];
            const progress = `[${i + 1}/${batch.length}]`;
            
            try {
                console.log(`\n${progress} 📄 Processing: ${file.key}`);

                // Download from R2 to temp
                const download = await downloadR2ToLocal(file.key, path.join(__dirname, '../temp'));
                if (!download.success) {
                    results.failed++;
                    results.errors.push({ file: file.key, error: 'Download failed' });
                    continue;
                }

                // Send to AI service
                const FormData = require('form-data');
                const form = new FormData();
                form.append('file', fs.createReadStream(download.localPath));

                console.log(`${progress} 🤖 Sending to AI service...`);
                const aiResponse = await axios.post(aiServiceUrl, form, {
                    headers: { ...form.getHeaders() },
                    timeout: 120000,
                });

                let data = aiResponse.data;
                console.log(`${progress} ✅ AI extracted: FIR#${data.fir_number}, Severity: ${data.severity}`);

                // Enhance with Llama-3
                const enhancedData = await analyzeFIRText(data.raw_text);
                if (enhancedData) {
                    data = { ...data, ...enhancedData };
                    data.victims = Array.isArray(enhancedData.victims) ? enhancedData.victims : data.victims;
                    data.vehicles = Array.isArray(enhancedData.vehicles) ? enhancedData.vehicles : data.vehicles;
                    data.confidence_score = 0.95;
                    console.log(`${progress} ✨ Llama-3 enhanced`);
                }

                // --- FINAL SAFETY CHECK: Reject form headers as data ---
                const boilerplateBlacklist = [
                    "reasons for delay in reporting", "s for delay in reporting", "informant", 
                    "delay in reporting", "complainant", "ion report", "first information report",
                    "p.s.", "police station", "date and time", "landmark"
                ];
                
                if (data.cause) {
                    const causeLower = data.cause.toLowerCase().trim();
                    if (boilerplateBlacklist.some(bp => causeLower === bp || (causeLower.length < 50 && causeLower.startsWith(bp)))) {
                        data.cause = "Under Investigation";
                    }
                }
                
                if (data.location && data.location.address) {
                    const locLower = data.location.address.toLowerCase().trim();
                    if (boilerplateBlacklist.some(bp => locLower === bp || (locLower.length < 50 && locLower.startsWith(bp)))) {
                        data.location.address = data.location.area || "NTR District";
                    }
                }

                // Build R2 public URL
                const publicUrl = process.env.R2_PUBLIC_URL
                    ? `${process.env.R2_PUBLIC_URL}/${file.key}`
                    : file.key;

                // Save to database
                const client = await db.pool.connect();
                try {
                    await client.query('BEGIN');

                    const accResult = await client.query(`
                        INSERT INTO accidents 
                            (fir_number, incident_date, cause, severity, pdf_url, status, confidence_score, ai_analysis, raw_text)
                        VALUES ($1, $2, $3, $4, $5, 'Processed', $6, $7, $8)
                        RETURNING id
                    `, [
                        data.fir_number,
                        data.date_time !== 'UNKNOWN' ? parseDate(data.date_time) : null,
                        data.cause,
                        data.severity,
                        publicUrl,
                        data.confidence_score,
                        data.ai_analysis || null,
                        data.raw_text || null
                    ]);
                    const accidentId = accResult.rows[0].id;

                    // Geocode and insert location
                    if (data.location) {
                        let geoLat = null;
                        let geoLng = null;

                        const fullAddress = [
                            data.location.address,
                            data.location.area,
                            data.location.city
                        ].filter(Boolean).join(', ');

                        if (fullAddress.length > 3) {
                            console.log(`${progress} 📍 Geocoding: "${fullAddress}"`);
                            const geo = await geocodeAddress(fullAddress);
                            if (geo) {
                                geoLat = geo.lat;
                                geoLng = geo.lng;
                                console.log(`${progress}    ✅ [${geoLat}, ${geoLng}]`);
                            }
                        }

                        await client.query(`
                            INSERT INTO locations (accident_id, address, area, city, latitude, longitude)
                            VALUES ($1, $2, $3, $4, $5, $6)
                        `, [
                            accidentId,
                            data.location.address,
                            data.location.area,
                            data.location.city || 'NTR District',
                            geoLat,
                            geoLng
                        ]);
                    }

                    // Insert victims
                    if (data.victims && data.victims.length > 0) {
                        for (const v of data.victims) {
                            await client.query(`
                                INSERT INTO victims (accident_id, age, gender, injury_severity, is_fatality, victim_name)
                                VALUES ($1, $2, $3, $4, $5, $6)
                            `, [accidentId, v.age, v.gender, v.injury, data.severity === 'Fatal', v.name || null]);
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
                    results.processed++;
                    console.log(`${progress} 💾 Saved: accident_id=${accidentId}`);
                } catch (dbErr) {
                    await client.query('ROLLBACK');
                    results.failed++;
                    results.errors.push({ file: file.key, error: `DB error: ${dbErr.message}` });
                    console.error(`${progress} ❌ DB error: ${dbErr.message}`);
                } finally {
                    client.release();
                }

                // Clean up temp file
                try { fs.unlinkSync(download.localPath); } catch (e) {}

                // Rate limit delay
                if (i < batch.length - 1) {
                    await new Promise(r => setTimeout(r, delayMs));
                }

            } catch (fileErr) {
                results.failed++;
                results.errors.push({ file: file.key, error: fileErr.message });
                console.error(`${progress} ❌ Failed: ${fileErr.message}`);
            }
        }

        console.log(`\n${'='.repeat(60)}`);
        console.log(`🏁 BULK PROCESSING COMPLETE`);
        console.log(`   ✅ Processed: ${results.processed}`);
        console.log(`   ❌ Failed: ${results.failed}`);
        console.log(`${'='.repeat(60)}\n`);

        // If we haven't already sent response (small batch)
        if (batch.length <= 10) {
            res.json({
                success: true,
                total_in_bucket: allFiles.length,
                already_processed: allFiles.length - unprocessed.length,
                newly_processed: results.processed,
                failed: results.failed,
                errors: results.errors.slice(0, 20), // Only show first 20 errors
                remaining: unprocessed.length - batch.length,
            });
        }

    } catch (err) {
        console.error('❌ bulkProcessFromR2 error:', err.message);
        if (!res.headersSent) {
            res.status(500).json({ error: err.message });
        }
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
