const axios = require('axios');

/**
 * Known area coordinates in Vijayawada and surroundings.
 * These provide accurate fallback when Nominatim can't resolve specific addresses.
 */
const KNOWN_AREAS = {
    'ayyappa nagar': { lat: 16.5125, lng: 80.6325 },
    'yanamalakuduru': { lat: 16.5080, lng: 80.6290 },
    'benz circle': { lat: 16.4996, lng: 80.6634 },
    'governorpet': { lat: 16.5157, lng: 80.6229 },
    'gandhi nagar': { lat: 16.5097, lng: 80.6371 },
    'labbipet': { lat: 16.5088, lng: 80.6412 },
    'moghalrajpuram': { lat: 16.5137, lng: 80.6361 },
    'patamata': { lat: 16.4962, lng: 80.6585 },
    'auto nagar': { lat: 16.4886, lng: 80.6711 },
    'krishna lanka': { lat: 16.5224, lng: 80.6107 },
    'machavaram': { lat: 16.5285, lng: 80.6175 },
    'gunadala': { lat: 16.5253, lng: 80.6357 },
    'suryaraopet': { lat: 16.5101, lng: 80.6266 },
    'kothapet': { lat: 16.5077, lng: 80.6440 },
    'ashok nagar': { lat: 16.5021, lng: 80.6520 },
    'penamaluru': { lat: 16.4700, lng: 80.6750 },
    'kanuru': { lat: 16.4850, lng: 80.7010 },
    'tadepalli': { lat: 16.4740, lng: 80.6050 },
    'mangalagiri': { lat: 16.4310, lng: 80.5680 },
    'nunna': { lat: 16.4420, lng: 80.5990 },
    'poranki': { lat: 16.4890, lng: 80.5760 },
    'gannavaram': { lat: 16.5430, lng: 80.8040 },
    'ibrahimpatnam': { lat: 16.5780, lng: 80.5160 },
    'mylavaram': { lat: 16.7490, lng: 80.6560 },
    'kondapalli': { lat: 16.6180, lng: 80.5330 },
    'chillakallu': { lat: 16.5940, lng: 80.4780 },
    'vuyyuru': { lat: 16.3670, lng: 80.8460 },
    'jaggayyapeta': { lat: 16.8920, lng: 80.0980 },
    'tiruvuru': { lat: 16.9060, lng: 80.6120 },
    'nandigama': { lat: 16.7720, lng: 80.2860 },
    'eluru road': { lat: 16.5050, lng: 80.5900 },
    'bandar road': { lat: 16.4980, lng: 80.6900 },
    'prakasam barrage': { lat: 16.5140, lng: 80.6120 },
    'mv road': { lat: 16.5100, lng: 80.6350 },
    'mg road': { lat: 16.5120, lng: 80.6320 },
    'one town': { lat: 16.5130, lng: 80.6200 },
    'three town': { lat: 16.5060, lng: 80.6400 },
    'two town': { lat: 16.5090, lng: 80.6300 },
    'ring road': { lat: 16.4900, lng: 80.6500 },
    'nh16': { lat: 16.4950, lng: 80.6600 },
    'national highway': { lat: 16.4950, lng: 80.6600 },
    'seethanagaram': { lat: 16.5200, lng: 80.6050 },
    'undavalli': { lat: 16.4940, lng: 80.5780 },
    'payakapuram': { lat: 16.5170, lng: 80.6470 },
    'wynchipet': { lat: 16.5140, lng: 80.6170 },
    'chuttugunta': { lat: 16.5080, lng: 80.6370 },
    'ajit singh nagar': { lat: 16.4970, lng: 80.6480 },
    'satyanarayanapuram': { lat: 16.5210, lng: 80.6340 },
    'vidyadharapuram': { lat: 16.5050, lng: 80.6540 },
    'ram nagar': { lat: 16.5030, lng: 80.6550 },
};

// Vijayawada city center (proper center, not near Amaravati)
const VIJAYAWADA_CENTER = { lat: 16.5062, lng: 80.6480 };

