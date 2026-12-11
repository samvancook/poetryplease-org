"""Read one local verified finished video. Never receive excerpt text as a prompt.

Prefer embedded timed text; otherwise use a pinned, local Whisper decoder with
temperature zero. No upload to a speech API, no editorial approval, no fuzzy match.
"""
import sys,json,subprocess,re,hashlib,os,importlib.metadata,pathlib
MODEL='Systran/faster-whisper-small.en'
REVISION='d1d751a5f8271d482d14ca55d9e2deeebbae577f'

def command(args):
    return subprocess.run(args,check=True,capture_output=True,text=True).stdout

def main():
    source=pathlib.Path(sys.argv[1]);destination=pathlib.Path(sys.argv[2])
    probe=json.loads(command(['ffprobe','-v','error','-show_streams','-show_format','-of','json',str(source)]))
    duration=float(probe['format']['duration'])
    tracks=[s for s in probe['streams'] if s['codec_type']=='subtitle']
    raw={};segments=[]
    if len(tracks)>1:raise RuntimeError('ambiguous_embedded_subtitle_tracks')
    if tracks:
        srt=command(['ffmpeg','-nostdin','-v','error','-i',str(source),'-map','0:'+str(tracks[0]['index']),'-f','srt','-'])
        def ms(h,m,s,milli):return ((int(h)*60+int(m))*60+int(s))*1000+int(milli)
        for block in re.split(r'\n\s*\n',srt.strip()):
            lines=block.splitlines();match=next((re.match(r'(\d+):(\d+):(\d+),(\d+) --> (\d+):(\d+):(\d+),(\d+)',l) for l in lines if '-->'in l),None)
            if not match:continue
            idx=next(i for i,l in enumerate(lines)if '-->'in l)
            text=re.sub(r'<[^>]+>','', ' '.join(lines[idx+1:])).strip()
            if text:segments.append({'fromMs':ms(*match.groups()[:4]),'toMs':ms(*match.groups()[4:]),'text':text})
        raw={'method':'embedded_subtitle_track','stream':tracks[0],'srt':srt}
    else:
        import ctranslate2
        from huggingface_hub import snapshot_download
        from faster_whisper import WhisperModel
        ctranslate2.set_random_seed(0)
        model_path=snapshot_download(MODEL,revision=REVISION,allow_patterns=['model.bin','config.json','tokenizer.json','vocabulary.txt'])
        threads=min(4,os.cpu_count() or 2)
        model=WhisperModel(model_path,device='cpu',compute_type='int8',cpu_threads=threads,num_workers=1)
        decoded,info=model.transcribe(str(source),language='en',temperature=0,beam_size=5,best_of=1,
            condition_on_previous_text=False,initial_prompt=None,vad_filter=False,word_timestamps=False)
        detailed=[]
        for s in decoded:
            if s.text.strip():
                segments.append({'fromMs':round(s.start*1000),'toMs':round(s.end*1000),'text':s.text.strip()})
                detailed.append({'fromMs':round(s.start*1000),'toMs':round(s.end*1000),'text':s.text,
                    'avgLogProbability':s.avg_logprob,'noSpeechProbability':s.no_speech_prob})
        model_hash=hashlib.sha256(pathlib.Path(model_path,'model.bin').read_bytes()).hexdigest()
        raw={'method':'machine_transcription','model':MODEL,'revision':REVISION,'modelWeightsSha256':model_hash,
            'language':'en','temperature':0,'beamSize':5,'bestOf':1,'seed':0,'conditionOnPreviousText':False,
            'initialPrompt':None,'vadFilter':False,'computeType':'int8','device':'cpu','cpuThreads':threads,
            'software':{p:importlib.metadata.version(p) for p in ['faster-whisper','ctranslate2','av','huggingface-hub']},
            'segments':detailed,'editoriallyApproved':False}
    if not segments:raise RuntimeError('no_transcript_segments')
    previous=0
    for segment in segments:
        if segment['fromMs']<previous or segment['toMs']<=segment['fromMs'] or segment['toMs']>duration*1000+1000:
            raise RuntimeError('invalid_or_overlapping_transcript_timing')
        previous=segment['toMs']
    destination.write_text(json.dumps({'durationSeconds':duration,'segments':segments,'provenance':raw,
        'mediaProbe':probe,'ffmpegVersion':command(['ffmpeg','-version']).splitlines()[0]},ensure_ascii=False))
    print(json.dumps({'method':raw['method'],'segmentCount':len(segments),'durationSeconds':duration}))

if __name__=='__main__':main()
