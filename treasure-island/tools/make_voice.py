#!/usr/bin/env python3
"""Captain's voice lines -> tables/treasure-island/voice/*.mp3
Usage: python3 tools/make_voice.py en_GB-northern_english_male-medium.onnx   (needs piper-tts and ffmpeg)
Voice: Piper en_GB-northern_english_male-medium, trained on OpenSLR 83 (CC BY-SA 4.0)."""
import os, subprocess, sys, tempfile, wave
from piper import PiperVoice, SynthesisConfig
OUT = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'tables', 'treasure-island', 'voice')
LINES = {
  'welcome': 'Welcome to Treasure Island!', 'game-over': 'Dead men tell no tales. Game over.', 'ball-saved': 'Man overboard! Ball saved.',
  'danger': 'Steady, sailor!', 'tilt': 'Tilt!', 'skill-shot': 'Skill shot!', 'lock-lit': 'The skull is hungry!', 'ball-locked': 'Ball locked!',
  'multiball': 'Broadside! Multiball!', 'jackpot': 'Jackpot!', 'super-lit': 'Super jackpot is lit!', 'super-jackpot': 'Super jackpot!',
  'banked': 'Loot banked!', 'banked-big': 'A king\'s ransom! Loot banked!', 'loot-lost': 'The loot went down with the ship!', 'hold-full': 'The hold is full! Bank it now!',
  'combo-2': 'Skull war! Double!', 'combo-3': 'Skull war! Triple!', 'combo-4': 'Skull war! Four in a row!', 'fury': 'Skull fury!',
  'buried': 'You found the buried treasure!', 'map-complete': 'X marks the spot! The map is complete!', 'boarding': 'Board that ship!',
  'cannon': 'Fire the cannon!', 'multiplier': 'Multiplier!', 'cannons-ready': 'Cannons loaded!',
}
voice = PiperVoice.load(sys.argv[1]); os.makedirs(OUT, exist_ok=True)
for k, text in LINES.items():
    with tempfile.NamedTemporaryFile(suffix='.wav') as t:
        with wave.open(t.name, 'wb') as w: voice.synthesize_wav(text, w, syn_config=SynthesisConfig(length_scale=.95))
        # a little lower and larger than life, with a short cave echo
        f = 'silenceremove=1:0:-45dB,asetrate=22050*0.9,aresample=22050,aecho=0.8:0.5:55:0.22,loudnorm=I=-15:TP=-1.5'
        subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', t.name, '-af', f, '-ac', '1', '-ar', '22050', '-b:a', '48k', os.path.join(OUT, k + '.mp3')], check=True)
