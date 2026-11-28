export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const {
    name,
    phone,
    email,
    message,
    interest,
    selected_project,
    land_area,
    preferred_region,
    project_timeline,
  } = req.body || {};

  if (!name || !phone || !message) {
    return res.status(400).json({ error: 'Missing required fields' });
  }

  try {
    const response = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${process.env.RESEND_API_KEY}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: 'Karam Land Promoters Website <onboarding@resend.dev>',
        to: ['info@karamlandpromoters.in'],
        reply_to: email || undefined,
        subject: `New website enquiry from ${name}`,
        text: `New enquiry from the Karam Land Promoters website:

Name: ${name}
Phone: ${phone}
Email: ${email || 'Not provided'}
Interested in: ${interest || 'Not specified'}
Selected project: ${selected_project || 'Not specified'}
Land area (acres): ${land_area || 'Not specified'}
Preferred region: ${preferred_region || 'Not specified'}
Expected timeframe: ${project_timeline || 'Not specified'}

Message:
${message}
`,
      }),
    });

    if (!response.ok) {
      const errText = await response.text();
      console.error('Resend error:', errText);
      return res.status(500).json({ error: 'Failed to send email' });
    }

    return res.status(200).json({ success: true });
  } catch (err) {
    console.error('Server error:', err);
    return res.status(500).json({ error: 'Server error' });
  }
}
