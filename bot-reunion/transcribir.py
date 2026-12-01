# Transcribe /trabajo/audio.webm con la configuración probada (faster-whisper 1.0.3, turbo int8, beam 5).
# Corre en un contenedor sin red.
import json
import sys

from faster_whisper import WhisperModel

hilos = int(sys.argv[1]) if len(sys.argv) > 1 else 3
modelo = WhisperModel('/modelo', device='cpu', compute_type='int8', cpu_threads=hilos)
segmentos, info = modelo.transcribe('/trabajo/audio.webm', language='es', beam_size=5, vad_filter=True)
tramos = [{'ini': round(s.start, 2), 'fin': round(s.end, 2), 'texto': s.text.strip()} for s in segmentos]
with open('/trabajo/tramos.json', 'w', encoding='utf-8') as f:
    json.dump({'duracion': round(info.duration, 1), 'tramos': tramos}, f, ensure_ascii=False)
print('listo', len(tramos))
