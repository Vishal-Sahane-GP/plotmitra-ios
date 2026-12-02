// Privacy Policy: copied word for word from
// https://geopulsea.com/plotmitra/privacy.html
// When the website text changes, update this file too (and ask the backend to reset "accepted" so everyone re-accepts).
import type { LegalDocData } from './types';

export const PRIVACY: LegalDocData = {
  brand: 'PLOTMITRA',
  title: 'Privacy Policy',
  subtitles: ['PlotMitra – Land Intelligence App', 'GeoPulse Analytics Private Limited'],
  meta: [{ t: 'Last updated: June 2, 2026', bold: true }],
  sections: [
    {
      id: 'section-1',
      title: '1. Introduction',
      blocks: [
        { kind: 'p', runs: [{ t: 'GeoPulse Analytics Private Limited operates the PlotMitra mobile application. This Privacy Policy explains how we collect, use, and protect your information.' }] },
      ],
    },
    {
      id: 'section-2',
      title: '2. Information We Collect',
      blocks: [
        { kind: 'p', runs: [{ t: 'Phone Number:', bold: true }, { t: ' Collected for OTP-based login and account verification.' }] },
        { kind: 'p', runs: [{ t: 'Location Data:', bold: true }, { t: ' Used to show nearby plots and center map view. Optional.' }] },
        { kind: 'p', runs: [{ t: 'Transaction Data:', bold: true }, { t: ' Payment information via Apple (iPhone app) or Razorpay (website) for subscription verification.' }] },
        { kind: 'p', runs: [{ t: 'App Usage Data:', bold: true }, { t: ' Features accessed and search history within app.' }] },
      ],
    },
    {
      id: 'section-3',
      title: '3. How We Use Your Information',
      blocks: [
        { kind: 'p', runs: [{ t: 'We use your information to:' }] },
        { kind: 'ul', items: [[{ t: 'Verify identity via OTP login' }], [{ t: 'Provide land intelligence services' }], [{ t: 'Process subscription payments' }], [{ t: 'Show location-relevant map data' }], [{ t: 'Improve app performance' }], [{ t: 'Prevent fraud and abuse' }]] },
      ],
    },
    {
      id: 'section-4',
      title: '4. Data Sharing',
      blocks: [
        { kind: 'p', runs: [{ t: 'We do NOT sell your personal data.' }] },
        { kind: 'p', runs: [{ t: 'We share data only with:' }] },
        { kind: 'ul', items: [[{ t: 'Apple (iPhone app) and Razorpay (website): for payment processing' }], [{ t: 'SMS gateway: for OTP delivery' }], [{ t: 'Google Maps API: for map display' }]] },
      ],
    },
    {
      id: 'section-5',
      title: '5. Data Storage & Security',
      blocks: [
        { kind: 'ul', items: [[{ t: 'All data encrypted in transit (HTTPS)' }], [{ t: 'Data stored on secure servers in India' }], [{ t: 'Payment data handled by Apple or Razorpay' }], [{ t: 'We do not store card details' }]] },
      ],
    },
    {
      id: 'section-6',
      title: '6. Your Rights',
      blocks: [
        { kind: 'p', runs: [{ t: 'You have the right to:' }] },
        { kind: 'ul', items: [[{ t: 'Access your personal data' }], [{ t: 'Correct inaccurate data' }], [{ t: 'Delete your account and data' }], [{ t: 'Withdraw consent at any time' }]] },
        { kind: 'p', runs: [{ t: 'To delete your account, email us at: ' }, { t: 'admin@geopulsea.com', href: 'mailto:admin@geopulsea.com' }] },
      ],
    },
    {
      id: 'section-7',
      title: '7. Location Data',
      blocks: [
        { kind: 'ul', items: [[{ t: 'Location used only within the app' }], [{ t: 'We do not share location with third parties' }], [{ t: 'You can disable location anytime in phone settings' }]] },
      ],
    },
    {
      id: 'section-8',
      title: '8. Children\'s Privacy',
      blocks: [
        { kind: 'p', runs: [{ t: 'PlotMitra is not intended for users under 18 years of age.' }] },
      ],
    },
    {
      id: 'section-9',
      title: '9. Contact Us',
      blocks: [
        { kind: 'p', runs: [{ t: 'GeoPulse Analytics Private Limited\n6, Royal House, Near Sheetal Hotel\nKothrud, Pune, Maharashtra - 411038\nEmail: admin@geopulsea.com\nWebsite: https://geopulsea.com' }] },
      ],
    },
  ],
};
