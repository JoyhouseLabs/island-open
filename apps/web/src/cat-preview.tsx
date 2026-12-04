import React, {useRef} from 'react';
import {createRoot} from 'react-dom/client';
import {Canvas,useFrame} from '@react-three/fiber';
import {OrbitControls,ContactShadows} from '@react-three/drei';
import {speciesProfiles} from '@island/contracts';
import {AnimalMesh,type AnimalAnim} from './animals/AnimalMesh';
const audio = new Audio('/assets/voice-cat.wav');
function meow(){audio.currentTime=0;void audio.play();}
function Cat(){
 const anim=useRef<AnimalAnim>({phase:0,moving:false,action:'none',mouth:0});
 useFrame(()=>{anim.current.phase=performance.now()/1000;anim.current.action=audio.paused?'none':'pet';anim.current.mouth=!audio.paused && speciesProfiles.cat.voiceBeats!.some(([start,end])=>audio.currentTime>=start && audio.currentTime<end)?1:0;});
 return <group onClick={meow}><AnimalMesh species="cat" anim={anim.current}/></group>;
}
function App(){return <main style={{height:'100dvh',fontFamily:'system-ui',color:'#334d40'}}><header style={{position:'absolute',zIndex:2,left:36,top:24}}><h1 style={{fontSize:30,marginBottom:8}}>四脚着地的小猫</h1><p>摸摸我，我会喵喵喵</p></header><Canvas shadows camera={{position:[3.3,1.9,4.6],fov:32}}><color attach="background" args={['#f5f1e6']}/><ambientLight intensity={1.6}/><directionalLight position={[3,6,4]} intensity={2.3} castShadow/><Cat/><ContactShadows position={[0,-.015,0]} opacity={.32} scale={6} blur={2.5} far={4}/><OrbitControls target={[0,.7,-.1]} minDistance={3.5} maxDistance={7} enablePan={false}/></Canvas><footer style={{position:'absolute',bottom:26,left:0,right:0,textAlign:'center'}}><button onClick={meow} style={{border:0,borderRadius:30,background:'#41634d',color:'white',padding:'12px 30px',fontSize:18}}>喵喵喵</button><p>拖一拖，看看我的尾巴和胡须</p></footer></main>};createRoot(document.getElementById('root')!).render(<App/>);
