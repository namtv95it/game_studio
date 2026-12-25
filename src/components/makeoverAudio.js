import completeUrl from '../assets/sound/merge-complete.mp3'

// A single gain bus per mounted game. Create the audio context on a user gesture.
export function createMakeoverAudio(){
  let ctx, master, noise, active, volume=.55, nextStroke=0
  const completion=new Audio(completeUrl)
  const playing=new Set()
  function unlock(){
    if(!volume || !window.AudioContext)return false
    if(!ctx){
      ctx=new AudioContext()
      master=ctx.createGain()
      master.gain.value=volume
      master.connect(ctx.destination)
      noise=ctx.createBuffer(1,ctx.sampleRate,ctx.sampleRate)
      const data=noise.getChannelData(0)
      for(let i=0;i<data.length;i++)data[i]=Math.random()*2-1
    }
    if(ctx.state==='suspended')ctx.resume().catch(()=>{})
    return true
  }
  function voice(source,output,level,duration,delay=0){
    const t=ctx.currentTime+delay
    const gain=ctx.createGain()
    gain.gain.setValueAtTime(0,t)
    gain.gain.linearRampToValueAtTime(level,t+.009)
    output.connect(gain).connect(master)
    const node={source,gain}
    playing.add(node)
    source.onended=()=>{playing.delete(node);gain.disconnect()}
    source.start(t)
    if(duration){
      gain.gain.exponentialRampToValueAtTime(.0001,t+duration)
      source.stop(t+duration+.01)
    }
    return node
  }
  function tone(from,to,duration,level=.13,delay=0,type='sine'){
    const osc=ctx.createOscillator()
    osc.type=type
    const t=ctx.currentTime+delay
    osc.frequency.setValueAtTime(from,t)
    osc.frequency.exponentialRampToValueAtTime(to,t+duration)
    return voice(osc,osc,level,duration,delay)
  }
  function hiss(hz,level,length){
    const source=ctx.createBufferSource()
    source.buffer=noise
    source.loop=true
    const filter=ctx.createBiquadFilter()
    filter.type='bandpass'
    filter.frequency.value=hz
    filter.Q.value=.8
    source.connect(filter)
    return voice(source,filter,level,length)
  }
  function fade(node){
    const t=ctx.currentTime
    node.gain.gain.cancelScheduledValues(t)
    node.gain.gain.setTargetAtTime(0,t,.009)
    node.source.stop(t+.045)
  }
  function release(){
    if(active)active.forEach(fade)
    active=null
    nextStroke=0
  }
  function stop(){
    completion.pause()
    active=null
    nextStroke=0
    playing.forEach(fade)
  }
  function select(){
    release()
    if(unlock())tone(520,990,.105)
  }
  function begin(icon){
    release()
    if(!unlock())return
    if(icon==='shower')active=[hiss(4100,.18,0),hiss(950,.09,0)]
    if(icon==='clipper')active=[tone(122,122,0,.075,0,'sawtooth'),tone(244,244,0,.045),hiss(1600,.055,0)]
    if(icon==='fan')active=[hiss(420,.16,0),tone(80,80,0,.08,0,'triangle')]
  }
  function stroke(icon,wrong){
    if(!ctx || !volume)return
    if(!wrong && ctx.currentTime<nextStroke)return
    nextStroke=ctx.currentTime+.085
    switch(icon){
      case 'comb': hiss(2300,.19,.13);tone(500,260,.055,.055);break
      case 'brush': hiss(1250,.32,.22);break
      case 'shower': tone(640+Math.random()*160,1400,.07,.035);break
      case 'clipper': hiss(2800,.12,.095);break
      case 'tweezers': tone(1450,340,.12,.18,0,'triangle');break
      case 'paint': hiss(890,.3,.22);break
      case 'bucket': hiss(580,.45,.32);tone(190,75,.27,.22);break
      case 'glue': tone(260,770,.12);tone(350,125,.15,.16,.09);break
    }
    if(wrong){
      tone(335,240,.18,.17,.13,'triangle')
      tone(224,108,.29,.15,.26,'triangle')
    }
  }
  function success(final){
    release()
    if(!ctx || !volume)return
    if(final){
      completion.volume=volume*.55
      completion.currentTime=0
      completion.play().catch(()=>{})
    }else{
      tone(784,784,.38)
      tone(1047,1047,.43,.14,.085)
    }
  }
  return {unlock,select,begin,stroke,release,stop,success,
    setVolume(value){
      volume=value
      completion.volume=value*.55
      if(!value)stop()
      if(master)master.gain.setTargetAtTime(value,ctx.currentTime,.012)
    },
    dispose(){
      stop()
      ctx?.close().catch(()=>{})
      ctx=master=noise=null
      playing.clear()
    }
  }
}
