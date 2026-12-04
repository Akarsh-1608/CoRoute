import fs from 'node:fs';
import path from 'node:path';
import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';

// Load .env.local or .env in Node 20.12+/24 if present
for (const envFile of ['.env.local', '.env']) {
  const fullPath = path.resolve(process.cwd(), envFile);
  if (fs.existsSync(fullPath) && typeof process.loadEnvFile === 'function') {
    process.loadEnvFile(fullPath);
  }
}

import User from '../src/models/User.js';
import Landmark from '../src/models/Landmark.js';
import Ride from '../src/models/Ride.js';
import RideRequest from '../src/models/RideRequest.js';
import RideGroup from '../src/models/RideGroup.js';
import GroupMessage from '../src/models/GroupMessage.js';
import Notification from '../src/models/Notification.js';
import Rating from '../src/models/Rating.js';
import AuditLog from '../src/models/AuditLog.js';
import { calculateFareSplit } from '../src/services/fareService.js';

async function seed() {
  const uri = process.env.MONGODB_URI;
  if (!uri) {
    console.error('MONGODB_URI is required to run the seed script.');
    process.exit(1);
  }

  if (process.env.NODE_ENV === 'production' && process.env.ALLOW_PROD_SEED !== 'true') {
    console.error('Refusing to seed in production unless ALLOW_PROD_SEED=true.');
    process.exit(1);
  }

  const demoPassword = process.env.DEMO_SEED_PASSWORD || 'CoRouteDemo#2026';
  const passwordHash = await bcrypt.hash(demoPassword, 10);

  await mongoose.connect(uri);
  console.log('Connected to MongoDB. Clearing existing demo collections...');

  await Promise.all([
    User.deleteMany({}),
    Landmark.deleteMany({}),
    Ride.deleteMany({}),
    RideRequest.deleteMany({}),
    RideGroup.deleteMany({}),
    GroupMessage.deleteMany({}),
    Notification.deleteMany({}),
    Rating.deleteMany({}),
    AuditLog.deleteMany({}),
  ]);

  const [admin, aarav, meera, rohan, priya, unverifiedUser] = await User.create([
    {
      name: 'Campus Admin',
      email: 'admin@campus.edu',
      passwordHash,
      role: 'admin',
      isVerified: true,
      verifiedAt: new Date(),
    },
    {
      name: 'Aarav Sharma',
      email: 'aarav@campus.edu',
      passwordHash,
      role: 'student',
      isVerified: true,
      verifiedAt: new Date(),
      ratingAverage: 4.9,
      ratingCount: 8,
      completedRidesCount: 10,
      travelPreferences: { quietRide: false, luggageFlexible: true, genderPreference: 'any' },
    },
    {
      name: 'Meera Nair',
      email: 'meera@campus.edu',
      passwordHash,
      role: 'student',
      isVerified: true,
      verifiedAt: new Date(),
      ratingAverage: 4.8,
      ratingCount: 5,
      completedRidesCount: 6,
      travelPreferences: { quietRide: true, luggageFlexible: true, genderPreference: 'any' },
    },
    {
      name: 'Rohan Verma',
      email: 'rohan@campus.edu',
      passwordHash,
      role: 'student',
      isVerified: true,
      verifiedAt: new Date(),
      ratingAverage: 4.7,
      ratingCount: 3,
      completedRidesCount: 4,
    },
    {
      name: 'Priya Das',
      email: 'priya@campus.edu',
      passwordHash,
      role: 'student',
      isVerified: true,
      verifiedAt: new Date(),
      ratingAverage: 5.0,
      ratingCount: 2,
      completedRidesCount: 2,
    },
    {
      name: 'Kabir Sen (Unverified)',
      email: 'kabir@campus.edu',
      passwordHash,
      role: 'student',
      isVerified: false,
    },
  ]);

  const [
    mainGate,
    mainBuilding,
    hostelGate,
    airport,
    howrahStation,
    sealdahStation,
    esplanadeBus,
    sectorV,
  ] = await Landmark.create([
    {
      name: 'Campus Main Gate',
      category: 'campus_gate',
      isCampusPickup: true,
      isDestination: false,
      source: 'seeded',
      latitude: 22.3149,
      longitude: 87.3105,
      aliases: ['Main Gate', 'Gate 1', 'Campus Gate'],
      address: 'Main Campus Entrance Rd, Security Gate 1',
      description: 'Primary campus security gate pickup bay.',
      createdBy: admin._id,
    },
    {
      name: 'Campus Main Building',
      category: 'campus_building',
      isCampusPickup: true,
      isDestination: false,
      latitude: 22.3195,
      longitude: 87.3099,
      aliases: ['Main Building', 'Academic Block'],
      address: 'Academic Circle, Central Campus Plaza',
      description: 'Central academic clocktower circle.',
      createdBy: admin._id,
    },
    {
      name: 'Hostel Gate (LBS Hall)',
      category: 'hostel',
      isCampusPickup: true,
      isDestination: false,
      latitude: 22.3212,
      longitude: 87.3041,
      aliases: ['Hostel Gate', 'LBS Gate', 'Hall Gate'],
      address: 'North Residential Zone, LBS Hall Entrance',
      description: 'North residential hostel pickup point.',
      createdBy: admin._id,
    },
    {
      name: 'Netaji Subhas Chandra Bose International Airport',
      category: 'airport',
      isCampusPickup: false,
      isDestination: true,
      latitude: 22.652,
      longitude: 88.4463,
      aliases: ['CCU', 'Kolkata Airport', 'Dum Dum Airport', 'NSCBI Airport'],
      address: 'Airport Service Rd, Dum Dum, Kolkata 700052',
      description: 'Kolkata International Airport Terminal 2 departures.',
      createdBy: admin._id,
    },
    {
      name: 'Howrah Junction Railway Station',
      category: 'railway_station',
      isCampusPickup: false,
      isDestination: true,
      latitude: 22.5839,
      longitude: 88.3426,
      aliases: ['HWH', 'Howrah Station', 'Howrah Junction'],
      address: 'Station Rd, Howrah, West Bengal 711101',
      description: 'Main Howrah rail terminal concourse.',
      createdBy: admin._id,
    },
    {
      name: 'Sealdah Railway Station',
      category: 'railway_station',
      isCampusPickup: false,
      isDestination: true,
      latitude: 22.5674,
      longitude: 88.3712,
      aliases: ['SDAH', 'Sealdah Station'],
      address: 'Beliaghata Main Rd, Sealdah, Kolkata 700014',
      description: 'Central Kolkata railway terminal.',
      createdBy: admin._id,
    },
    {
      name: 'Esplanade Bus Terminal',
      category: 'bus_terminal',
      isCampusPickup: false,
      isDestination: true,
      latitude: 22.5646,
      longitude: 88.352,
      aliases: ['Esplanade', 'Dharmatala Bus Stand'],
      address: 'Jawaharlal Nehru Rd, Esplanade, Kolkata 700013',
      description: 'Intercity express bus terminus.',
      createdBy: admin._id,
    },
    {
      name: 'Salt Lake Sector V Hub',
      category: 'city_hub',
      isCampusPickup: false,
      isDestination: true,
      latitude: 22.5726,
      longitude: 88.4319,
      aliases: ['Sector V', 'Salt Lake Hub'],
      address: 'Ring Rd, Sector V, Bidhannagar, Kolkata 700091',
      description: 'Tech corridor transit drop-off.',
      createdBy: admin._id,
    },
  ]);

  const tomorrow = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
  const yesterday = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString().slice(0, 10);

  const mkWin = (dateStr, hhmm, padMin = 30) => {
    const center = new Date(`${dateStr}T${hhmm}:00`);
    return {
      start: new Date(center.getTime() - padMin * 60_000),
      end: new Date(center.getTime() + padMin * 60_000),
    };
  };

  const w1 = mkWin(tomorrow, '14:00', 45);
  const w2 = mkWin(tomorrow, '19:30', 30);
  const w3 = mkWin(tomorrow, '08:30', 30);
  const w4 = mkWin(yesterday, '10:00', 30);

  // Ride 1: Open ride to CCU Airport (with 1 approved rider + 1 pending)
  const ride1 = await Ride.create({
    hostId: aarav._id,
    pickupLandmarkId: mainGate._id,
    destinationLandmarkId: airport._id,
    destinationAliasesSnapshot: airport.aliases,
    departureDate: tomorrow,
    departureTime: '14:00',
    departureWindowStart: w1.start,
    departureWindowEnd: w1.end,
    totalSeats: 3,
    availableSeats: 2,
    totalEstimatedFare: 1800,
    currency: 'INR',
    vehicleInfo: { makeModel: 'Toyota Etios', color: 'White', plateMasked: 'WB-04-XX-4120', vehicleType: 'sedan' },
    notes: 'Plenty of boot space for check-in suitcases.',
    status: 'open',
  });

  // Ride 2: Full ride to Howrah Station (with waitlist!)
  const ride2 = await Ride.create({
    hostId: meera._id,
    pickupLandmarkId: hostelGate._id,
    destinationLandmarkId: howrahStation._id,
    destinationAliasesSnapshot: howrahStation.aliases,
    departureDate: tomorrow,
    departureTime: '19:30',
    departureWindowStart: w2.start,
    departureWindowEnd: w2.end,
    totalSeats: 2,
    availableSeats: 0,
    totalEstimatedFare: 1200,
    currency: 'INR',
    vehicleInfo: { makeModel: 'Swift Dzire', color: 'Silver', plateMasked: 'WB-02-XX-8891', vehicleType: 'cab' },
    notes: 'Heading for overnight Rajdhani Express.',
    status: 'full',
  });

  // Ride 3: Incompatible early morning time window to CCU Airport
  const ride3 = await Ride.create({
    hostId: rohan._id,
    pickupLandmarkId: mainBuilding._id,
    destinationLandmarkId: airport._id,
    destinationAliasesSnapshot: airport.aliases,
    departureDate: tomorrow,
    departureTime: '08:30',
    departureWindowStart: w3.start,
    departureWindowEnd: w3.end,
    totalSeats: 3,
    availableSeats: 3,
    totalEstimatedFare: 1650,
    currency: 'INR',
    vehicleInfo: { makeModel: 'Maruti Ertiga', color: 'Grey', plateMasked: 'WB-06-XX-2034', vehicleType: 'suv' },
    notes: 'Early morning flight departure.',
    status: 'open',
  });

  // Ride 4: Completed ride for rating showcase
  const ride4 = await Ride.create({
    hostId: aarav._id,
    pickupLandmarkId: mainGate._id,
    destinationLandmarkId: sealdahStation._id,
    destinationAliasesSnapshot: sealdahStation.aliases,
    departureDate: yesterday,
    departureTime: '10:00',
    departureWindowStart: w4.start,
    departureWindowEnd: w4.end,
    totalSeats: 2,
    availableSeats: 1,
    totalEstimatedFare: 900,
    currency: 'INR',
    status: 'completed',
    completedAt: new Date(),
  });

  // Groups
  const f1 = calculateFareSplit(1800, 2, 'INR');
  const group1 = await RideGroup.create({
    rideId: ride1._id,
    hostId: aarav._id,
    members: [
      { userId: aarav._id, seats: 1, role: 'host' },
      { userId: meera._id, seats: 1, role: 'member' },
    ],
    confirmedRiderCount: 2,
    totalFare: f1.totalFare,
    perPersonFare: f1.perPersonFare,
    fareExplanation: f1.fareExplanation,
    coordinationDetails: {
      meetingSpotNotes: 'Outside Main Gate security booth at 13:45.',
      contactNote: 'White Etios cab booked.',
      departureNotes: 'Leaving sharp at 14:00.',
    },
    status: 'active',
  });

  const f2 = calculateFareSplit(1200, 3, 'INR');
  const group2 = await RideGroup.create({
    rideId: ride2._id,
    hostId: meera._id,
    members: [
      { userId: meera._id, seats: 1, role: 'host' },
      { userId: aarav._id, seats: 1, role: 'member' },
      { userId: rohan._id, seats: 1, role: 'member' },
    ],
    confirmedRiderCount: 3,
    totalFare: f2.totalFare,
    perPersonFare: f2.perPersonFare,
    fareExplanation: f2.fareExplanation,
    status: 'active',
  });

  const f3 = calculateFareSplit(1650, 1, 'INR');
  await RideGroup.create({
    rideId: ride3._id,
    hostId: rohan._id,
    members: [{ userId: rohan._id, seats: 1, role: 'host' }],
    confirmedRiderCount: 1,
    totalFare: f3.totalFare,
    perPersonFare: f3.perPersonFare,
    fareExplanation: f3.fareExplanation,
    status: 'active',
  });

  const f4 = calculateFareSplit(900, 2, 'INR');
  await RideGroup.create({
    rideId: ride4._id,
    hostId: aarav._id,
    members: [
      { userId: aarav._id, seats: 1, role: 'host' },
      { userId: priya._id, seats: 1, role: 'member' },
    ],
    confirmedRiderCount: 2,
    totalFare: f4.totalFare,
    perPersonFare: f4.perPersonFare,
    fareExplanation: f4.fareExplanation,
    status: 'completed',
  });

  // Requests: Approved, Pending, Waitlisted
  await RideRequest.create([
    {
      rideId: ride1._id,
      passengerId: meera._id,
      seatsRequested: 1,
      pickupLandmarkId: mainGate._id,
      message: 'IndiGo evening flight, 1 cabin bag.',
      status: 'approved',
      reviewedBy: aarav._id,
      reviewedAt: new Date(),
    },
    {
      rideId: ride1._id,
      passengerId: rohan._id,
      seatsRequested: 1,
      pickupLandmarkId: mainBuilding._id,
      message: 'Can meet at Main Gate by 13:50.',
      status: 'pending',
    },
    {
      rideId: ride2._id,
      passengerId: aarav._id,
      seatsRequested: 1,
      status: 'approved',
      reviewedBy: meera._id,
      reviewedAt: new Date(),
    },
    {
      rideId: ride2._id,
      passengerId: rohan._id,
      seatsRequested: 1,
      status: 'approved',
      reviewedBy: meera._id,
      reviewedAt: new Date(),
    },
    {
      rideId: ride2._id,
      passengerId: priya._id,
      seatsRequested: 1,
      message: 'Please notify if any seat opens!',
      status: 'waitlisted',
      waitlistPosition: 1,
    },
    {
      rideId: ride4._id,
      passengerId: priya._id,
      seatsRequested: 1,
      status: 'approved',
      reviewedBy: aarav._id,
      reviewedAt: new Date(Date.now() - 30 * 60 * 60 * 1000),
    },
  ]);

  await GroupMessage.create([
    {
      groupId: group1._id,
      rideId: ride1._id,
      senderId: aarav._id,
      content: 'Welcome Meera! Cab is confirmed for 14:00 at Main Gate.',
      messageType: 'text',
      readBy: [{ userId: aarav._id }],
    },
    {
      groupId: group1._id,
      rideId: ride1._id,
      senderId: meera._id,
      content: 'Awesome, I will be at the gate 10 minutes early with one backpack.',
      messageType: 'text',
      readBy: [{ userId: meera._id }],
    },
  ]);

  await Notification.create([
    {
      userId: aarav._id,
      type: 'ride_request_received',
      title: 'New seat request from Rohan Verma',
      body: `Rohan requested 1 seat on your ${tomorrow} 14:00 ride to Kolkata Airport.`,
      relatedRideId: ride1._id,
    },
    {
      userId: meera._id,
      type: 'request_approved',
      title: 'Seat approved for Kolkata Airport',
      body: 'You are confirmed in Aarav Sharma’s ride group.',
      relatedRideId: ride1._id,
      relatedGroupId: group1._id,
    },
  ]);

  await Rating.create({
    rideId: ride4._id,
    raterId: priya._id,
    rateeId: aarav._id,
    roleRated: 'host',
    score: 5,
    comment: 'Punctual departure from Main Gate and fair fare split.',
  });

  await AuditLog.create({
    actorId: admin._id,
    actorRole: 'admin',
    action: 'DEMO_DATABASE_SEEDED',
    entityType: 'System',
    entityId: 'seed',
    metadata: { landmarks: 8, rides: 4, users: 6 },
  });

  console.log('Seed completed successfully!');
  console.log('Demo accounts (dev password:', demoPassword, '):');
  console.log('  Admin:      admin@campus.edu');
  console.log('  Verified 1: aarav@campus.edu');
  console.log('  Verified 2: meera@campus.edu');
  console.log('  Verified 3: rohan@campus.edu');
  console.log('  Verified 4: priya@campus.edu');
  console.log('  Unverified: kabir@campus.edu');

  await mongoose.disconnect();
}

seed().catch((err) => {
  console.error('Seed failed:', err);
  process.exit(1);
});
