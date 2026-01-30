
// Netlify Function (ES Module)
// Lưu tại: /netlify/functions/api.mjs

export default async (req, context) => {
  // Chỉ chấp nhận phương thức POST
  if (req.method !== "POST") {
    return new Response("Method Not Allowed", { status: 405 });
  }

  try {
    // 1. Lấy cấu hình bí mật từ Environment Variables (Netlify UI)
    // Lưu ý: Netlify dùng process.env hoặc Netlify.env
    const GAS_URL = process.env.GAS_URL;
    const GAS_SECRET_KEY = process.env.GAS_SECRET_KEY;

    if (!GAS_URL || !GAS_SECRET_KEY) {
      return new Response(JSON.stringify({ 
        ok: false, 
        error: "Server chưa được cấu hình (Thiếu GAS_URL hoặc GAS_SECRET_KEY)" 
      }), { status: 500 });
    }

    // 2. Nhận dữ liệu từ React App
    const body = await req.json();
    const { action, data } = body;

    // 3. Đóng gói lại, chèn API Key bí mật vào
    const payload = {
      apiKey: GAS_SECRET_KEY, 
      action: action,
      data: data || {}
    };

    // 4. Gọi sang Google Apps Script
    const response = await fetch(GAS_URL, {
      method: "POST",
      redirect: "follow",
      headers: {
        "Content-Type": "text/plain;charset=utf-8",
      },
      body: JSON.stringify(payload),
    });

    // 5. Trả kết quả về cho React App
    const resultText = await response.text();
    return new Response(resultText, {
      headers: { "Content-Type": "application/json" },
    });

  } catch (error) {
    return new Response(JSON.stringify({ ok: false, error: error.message }), {
      status: 500,
      headers: { "Content-Type": "application/json" },
    });
  }
};
