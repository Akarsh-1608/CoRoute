import { describe, it, expect } from 'vitest';
import {
  normalizeQuery,
  resolveDestinationCandidates,
  haversineDistanceKm,
  scoreTimeOverlap,
  scorePickupProximity,
  rankRideCandidate,
} from '@/services/matchingEngine.js';
import { calculateFareSplit } from '@/services/fareService.js';

const mockLandmarks = [
  {
    _id: 'dest-airport',
    name: 'Netaji Subhas Chandra Bose International Airport',
    normalizedName: 'netaji subhas chandra bose international airport',
    category: 'airport',
    latitude: 22.652,
    longitude: 88.4463,
    aliases: ['CCU', 'Kolkata Airport', 'Dum Dum Airport'],
    normalizedAliases: ['ccu', 'kolkata airport', 'dum dum airport'],
    isActive: true,
  },
  {
    _id: 'dest-howrah',
    name: 'Howrah Junction Railway Station',
    normalizedName: 'howrah junction railway station',
    category: 'railway_station',
    latitude: 22.5839,
    longitude: 88.3426,
    aliases: ['HWH', 'Howrah Station'],
    normalizedAliases: ['hwh', 'howrah station'],
    isActive: true,
  },
  {
    _id: 'dest-sealdah',
    name: 'Sealdah Railway Station',
    normalizedName: 'sealdah railway station',
    category: 'railway_station',
    latitude: 22.5674,
    longitude: 88.3712,
    aliases: ['SDAH', 'Sealdah'],
    normalizedAliases: ['sdah', 'sealdah'],
    isActive: true,
  },
];

describe('Unit: Matching Engine & Fare Splitting', () => {
  it('normalizes destination queries consistently', () => {
    expect(normalizeQuery('  Kolkata   Airport!! ')).toBe('kolkata airport');
    expect(normalizeQuery('CCU - Terminal 2')).toBe('ccu terminal 2');
  });

  it('resolves exact and alias destination matches accurately', async () => {
    const resCcu = await resolveDestinationCandidates('CCU', mockLandmarks, { useAi: false });
    expect(resCcu.candidates[0].landmarkId).toBe('dest-airport');
    expect(resCcu.candidates[0].matchType).toBe('alias');
    expect(resCcu.needsConfirmation).toBe(false);

    const resAirport = await resolveDestinationCandidates(
      'Netaji Subhas Chandra Bose International Airport',
      mockLandmarks,
      { useAi: false }
    );
    expect(resAirport.candidates[0].landmarkId).toBe('dest-airport');
    expect(resAirport.candidates[0].matchType).toBe('exact');
    expect(resAirport.needsConfirmation).toBe(false);
  });

  it('flags ambiguous station queries for explicit confirmation', async () => {
    const res = await resolveDestinationCandidates('Railway Station', mockLandmarks, {
      useAi: false,
    });
    expect(res.candidates.length).toBeGreaterThanOrEqual(2);
    expect(res.needsConfirmation).toBe(true);
    expect(res.isAmbiguous).toBe(true);
  });

  it('computes Haversine pickup distance and proximity score', () => {
    const mainGate = { _id: 'p1', name: 'Main Gate', latitude: 22.3149, longitude: 87.3105 };
    const hostelGate = { _id: 'p2', name: 'Hostel Gate', latitude: 22.3212, longitude: 87.3041 };

    const dist = haversineDistanceKm(
      mainGate.latitude,
      mainGate.longitude,
      hostelGate.latitude,
      hostelGate.longitude
    );
    expect(dist).toBeGreaterThan(0.5);
    expect(dist).toBeLessThan(1.5);

    const exact = scorePickupProximity(mainGate, mainGate);
    expect(exact.score).toBe(100);
    expect(exact.distanceKm).toBe(0);

    const nearby = scorePickupProximity(hostelGate, mainGate);
    expect(nearby.score).toBe(88);
  });

  it('scores overlapping vs incompatible time windows', () => {
    const rStart = new Date('2027-01-10T13:30:00Z');
    const rEnd = new Date('2027-01-10T14:30:00Z');

    const fullOverlap = scoreTimeOverlap(
      rStart,
      rEnd,
      new Date('2027-01-10T13:30:00Z'),
      new Date('2027-01-10T14:30:00Z')
    );
    expect(fullOverlap.compatible).toBe(true);
    expect(fullOverlap.score).toBeGreaterThanOrEqual(95);
    expect(fullOverlap.overlapPercent).toBe(100);

    const incompatible = scoreTimeOverlap(
      rStart,
      rEnd,
      new Date('2027-01-10T20:00:00Z'),
      new Date('2027-01-10T21:00:00Z')
    );
    expect(incompatible.compatible).toBe(false);
    expect(incompatible.score).toBe(0);
  });

  it('computes deterministic 50/30/20 weighted final ranking score', () => {
    const ride = {
      destinationLandmarkId: mockLandmarks[0],
      pickupLandmarkId: { _id: 'p1', name: 'Main Gate', latitude: 22.3149, longitude: 87.3105 },
      departureWindowStart: new Date('2027-01-10T13:30:00Z'),
      departureWindowEnd: new Date('2027-01-10T14:30:00Z'),
    };
    const ranked = rankRideCandidate(ride, {
      targetDestination: mockLandmarks[0],
      reqStart: new Date('2027-01-10T13:30:00Z'),
      reqEnd: new Date('2027-01-10T14:30:00Z'),
      preferredPickup: { _id: 'p1', name: 'Main Gate', latitude: 22.3149, longitude: 87.3105 },
    });

    expect(ranked.compatible).toBe(true);
    expect(ranked.componentScores.destinationScore).toBe(100);
    expect(ranked.componentScores.timeScore).toBe(100);
    expect(ranked.componentScores.pickupScore).toBe(100);
    expect(ranked.finalScore).toBe(100);
    expect(ranked.explanation).toContain('Destination');
  });

  it('splits fare accurately across confirmed riders', () => {
    const split3 = calculateFareSplit(1200, 3, 'INR');
    expect(split3.perPersonFare).toBe(400);
    expect(split3.isEstimate).toBe(true);
    expect(split3.fareExplanation).toContain('3 confirmed riders');

    const splitOdd = calculateFareSplit(1000, 3, 'INR');
    expect(splitOdd.perPersonFare).toBe(333.33);
  });
});
