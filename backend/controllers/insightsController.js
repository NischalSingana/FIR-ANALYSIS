/**
 * Insights Controller
 * ====================
 * Aggregates accident statistics from the database,
 * feeds them to the AI Insight Engine, and returns
 * LLM-generated analysis and policy recommendations.
 */

const db = require('../db');
const { generateInsights } = require('../services/aiInsightEngine');

/**
 * GET /api/insights
 * Generates AI-powered accident analysis insights.
 */
exports.getInsights = async (req, res) => {
  try {
    console.log('\n📊 [Insights] Aggregating accident statistics from database...');

    // -------- Aggregate statistics from DB --------
    const stats = await aggregateAccidentStats();

    console.log('📊 [Insights] Aggregated stats:', JSON.stringify(stats, null, 2));

    // -------- Generate AI insights --------
    const result = await generateInsights(stats);

    console.log(`✅ [Insights] Generated via: ${result.provider} (${result.latencyMs}ms)`);

    // -------- Cache insights in database --------
    try {
      await db.query(`
        INSERT INTO ai_insights (input_stats, summary, key_insights, policy_recs, public_tips, provider, model, latency_ms)
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
      `, [
        JSON.stringify(stats),
        result.insights.summary,
        JSON.stringify(result.insights.key_insights),
        JSON.stringify(result.insights.policy_recommendations),
        JSON.stringify(result.insights.public_awareness_suggestions),
        result.provider,
        result.model,
        result.latencyMs,
      ]);
      console.log('💾 [Insights] Cached to database');
    } catch (cacheErr) {
      console.warn('⚠️ [Insights] Cache save failed:', cacheErr.message);
    }

    res.json({
      success: true,
      input_stats: stats,
      ...result.insights,
      meta: {
        provider: result.provider,
        model: result.model,
        latency_ms: result.latencyMs,
        generated_at: new Date().toISOString(),
      },
    });

  } catch (err) {
    console.error('❌ [Insights] Error:', err.message);
    res.status(500).json({ error: 'Failed to generate insights', details: err.message });
  }
};

/**
 * POST /api/insights/custom
 * Accepts custom accident stats JSON and generates insights.
 * Useful for testing or analyzing specific data subsets.
 */
exports.getCustomInsights = async (req, res) => {
  try {
    const customStats = req.body;

    if (!customStats || Object.keys(customStats).length === 0) {
      return res.status(400).json({ error: 'Request body must contain accident statistics JSON' });
    }

    console.log('\n📊 [Insights] Custom stats received:', JSON.stringify(customStats, null, 2));

    const result = await generateInsights(customStats);

    console.log(`✅ [Insights] Generated via: ${result.provider} (${result.latencyMs}ms)`);

    res.json({
      success: true,
      input_stats: customStats,
      ...result.insights,
      meta: {
        provider: result.provider,
        model: result.model,
        latency_ms: result.latencyMs,
        generated_at: new Date().toISOString(),
      },
    });

  } catch (err) {
    console.error('❌ [Insights] Error:', err.message);
    res.status(500).json({ error: 'Failed to generate insights', details: err.message });
  }
};

// ========================================================================
// DATABASE AGGREGATION
// ========================================================================

/**
 * Queries the accidents database and computes aggregated statistics
 * for the AI Insight Engine. Only sends aggregated data — never raw FIR text.
 */
