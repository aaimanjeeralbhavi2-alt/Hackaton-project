export const LANGUAGES = [
  { code: 'en', label: 'EN' },
  { code: 'kn', label: 'ಕನ್ನಡ' },
  { code: 'hi', label: 'हिन्दी' },
];

export const TRANSLATIONS = {
  en: {
    sos: 'SOS',
    tapForCountdown: 'Tap for 5s countdown',
    emergencyCountdown: 'EMERGENCY SOS COUNTDOWN',
    testCountdown: 'TEST SOS COUNTDOWN',
    nothingSentYet: 'Nothing has been sent yet. Tap Cancel to abort immediately.',
    cancelSos: 'CANCEL SOS',
    sosActive: 'SOS ALERT ACTIVE',
    testActive: 'TEST SOS ACTIVE',
    statusLabel: 'Status',
    stopSharing: 'Stop Sharing Location',
    imSafe: 'I Am Safe',
    responderStatus: 'Responder Status',
    themeLabel: 'Theme',
    themeDark: 'Dark',
    themeLight: 'Light',
  },
  kn: {
    sos: 'SOS',
    tapForCountdown: '5 ಸೆಕೆಂಡ್ ಕೌಂಟ್‌ಡೌನ್‌ಗೆ ಟ್ಯಾಪ್ ಮಾಡಿ',
    emergencyCountdown: 'ತುರ್ತು SOS ಕೌಂಟ್‌ಡೌನ್',
    testCountdown: 'ಪರೀಕ್ಷಾ SOS ಕೌಂಟ್‌ಡೌನ್',
    nothingSentYet: 'ಇನ್ನೂ ಏನನ್ನೂ ಕಳುಹಿಸಲಾಗಿಲ್ಲ. ರದ್ದುಗೊಳಿಸಲು Cancel ಒತ್ತಿರಿ.',
    cancelSos: 'SOS ರದ್ದುಗೊಳಿಸಿ',
    sosActive: 'SOS ಎಚ್ಚರಿಕೆ ಸಕ್ರಿಯವಾಗಿದೆ',
    testActive: 'ಪರೀಕ್ಷಾ SOS ಸಕ್ರಿಯವಾಗಿದೆ',
    statusLabel: 'ಸ್ಥಿತಿ',
    stopSharing: 'ಸ್ಥಳ ಹಂಚಿಕೆ ನಿಲ್ಲಿಸಿ',
    imSafe: 'ನಾನು ಸುರಕ್ಷಿತವಾಗಿದ್ದೇನೆ',
    responderStatus: 'ಪ್ರತಿಕ್ರಿಯಿಸುವವರ ಸ್ಥಿತಿ',
    themeLabel: 'ಥೀಮ್',
    themeDark: 'ಡಾರ್ಕ್',
    themeLight: 'ಲೈಟ್',
  },
  hi: {
    sos: 'SOS',
    tapForCountdown: '5 सेकंड काउंटडाउन के लिए टैप करें',
    emergencyCountdown: 'आपातकालीन SOS काउंटडाउन',
    testCountdown: 'टेस्ट SOS काउंटडाउन',
    nothingSentYet: 'अभी कुछ नहीं भेजा गया है। तुरंत रद्द करने के लिए Cancel दबाएं।',
    cancelSos: 'SOS रद्द करें',
    sosActive: 'SOS अलर्ट सक्रिय है',
    testActive: 'टेस्ट SOS सक्रिय है',
    statusLabel: 'स्थिति',
    stopSharing: 'लोकेशन साझा करना बंद करें',
    imSafe: 'मैं सुरक्षित हूँ',
    responderStatus: 'मददगार की स्थिति',
    themeLabel: 'थीम',
    themeDark: 'डार्क',
    themeLight: 'लाइट',
  },
};

export function getStrings(lang) {
  return TRANSLATIONS[lang] || TRANSLATIONS.en;
}
