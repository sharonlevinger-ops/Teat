#!/usr/bin/env python3
"""Herald's voice lines -> tables/golden-hoard/voice/*.mp3
Usage: python3 tools/make_voice.py en_GB-northern_english_male-medium.onnx   (needs piper-tts and ffmpeg)
Voice: Piper en_GB-northern_english_male-medium, trained on OpenSLR 83 (CC BY-SA 4.0)."""
import os, subprocess, sys, tempfile, wave
from piper import PiperVoice, SynthesisConfig
OUT = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'tables', 'golden-hoard', 'voice')
LINES = {
  'welcome': 'Welcome to the golden hoard!',
  'game-over': 'The dragon keeps its gold. Game over.',
  'ball-saved': 'Ball saved!',
  'danger': 'Careful, knight!',
  'tilt': 'Tilt!',
  'skill-shot': 'Skill shot!',
  'lock-lit': 'The castle gate is open!',
  'ball-locked': 'Ball locked!',
  'multiball': 'Siege! Multiball!',
  'jackpot': 'Jackpot!',
  'super-lit': 'Super jackpot is lit!',
  'super-jackpot': 'Super jackpot!',
  'stolen': 'You stole the hoard!',
  'hoard-full': 'The hoard is full! Steal it now!',
  'stirs': 'The dragon stirs.',
  'wakes': 'The dragon is awake! Strike the lit shots!',
  'strike': 'A mighty strike!',
  'slay-lit': 'Into the cave! Slay the dragon!',
  'slain': 'The dragon is slain!',
  'sleeps': 'The dragon sleeps again.',
  'combo-2': 'Fireball! Double!',
  'combo-3': 'Fireball! Triple!',
  'combo-4': 'Fireball! Four in a row!',
  'firestorm': 'Firestorm!',
  'runes': 'The runes awaken!',
  'golden-hoard': 'The golden hoard is yours! Take it all!',
  'grand': 'All the gold in the kingdom!',
  'pit': 'What hides in the dungeon?',
  'kickback': 'Dragon fire!',
  'multiplier': 'Multiplier!',
}
voice = PiperVoice.load(sys.argv[1]); os.makedirs(OUT, exist_ok=True)
for k, text in LINES.items():
    with tempfile.NamedTemporaryFile(suffix='.wav') as t:
        with wave.open(t.name, 'wb') as w: voice.synthesize_wav(text, w, syn_config=SynthesisConfig(length_scale=.95))
        # lower and larger than life, with the echo of a stone hall
        f = 'silenceremove=1:0:-45dB,asetrate=22050*0.87,aresample=22050,aecho=0.8:0.55:70:0.26,loudnorm=I=-15:TP=-1.5'
        subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', t.name, '-af', f, '-ac', '1', '-ar', '22050', '-b:a', '48k', os.path.join(OUT, k + '.mp3')], check=True)
