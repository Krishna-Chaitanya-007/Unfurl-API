const express = require('express');
const cors = require('cors');
const axios = require('axios');
const cheerio = require('cheerio');
const app = express();
const port = process.env.PORT || 3000;

app.use(cors());
app.use(express.json());

// --- 1. SECURITY (RapidAPI Guard) ---
const checkRapidAPISecret = (req, res, next) => {
    if (process.env.NODE_ENV !== 'production') return next(); // Skip on localhost

    const rapidApiSecret = req.get('X-RapidAPI-Proxy-Secret');
    const mySecret = process.env.RAPIDAPI_SECRET; 
    
    if (rapidApiSecret !== mySecret) {
        return res.status(401).json({ error: 'Unauthorized.' });
    }
    next();
};

// --- 2. THE SCRAPER LOGIC ---
app.get('/preview', checkRapidAPISecret, async (req, res) => {
    const targetUrl = req.query.url;

    // Validation
    if (!targetUrl) {
        return res.status(400).json({ error: 'Please provide a URL parameter (e.g., ?url=https://github.com)' });
    }

    try {
        // A. Fetch the HTML
        // We set a 'User-Agent' so websites think we are a Chrome browser, not a bot.
        const { data } = await axios.get(targetUrl, {
            headers: { 
                'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/91.0.4472.124 Safari/537.36' 
            },
            timeout: 5000 // Stop waiting after 5 seconds
        });

        // B. Load HTML into Cheerio
        const $ = cheerio.load(data);

        // C. Extract "Open Graph" (OG) Data
        // These are special tags used by Facebook/Twitter for previews
        const getMetaTag = (name) => 
            $(`meta[property="${name}"]`).attr('content') || 
            $(`meta[name="${name}"]`).attr('content');

        const preview = {
            title: getMetaTag('og:title') || $('title').text() || '',
            description: getMetaTag('og:description') || getMetaTag('description') || '',
            image: getMetaTag('og:image') || $('link[rel="image_src"]').attr('href') || '',
            url: getMetaTag('og:url') || targetUrl,
            site_name: getMetaTag('og:site_name') || ''
        };

        res.json({ success: true, data: preview });

    } catch (error) {
        // If the URL is bad or site is down
        res.status(500).json({ 
            success: false, 
            error: 'Failed to fetch link preview', 
            details: error.message 
        });
    }
});

app.listen(port, () => {
    console.log(`MetaScraper running on port ${port}`);
});