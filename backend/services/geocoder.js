const axios = require('axios');

/**
 * Geocode an address string using Nominatim (OpenStreetMap)
 * @param {string} address - The address, area, or city to geocode
 * @returns {Promise<{lat: number, lng: number, display_name: string} | null>}
 */
async function geocodeAddress(address) {
    if (!address) return null;

    try {
        // Broaden search to Andhra Pradesh to include outskirts/nearby villages like Chillakallu
        const query = `${address}, Andhra Pradesh, India`;
        console.log(`🗺️  Geocoding: "${query}"`);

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
            const result = geoResponse.data[0];
            return {
                lat: parseFloat(result.lat),
                lng: parseFloat(result.lon),
                display_name: result.display_name
            };
        }
        return null;
    } catch (err) {
        console.error('❌ Geocoding error:', err.message);
        return null;
    }
}

module.exports = { geocodeAddress };
