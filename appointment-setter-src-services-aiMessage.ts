import OpenAI from "openai";
import { env } from "../config.js";
import type { Lead } from "../types.js";

const openai = new OpenAI({ apiKey: env.OPENAI_API_KEY });

export interface GeneratedMessage {
  subject: string;
  body: string;
}

const SYSTEM_PROMPT = `You write short, specific, non-spammy cold emails from
a lead-generation agency to UK trades businesses (plumbers, electricians,
roofers, etc). The goal is to get a reply or a booked call — not to sound
like a template. Rules:
- Under 120 words.
- Reference something concrete about their business (name, trade, area, rating).
- One clear call to action: book a short call.
- No exclamation marks, no "I hope this email finds you well", no hype.
- Sign off with the sender's name and business, provided in the prompt.
- Output ONLY valid JSON: {"subject": "...", "body": "..."}`;

export async function generateOutreachMessage(lead: Lead): Promise<GeneratedMessage> {
  const userPrompt = `
Lead business: ${lead.business_name}
Trade: ${lead.trade_category ?? "trades business"}
Location: ${lead.address ?? "UK"}
Google rating: ${lead.google_rating ?? "unknown"}

Sender: ${env.YOUR_BUSINESS_NAME}
Sender booking link: ${env.BOOKING_LINK}
Sender contact: ${env.YOUR_CONTACT_EMAIL}

Write the cold email now, as JSON only.
`.trim();

  const completion = await openai.chat.completions.create({
    model: env.OPENAI_MODEL,
    messages: [
      { role: "system", content: SYSTEM_PROMPT },
      { role: "user", content: userPrompt },
    ],
    temperature: 0.7,
    response_format: { type: "json_object" },
  });

  const raw = completion.choices[0]?.message?.content;
  if (!raw) throw new Error("OpenAI returned an empty response");

  const parsed = JSON.parse(raw) as GeneratedMessage;
  if (!parsed.subject || !parsed.body) {
    throw new Error("OpenAI response missing subject/body");
  }
  return parsed;
}

interface ScorableLead {
  contact_email: string | null;
  contact_phone: string | null;
  google_rating: number | null;
}

// Simple 0-100 lead quality score from data we already have.
// Cheap to run before spending an OpenAI call on a low-quality lead.
export function scoreLead(lead: ScorableLead): number {
  let score = 40;
  if (lead.contact_email) score += 25;
  if (lead.contact_phone) score += 15;
  if (lead.google_rating && lead.google_rating >= 4.5) score += 20;
  else if (lead.google_rating && lead.google_rating >= 4.0) score += 10;
  return Math.min(score, 100);
  }
