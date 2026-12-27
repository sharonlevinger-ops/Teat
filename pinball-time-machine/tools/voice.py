# Records the narrator clips with piper-tts. usage: voice.py <model.onnx> [clip ...]
import json, subprocess, sys, tempfile, os
here = os.path.dirname(os.path.abspath(__file__)); out = os.path.join(here, '..', 'assets', 'voice')
for name, text in json.load(open(os.path.join(here, 'voice.json'))).items():
    if sys.argv[2:] and name not in sys.argv[2:]: continue
    wav = tempfile.mktemp('.wav')
    subprocess.run([sys.executable, '-m', 'piper', '-m', sys.argv[1], '-f', wav, '--length-scale', '0.95'], input=text.encode(), check=True, capture_output=True)
    fx = 'silenceremove=start_periods=1:start_threshold=-45dB,areverse,silenceremove=start_periods=1:start_threshold=-45dB,areverse,highpass=f=110,equalizer=f=2600:t=q:w=1.2:g=3,aecho=0.85:0.6:46|83:0.20|0.12,loudnorm=I=-15:TP=-1.5'
    subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', wav, '-af', fx, '-ac', '1', '-ar', '22050', '-b:a', '56k', f'{out}/{name}.mp3'], check=True)
    os.remove(wav)
