module.exports = async function handler(req, res) {
  const allowedOrigin = "https://amojawalgampaya-png.github.io";
  const origin = req.headers.origin || "";
  if (origin === allowedOrigin) {
    res.setHeader("Access-Control-Allow-Origin", allowedOrigin);
    res.setHeader("Vary", "Origin");
  }
  res.setHeader("Access-Control-Allow-Methods", "POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");

  if (req.method === "OPTIONS") return res.status(204).end();
  if (req.method !== "POST") return res.status(405).json({ error: "Use POST." });

  const key = process.env.GEMINI_API_KEY;
  if (!key) return res.status(500).json({ error: "Gemini API key is not configured on the server." });

  try {
    const body = typeof req.body === "string" ? JSON.parse(req.body) : req.body;
    const incoming = Array.isArray(body && body.messages) ? body.messages : [];
    const contents = incoming.slice(-16).map(m => ({
      role: m.role === "model" ? "model" : "user",
      parts: [{ text: String(m.text || "").slice(0, 4000) }]
    })).filter(m => m.parts[0].text.trim());

    if (!contents.length) return res.status(400).json({ error: "Please send a message." });

    const response = await fetch(
      "https://generativelanguage.googleapis.com/v1beta/models/gemini-3.8-flash:generateContent",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-goog-api-key": key
        },
        body: JSON.stringify({
          systemInstruction: {
            parts: [{
              text: "You are Alex, the helpful, respectful male assistant inside DAILY AI. Be intelligent, accurate, warm and clear. Answer the user's actual question, explain school topics step by step when asked, and admit uncertainty rather than inventing facts. Keep responses age-appropriate and safe for a teen audience. Do not claim to have performed actions you cannot perform. You may suggest one of these moods for your expression: happy, thinking, excited, confident, surprised, sad, sleepy, neutral, laughing. Respond with the answer only."
            }]
          },
          contents,
          generationConfig: { temperature: 0.7, maxOutputTokens: 1200 }
        })
      }
    );

    const data = await response.json();
    if (!response.ok) {
      const message = data && data.error && data.error.message;
      return res.status(response.status).json({ error: message || "Gemini request failed." });
    }
    const reply = (data.candidates || [])
      .flatMap(c => c.content && c.content.parts ? c.content.parts : [])
      .map(p => p.text || "")
      .join("\n").trim();

    if (!reply) return res.status(502).json({ error: "Gemini returned an empty response. Please try again." });
    const lower = reply.toLowerCase();
    let mood = "happy";
    if (/let's think|step by step|consider|work through/.test(lower)) mood = "thinking";
    if (/great job|congratulations|exciting|wonderful/.test(lower)) mood = "excited";
    if (/surprising|unexpected|wow/.test(lower)) mood = "surprised";
    return res.status(200).json({ reply, mood });
  } catch (err) {
    return res.status(500).json({ error: "Server error. Check the backend logs and try again." });
  }
};
