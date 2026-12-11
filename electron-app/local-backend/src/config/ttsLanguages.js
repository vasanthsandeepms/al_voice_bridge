/**
 * Language configuration for Google Cloud Text-to-Speech API.
 * All voices verified directly from the live API (voices list endpoint).
 *
 * Voice quality tiers available for Indian languages:
 *   Chirp3-HD → Ultra-natural (newest, best quality — used here)
 *   Neural2   → Very natural  (only available for hi-IN)
 *   Wavenet   → Natural       (fallback where Chirp3-HD unavailable)
 *   Standard  → Basic
 *
 * Chirp3-HD voices confirmed available for: hi, ta, te, kn, ml, mr
 * Wavenet used for: bn, gu, pa, ur (Chirp3-HD not yet confirmed)
 * Fallbacks: as → hi-IN, or → bn-IN (no native Google TTS support)
 *
 * Reference: https://cloud.google.com/text-to-speech/docs/voices
 */
export const TTS_LANG_MAP = {
  hi: { 
    languageCode: "hi-IN", 
    voiceName: "hi-IN-Chirp3-HD-Umbriel", 
    ssmlGender: "MALE",
    voices: [
      { name: "hi-IN-Chirp3-HD-Umbriel", gender: "MALE", label: "Premium Male (Chirp)" },
      { name: "hi-IN-Chirp3-HD-Charon", gender: "FEMALE", label: "Premium Female (Chirp)" },
      { name: "hi-IN-Neural2-A", gender: "FEMALE", label: "Neural Female" },
      { name: "hi-IN-Neural2-C", gender: "MALE", label: "Neural Male" }
    ]
  },
  ta: { 
    languageCode: "ta-IN", 
    voiceName: "ta-IN-Chirp3-HD-Umbriel", 
    ssmlGender: "MALE",
    voices: [
      { name: "ta-IN-Chirp3-HD-Umbriel", gender: "MALE", label: "Premium Male" },
      { name: "ta-IN-Chirp3-HD-Charon", gender: "FEMALE", label: "Premium Female" },
      { name: "ta-IN-Wavenet-A", gender: "FEMALE", label: "Standard Female" }
    ]
  },
  te: { 
    languageCode: "te-IN", 
    voiceName: "te-IN-Chirp3-HD-Umbriel", 
    ssmlGender: "MALE",
    voices: [
      { name: "te-IN-Chirp3-HD-Umbriel", gender: "MALE", label: "Premium Male" },
      { name: "te-IN-Chirp3-HD-Charon", gender: "FEMALE", label: "Premium Female" }
    ]
  },
  kn: { 
    languageCode: "kn-IN", 
    voiceName: "kn-IN-Chirp3-HD-Umbriel", 
    ssmlGender: "MALE",
    voices: [{ name: "kn-IN-Chirp3-HD-Umbriel", gender: "MALE", label: "Male" }]
  },
  ml: { 
    languageCode: "ml-IN", 
    voiceName: "ml-IN-Chirp3-HD-Umbriel", 
    ssmlGender: "MALE",
    voices: [{ name: "ml-IN-Chirp3-HD-Umbriel", gender: "MALE", label: "Male" }]
  },
  mr: { 
    languageCode: "mr-IN", 
    voiceName: "mr-IN-Chirp3-HD-Umbriel", 
    ssmlGender: "MALE",
    voices: [{ name: "mr-IN-Chirp3-HD-Umbriel", gender: "MALE", label: "Male" }]
  },
  bn: { 
    languageCode: "bn-IN", voiceName: "bn-IN-Wavenet-B", ssmlGender: "MALE",
    voices: [{ name: "bn-IN-Wavenet-B", gender: "MALE", label: "Male" }]
  },
  gu: { 
    languageCode: "gu-IN", voiceName: "gu-IN-Wavenet-B", ssmlGender: "MALE",
    voices: [{ name: "gu-IN-Wavenet-B", gender: "MALE", label: "Male" }]
  },
  pa: { 
    languageCode: "pa-IN", voiceName: "pa-IN-Wavenet-B", ssmlGender: "MALE",
    voices: [{ name: "pa-IN-Wavenet-B", gender: "MALE", label: "Male" }]
  },
  ur: { 
    languageCode: "ur-IN", voiceName: "ur-IN-Wavenet-B", ssmlGender: "MALE",
    voices: [{ name: "ur-IN-Wavenet-B", gender: "MALE", label: "Male" }]
  },
  or: { 
    languageCode: "bn-IN", voiceName: "bn-IN-Wavenet-B", ssmlGender: "MALE",
    voices: [{ name: "bn-IN-Wavenet-B", gender: "MALE", label: "Male" }]
  },
  as: { 
    languageCode: "hi-IN", voiceName: "hi-IN-Chirp3-HD-Umbriel", ssmlGender: "MALE",
    voices: [{ name: "hi-IN-Chirp3-HD-Umbriel", gender: "MALE", label: "Male" }]
  },
};
