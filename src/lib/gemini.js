import { GoogleGenAI } from '@google/genai';
import { getEnv } from './env.js';

/**
 * Uses Gemini API strictly for Stage 1 destination landmark disambiguation.
 * AI never decides seat availability, booking approval, ownership, fares, or permissions.
 */
export async function resolveLandmarksWithGemini(query, landmarks) {
  const env = getEnv();
  if (!env.GEMINI_API_KEY || !Array.isArray(landmarks) || landmarks.length === 0) {
    return { usedAi: false, candidates: [], error: null };
  }

  try {
    const ai = new GoogleGenAI({ apiKey: env.GEMINI_API_KEY });
    const catalog = landmarks.map((l) => ({
      id: String(l._id || l.id),
      name: l.name,
      category: l.category,
      aliases: l.aliases || [],
      description: l.description || '',
    }));

    const prompt = [
      'You are a campus transit landmark resolver.',
      'Given a student destination query and the official landmark catalog below,',
      'return up to 3 plausible matching landmarks as JSON array ONLY (no markdown).',
      'Each item must have: {"landmarkId": string, "confidence": number (0 to 1), "reason": string}.',
      'If none match well, return [].',
      `Query: ${JSON.stringify(query)}`,
      `Catalog: ${JSON.stringify(catalog)}`,
    ].join('\n');

    const response = await ai.models.generateContent({
      model: env.GEMINI_MODEL || 'gemini-2.5-flash',
      contents: prompt,
      config: {
        temperature: 0.1,
        responseMimeType: 'application/json',
      },
    });

    const rawText = response?.text?.trim() || '[]';
    const parsed = JSON.parse(rawText);
    if (!Array.isArray(parsed)) {
      return { usedAi: true, candidates: [], error: null };
    }

    const validIds = new Set(catalog.map((c) => c.id));
    const cleaned = parsed
      .filter((item) => item && validIds.has(String(item.landmarkId)))
      .map((item) => ({
        landmarkId: String(item.landmarkId),
        confidence: Math.max(0, Math.min(0.95, Number(item.confidence) || 0.5)),
        reason: String(item.reason || 'AI semantic landmark match').slice(0, 180),
      }))
      .slice(0, 3);

    return { usedAi: true, candidates: cleaned, error: null };
  } catch (err) {
    return {
      usedAi: false,
      candidates: [],
      error: err?.message || 'Gemini request failed',
    };
  }
}