/**
 * Try to match a known area from the address string
 */
function matchKnownArea(address) {
    if (!address) return null;
    const lower = address.toLowerCase();
    
    // Try exact area matches (longest match first for specificity)
    const sortedAreas = Object.entries(KNOWN_AREAS)
        .sort((a, b) => b[0].length - a[0].length);
    
    for (const [area, coords] of sortedAreas) {
        if (lower.includes(area)) {
            console.log(`   📍 Matched known area: "${area}"`);
            return coords;
        }
    }
    return null;
}

/**
 * Geocode an address string using multiple strategies:
 * 1. Match against known Vijayawada area database
 * 2. Nominatim with full address
 * 3. Nominatim with just area + city
 * 4. Fallback to Vijayawada center
 */
async function geocodeAddress(address) {
    if (!address) return null;

    // Strategy 1: Known area lookup (instant, most accurate for local areas)
    const knownCoords = matchKnownArea(address);
    if (knownCoords) {
        // Add small random offset so pins don't stack exactly
        const offset = () => (Math.random() - 0.5) * 0.003;
        return {
            lat: knownCoords.lat + offset(),
            lng: knownCoords.lng + offset(),
            display_name: address
        };
    }

    // Strategy 2: Nominatim with full address
    try {
        const query = `${address}, Vijayawada, Andhra Pradesh, India`;
        console.log(`🗺️  Geocoding: "${query}"`);

        const result = await nominatimSearch(query);
        if (result) {
            // Validate result is within reasonable bounds (Krishna district area)
            if (result.lat >= 16.2 && result.lat <= 17.1 && result.lng >= 80.0 && result.lng <= 81.0) {
                return result;
            }
            console.log(`   ⚠️ Result outside Krishna district bounds, trying simpler query...`);
        }

        // Strategy 3: Try with just area/city parts
        const simpleParts = extractAreaFromAddress(address);
        if (simpleParts) {
            const simpleQuery = `${simpleParts}, Vijayawada, Andhra Pradesh, India`;
            console.log(`   🔄 Retrying with: "${simpleQuery}"`);
            const simpleResult = await nominatimSearch(simpleQuery);
            if (simpleResult && simpleResult.lat >= 16.2 && simpleResult.lat <= 17.1) {
                return simpleResult;
            }
        }

        console.log(`   ❌ Could not geocode, using Vijayawada center`);
        return null;
    } catch (err) {
        console.error('❌ Geocoding error:', err.message);
        return null;
    }
}

/**
 * Extract area name from a complex address
 */
function extractAreaFromAddress(address) {
    if (!address) return null;
    // Remove common prefixes like "Opp.", "Near", "Behind" etc.
    const cleaned = address
        .replace(/^(opp\.?|opposite|near|behind|beside|adj\.?|adjacent)\s+/i, '')
        .replace(/,\s*/g, ', ')
        .trim();
    
    // Get the last meaningful part (usually the area name)
    const parts = cleaned.split(',').map(p => p.trim()).filter(p => p.length > 2);
    if (parts.length >= 2) {
        // Return the second-to-last part (likely the area name)
        return parts[parts.length - 2];
    }
    return parts[0] || null;
}

/**
 * Search Nominatim
 */
async function nominatimSearch(query) {
    const geoResponse = await axios.get('https://nominatim.openstreetmap.org/search', {
        params: {
            q: query,
            format: 'json',
            limit: 1,
            countrycodes: 'in',
        },
        headers: {
            'User-Agent': 'FIR-Analysis-System/1.0',
        },
        timeout: 10000,
    });

    if (geoResponse.data && geoResponse.data.length > 0) {
        const r = geoResponse.data[0];
        console.log(`   ✅ Found: ${r.display_name} [${r.lat}, ${r.lon}]`);
        return {
            lat: parseFloat(r.lat),
            lng: parseFloat(r.lon),
            display_name: r.display_name
        };
    }
    return null;
}

module.exports = { geocodeAddress, matchKnownArea, VIJAYAWADA_CENTER };
