// Vercel Serverless Function
export default async function handler(req, res) {
  // CORS Configuration
  res.setHeader('Access-Control-Allow-Credentials', true);
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET,OPTIONS,PATCH,DELETE,POST,PUT');
  res.setHeader(
    'Access-Control-Allow-Headers',
    'X-CSRF-Token, X-Requested-With, Accept, Accept-Version, Content-Length, Content-MD5, Content-Type, Date, X-Api-Version'
  );

  if (req.method === 'OPTIONS') {
    res.status(200).end();
    return;
  }

  if (req.method !== 'POST') {
    return res.status(405).json({ ok: false, error: 'Method Not Allowed' });
  }

  try {
    const { GAS_URL, GAS_SECRET_KEY } = process.env;

    if (!GAS_URL || !GAS_SECRET_KEY) {
      console.error('SERVER ERROR: Missing Env Vars');
      return res.status(500).json({ 
        ok: false, 
        error: 'Server chưa được cấu hình biến môi trường (GAS_URL, GAS_SECRET_KEY).' 
      });
    }

    const { action, data } = req.body;

    const payload = {
      apiKey: GAS_SECRET_KEY,
      action: action,
      data: data || {}
    };

    const response = await fetch(GAS_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify(payload)
    });

    const resultText = await response.text();

    res.setHeader('Content-Type', 'application/json');
    return res.status(200).send(resultText);

  } catch (error) {
    console.error('Proxy Error:', error);
    return res.status(500).json({ ok: false, error: error.message });
  }
}