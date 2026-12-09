import {create} from 'zustand';
import {persist} from 'zustand/middleware';
export const usePreferences=create<{zoom:number;setZoom:(n:number)=>void;compact:boolean;setCompact:(b:boolean)=>void}>()(persist(set=>({zoom:1,setZoom:zoom=>set({zoom}),compact:false,setCompact:compact=>set({compact})}),{name:'frameflow-layout-v1'}));