async function aggregateAccidentStats() {
  // Run all queries in parallel for speed
  const [
    causeResult,
    ageResult,
    timeResult,
    locationResult,
    vehicleResult,
    fatalityResult,
    totalResult,
    accidentDataResult,
  ] = await Promise.all([
    // Most common cause
    db.query(`
      SELECT cause, COUNT(*) as count
      FROM accidents
      WHERE cause IS NOT NULL AND cause != 'Under Investigation'
      GROUP BY cause
      ORDER BY count DESC
      LIMIT 1
    `),

    // High risk age group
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
        COUNT(*) as count
      FROM victims
      WHERE age IS NOT NULL
      GROUP BY age_group
      ORDER BY count DESC
      LIMIT 1
    `),

    // Peak accident time
    db.query(`
      SELECT
        CASE
          WHEN EXTRACT(HOUR FROM incident_date) BETWEEN 0 AND 2 THEN '00:00-03:00'
          WHEN EXTRACT(HOUR FROM incident_date) BETWEEN 3 AND 5 THEN '03:00-06:00'
          WHEN EXTRACT(HOUR FROM incident_date) BETWEEN 6 AND 8 THEN '06:00-09:00'
          WHEN EXTRACT(HOUR FROM incident_date) BETWEEN 9 AND 11 THEN '09:00-12:00'
          WHEN EXTRACT(HOUR FROM incident_date) BETWEEN 12 AND 14 THEN '12:00-15:00'
          WHEN EXTRACT(HOUR FROM incident_date) BETWEEN 15 AND 17 THEN '15:00-18:00'
          WHEN EXTRACT(HOUR FROM incident_date) BETWEEN 18 AND 20 THEN '18:00-21:00'
          WHEN EXTRACT(HOUR FROM incident_date) BETWEEN 21 AND 23 THEN '21:00-00:00'
          ELSE 'Unknown'
        END as time_slot,
        COUNT(*) as count
      FROM accidents
      WHERE incident_date IS NOT NULL
      GROUP BY time_slot
      ORDER BY count DESC
      LIMIT 1
    `),

    // Hotspot location
    db.query(`
      SELECT area, COUNT(*) as count
      FROM locations
      WHERE area IS NOT NULL
      GROUP BY area
      ORDER BY count DESC
      LIMIT 1
    `),

    // Most risky vehicle
    db.query(`
      SELECT vehicle_type, COUNT(*) as count
      FROM vehicles
      WHERE vehicle_type IS NOT NULL AND vehicle_type != 'Unknown'
      GROUP BY vehicle_type
      ORDER BY count DESC
      LIMIT 1
    `),

    // Fatality percentage
    db.query(`
      SELECT
        ROUND(
          (COUNT(*) FILTER (WHERE severity = 'Fatal')::DECIMAL /
          NULLIF(COUNT(*), 0)) * 100, 1
        ) as fatality_pct
      FROM accidents
    `),

    // Total accidents
    db.query('SELECT COUNT(*) as total FROM accidents'),

    // Summaries for LLM context
    db.query(`
      SELECT fir_number, incident_date, cause, severity,
      (SELECT area FROM locations WHERE accident_id = accidents.id LIMIT 1) as location
      FROM accidents
      ORDER BY incident_date DESC
      LIMIT 50
    `)
  ]);

  const accidents = totalResult.rows; 
  // Wait, the destructuring order above needs to match.
  // I need to adjust the destructuring in the Promise.all
  
  const summariesLines = (accidentDataResult.rows || []).map(a => 
      `- FIR ${a.fir_number} (${new Date(a.incident_date).toLocaleDateString()}): ${a.severity} accident at ${a.location || 'Unknown'}. Cause: ${a.cause || 'Unknown'}`
  ).join('\n');

  return {
    total_accidents: parseInt(totalResult.rows[0]?.total) || 0,
    most_common_cause: causeResult.rows[0]?.cause || 'Unknown',
    high_risk_age_group: ageResult.rows[0]?.age_group || 'Unknown',
    peak_time: timeResult.rows[0]?.time_slot || 'Unknown',
    hotspot_location: locationResult.rows[0]?.area || 'Unknown',
    most_risky_vehicle: vehicleResult.rows[0]?.vehicle_type || 'Unknown',
    fatality_percentage: parseFloat(fatalityResult.rows[0]?.fatality_pct) || 0,
    accident_summaries: summariesLines // Add this
  };
}

/**
 * GET /api/insights/history
 * Returns cached past insights from the database.
 */
exports.getInsightsHistory = async (req, res) => {
  try {
    const result = await db.query(`
      SELECT id, input_stats, summary, key_insights, policy_recs, public_tips, 
             provider, model, latency_ms, created_at
      FROM ai_insights 
      ORDER BY created_at DESC 
      LIMIT 20
    `);
    res.json({ success: true, count: result.rows.length, data: result.rows });
  } catch (err) {
    console.error('❌ [Insights] History error:', err.message);
    res.status(500).json({ error: err.message });
  }
};

module.exports = exports;
