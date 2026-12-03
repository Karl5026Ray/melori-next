# Biometric privacy (Illinois BIPA)

Melori is operated from Chicago, so the Illinois Biometric Information Privacy
Act (740 ILCS 14) applies to it, along with the Illinois Eavesdropping Act
(all-party consent for recording private conversations). BIPA allows any
person to sue for each violation. This is the reason so many AI voice and
face apps block Illinois.

## Audit: 3 Dec 2026

| Area | Captures biometrics? | Notes |
|---|---|---|
| Live rooms (LiveKit: Faces, Spaces, Cinema, Auditions) | No | Audio and video are streamed. Voice circles read the audio *level* only. No transcription or speaker agents. |
| Room / audition / Mirror recordings | No | Plain media files, made with everyone's consent (RecordingConsent). Audition takes are deleted at session end. |
| Voice search | No | Browser Web Speech API. Melori receives text only. |
| Upload moderation | No | Cloudflare Workers AI vision model is asked about nudity, not identity. |
| Radio hosts (ElevenLabs) | No user data | The voices are Karl's own and a designed voice (Jade). No member voices. |
| Jade phone line (ElevenLabs agent) | Records calls | Greeting now discloses the AI and the recording; retention set to 30 days (3 Dec 2026). No speaker ID, and user memory is off. |

## The guard

`scripts/biometric-guard.test.ts` (part of `npm run test:unit`) fails the
build if a face/voice-ID package, a browser FaceDetector, a cloud face or
speaker API, LiveKit agents, speaker diarization or user voice cloning appears
in the code, or if the privacy page loses its Biometric information section.

## Before adding any biometric feature

Do every step **before** the guard exception goes in:

1. Publish a written retention and destruction schedule on /privacy. Destroy
   the data when its purpose is met, or within 3 years of the person's last
   interaction, whichever comes first.
2. Show a separate consent screen that names the data, its purpose and how
   long it is kept. Store the signed consent (user id, policy version,
   timestamp) in the database.
3. Never sell, lease, trade or profit from the data. Share it only with
   processors named on /privacy.
4. Keep it encrypted and access-controlled at least as well as passwords.
5. Add the file to `ALLOWED` in the guard with the date and PR number.

Not legal advice. Have an Illinois privacy attorney review the plan before
any biometric feature ships.
