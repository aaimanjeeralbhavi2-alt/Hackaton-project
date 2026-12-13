/**
 * Seeded synthetic accounts, contacts, and Hubballi simulated routes.
 * All phone numbers and locations are synthetic for demo purposes.
 */

export const HUBBALLI_ROUTE_ASHA = [
  { lat: 15.3647, lng: 75.124, label: 'Vidyanagar Circle, Hubballi' },
  { lat: 15.3632, lng: 75.1255, label: 'PB Road North, Hubballi' },
  { lat: 15.3616, lng: 75.1271, label: 'KIMS Gate, Hubballi' },
  { lat: 15.3601, lng: 75.1288, label: 'Shirur Park Junction, Hubballi' },
  { lat: 15.3587, lng: 75.1304, label: 'Unkal Cross Approach, Hubballi' },
];

export const HUBBALLI_ROUTE_RAVI = [
  { lat: 15.3651, lng: 75.1244, label: 'Near Vidyanagar Circle, Hubballi' },
  { lat: 15.3645, lng: 75.1252, label: 'Gokul Road Link, Hubballi' },
  { lat: 15.3638, lng: 75.1261, label: 'KIMS Perimeter, Hubballi' },
];

export function createSeedState() {
  const now = Date.now();
  return {
    config: {
      escalationWindowSeconds: 60,
      demoMode: false,
      demoEscalationWindowSeconds: 15,
      incidentRadiusMeters: 150,
      incidentWindowSeconds: 120,
      journeyGraceSeconds: 30,
      journeyLostContactSeconds: 20,
    },
    accounts: [
      {
        id: 'asha',
        name: 'Asha Rao',
        role: 'user',
        isDemo: true,
        phone: '+91 90000 10001',
        pin: '1234',
        duressPin: '9999',
        bloodGroup: 'O+',
        medicalNotes: 'No known drug allergies',
        onboardingDone: false,
        lastKnownLocation: {
          lat: 15.3647,
          lng: 75.124,
          accuracy: 18,
          timestamp: now,
          source: 'simulated',
        },
      },
      {
        id: 'ravi',
        name: 'Ravi Kumar',
        role: 'user',
        isDemo: true,
        phone: '+91 90000 10002',
        pin: '1234',
        duressPin: '9999',
        bloodGroup: 'B+',
        medicalNotes: 'Asthma inhaler in bag',
        onboardingDone: false,
        lastKnownLocation: {
          lat: 15.3651,
          lng: 75.1244,
          accuracy: 20,
          timestamp: now,
          source: 'simulated',
        },
      },
      {
        id: 'meera',
        name: 'Meera Nair',
        role: 'responder',
        isDemo: true,
        phone: '+91 90000 20001',
        onboardingDone: true,
        responderLocation: {
          lat: 15.3695,
          lng: 75.121,
          accuracy: 15,
          timestamp: now,
          source: 'simulated',
        },
      },
      {
        id: 'karan',
        name: 'Karan Desai',
        role: 'responder',
        isDemo: true,
        phone: '+91 90000 20002',
        onboardingDone: true,
        responderLocation: {
          lat: 15.3575,
          lng: 75.133,
          accuracy: 15,
          timestamp: now,
          source: 'simulated',
        },
      },
      {
        id: 'priya',
        name: 'Priya Joshi',
        role: 'responder',
        isDemo: true,
        phone: '+91 90000 20003',
        onboardingDone: true,
        responderLocation: {
          lat: 15.3712,
          lng: 75.1185,
          accuracy: 15,
          timestamp: now,
          source: 'simulated',
        },
      },
      {
        id: 'ambulance',
        name: 'Ambulance 108 (Simulated)',
        role: 'ambulance',
        isDemo: true,
        phone: '108 (SIMULATED)',
        onboardingDone: true,
        responderLocation: {
          lat: 15.3620,
          lng: 75.1280,
          accuracy: 15,
          timestamp: now,
          source: 'simulated',
        },
      },
    ],
    contacts: [
      // Asha's contacts: Meera (PRIMARY), Karan (SECONDARY), Priya (PRIMARY - exclusive to Asha)
      {
        id: 'c-asha-meera',
        userId: 'asha',
        responderId: 'meera',
        name: 'Meera Nair',
        phone: '+91 90000 20001',
        relation: 'Sister',
        tier: 'PRIMARY',
      },
      {
        id: 'c-asha-karan',
        userId: 'asha',
        responderId: 'karan',
        name: 'Karan Desai',
        phone: '+91 90000 20002',
        relation: 'Trusted Friend',
        tier: 'SECONDARY',
      },
      {
        id: 'c-asha-priya',
        userId: 'asha',
        responderId: 'priya',
        name: 'Priya Joshi',
        phone: '+91 90000 20003',
        relation: 'Colleague (Asha only)',
        tier: 'PRIMARY',
      },
      // Ravi's contacts: Meera (PRIMARY), Karan (SECONDARY). Priya is NOT authorized for Ravi.
      {
        id: 'c-ravi-meera',
        userId: 'ravi',
        responderId: 'meera',
        name: 'Meera Nair',
        phone: '+91 90000 20001',
        relation: 'Partner',
        tier: 'PRIMARY',
      },
      {
        id: 'c-ravi-karan',
        userId: 'ravi',
        responderId: 'karan',
        name: 'Karan Desai',
        phone: '+91 90000 20002',
        relation: 'Brother',
        tier: 'SECONDARY',
      },
    ],
    sessions: {},
    alerts: [],
    incidents: [],
    journeys: [],
    history: [],
  };
}
