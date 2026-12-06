import { connectDB } from '@/lib/db.js';
import { ok, created, handleApiError } from '@/lib/apiResponse.js';
import { requireAdmin } from '@/lib/auth.js';
import { recordAuditLog } from '@/lib/audit.js';
import { createLandmarkSchema } from '@/lib/validators/landmark.js';
import { computeTextSimilarity, normalizeQuery } from '@/services/matchingEngine.js';
import Landmark from '@/models/Landmark.js';

export async function GET(request) {
  try {
    await connectDB();
    const { searchParams } = new URL(request.url);
    const campusOnly = searchParams.get('campusPickup') === 'true';
    const destOnly = searchParams.get('destination') === 'true';
    const includeInactive = searchParams.get('includeInactive') === 'true';
    const includeUnapproved = searchParams.get('includeUnapproved') === 'true';
    const category = searchParams.get('category');
    const rawQuery = (searchParams.get('q') || '').trim();
    const limitParam = parseInt(searchParams.get('limit') || '0', 10);

    const filter = {};
    if (!includeInactive) filter.isActive = true;
    if (campusOnly) {
      filter.isCampusPickup = true;
      if (!includeUnapproved) {
        filter.approvalStatus = 'approved';
      }
    }
    if (destOnly) filter.isDestination = true;
    if (category) filter.category = category;

    const landmarks = await Landmark.find(filter).sort({ isCampusPickup: -1, name: 1 }).lean();

    if (!rawQuery) {
      const result = limitParam > 0 ? landmarks.slice(0, Math.min(50, limitParam)) : landmarks;
      return ok({ landmarks: result });
    }

    const qNorm = normalizeQuery(rawQuery);
    const scored = [];
    for (const lm of landmarks) {
      const nameNorm = lm.normalizedName || normalizeQuery(lm.name);
      const aliasNorms = (lm.normalizedAliases?.length
        ? lm.normalizedAliases
        : (lm.aliases || []).map(normalizeQuery)
      ).filter(Boolean);
      const descNorm = normalizeQuery(`${lm.address || ''} ${lm.description || ''} ${lm.category || ''}`);

      let score = 0;
      let matchType = 'fuzzy';
      if (nameNorm === qNorm) {
        score = 1.0;
        matchType = 'exact';
      } else if (aliasNorms.includes(qNorm)) {
        score = 0.95;
        matchType = 'alias';
      } else if (nameNorm.startsWith(qNorm) || aliasNorms.some((a) => a.startsWith(qNorm))) {
        score = 0.9;
        matchType = 'prefix';
      } else if (nameNorm.includes(qNorm) || aliasNorms.some((a) => a.includes(qNorm))) {
        score = 0.82;
        matchType = 'substring';
      } else {
        let bestSim = computeTextSimilarity(qNorm, nameNorm);
        for (const a of aliasNorms) {
          bestSim = Math.max(bestSim, computeTextSimilarity(qNorm, a));
        }
        if (descNorm.includes(qNorm)) {
          bestSim = Math.max(bestSim, 0.55);
        }
        score = bestSim;
      }

      if (score >= 0.35) {
        scored.push({ ...lm, matchScore: Math.round(score * 100) / 100, matchType });
      }
    }

    scored.sort((a, b) => b.matchScore - a.matchScore || a.name.localeCompare(b.name));
    const cap = limitParam > 0 ? Math.min(50, limitParam) : 10;
    return ok({ landmarks: scored.slice(0, cap) });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(request) {
  try {
    const admin = await requireAdmin(request);
    const body = await request.json();
    const input = createLandmarkSchema.parse(body);

    await connectDB();
    const landmark = await Landmark.create({
      ...input,
      approvalStatus: input.approvalStatus || 'approved',
      createdBy: admin._id,
    });

    await recordAuditLog({
      actorId: admin._id,
      actorRole: admin.role,
      action: 'LANDMARK_CREATED',
      entityType: 'Landmark',
      entityId: String(landmark._id),
      metadata: { name: landmark.name, category: landmark.category, isCampusPickup: landmark.isCampusPickup },
    });

    return created({ landmark });
  } catch (err) {
    return handleApiError(err);
  }
}
