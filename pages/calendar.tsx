
import { useEffect, useState } from "react";
import { SPOTS } from "../lib/spots";
import { groupByDate } from "../lib/utils";

type Day = { date:string; highs:string[]; lows:string[]; tmax?:number; tmin?:number; rainMax?:number; windMax?:number };
export default function Calendar(){
  const [spotId,setSpotId]=useState<string>("");
  const active = SPOTS.find(s=>s.id===spotId) || SPOTS[0];
  const [rows,setRows]=useState<Day[]>([]);

  const cacheSet = (k:string,v:any)=>localStorage.setItem(k, JSON.stringify({t:Date.now(), v}));
  const cacheGet = (k:string)=>{ try{ const o=JSON.parse(localStorage.getItem(k)||""); if(!o) return null; return o.v; }catch{return null;} };

  const load = async ()=>{
    if(!active.noaaStation) { setRows([]); return; }
    const start = new Date();
    const end = new Date(start.getTime()+29*86400000);
    const b = start.toISOString().slice(0,10).replace(/-/g,"");
    const e = end.toISOString().slice(0,10).replace(/-/g,"");
    try{
      const [tidesRes, wxRes] = await Promise.all([
        fetch(`/api/noaa?station=${active.noaaStation}&begin=${b}&end=${e}`),
        fetch(`/api/weather?lat=${active.lat}&lon=${active.lon}&daily=1`)
      ]);
      const tides = JSON.parse(await tidesRes.text());
      const wx = JSON.parse(await wxRes.text());
      cacheSet(`cal-${active.noaaStation}`, tides);
      cacheSet(`wxcal-${active.id}`, wx);
      const preds = (tides.predictions||[]) as {t:string; type:"H"|"L"}[];
      const by = groupByDate(preds);
      const wxByDate: Record<string, Day> = {};
      if(wx && wx.daily && wx.daily.time){
        wx.daily.time.forEach((iso:string,idx:number)=>{
          const key = iso;
          wxByDate[key] = {
            date: new Date(iso).toLocaleDateString(),
            highs: [], lows: [],
            tmax: Math.round(wx.daily.temperature_2m_max?.[idx] ?? NaN),
            tmin: Math.round(wx.daily.temperature_2m_min?.[idx] ?? NaN),
            rainMax: Math.round(wx.daily.precipitation_probability_max?.[idx] ?? NaN),
            windMax: Math.round(wx.daily.wind_speed_10m_max?.[idx] ?? NaN)
          };
        });
      }
      const days = new Set<string>();
      Object.keys(by).forEach(k=>days.add(k));
      if(wx && wx.daily && wx.daily.time){ wx.daily.time.forEach((iso:string)=>days.add(iso)); }
      const sorted = Array.from(days).sort();
      const list = sorted.map(k=>{
        const base = wxByDate[k] ?? {date:new Date(k).toLocaleDateString(), highs:[], lows:[]};
        return {...base, highs: by[k].H, lows: by[k].L};
      });
      setRows(list);
    }catch{
      const tides = cacheGet(`cal-${active.noaaStation}`);
      const wx = cacheGet(`wxcal-${active.id}`);
      if(tides){
        const preds = (tides.predictions||[]) as {t:string; type:"H"|"L"}[];
        const by = groupByDate(preds);
        const list = Object.keys(by).sort().map(k=>({
          date: new Date(k).toLocaleDateString(),
          highs: by[k].H,
          lows: by[k].L
        }));
        setRows(list);
      }
    }
  };
  useEffect(()=>{ if(spotId) load(); },[spotId]);

  return <><div className="page-bg">
    <div className="card">
      <div className="small">Spot</div>
      <select value={spotId} onChange={e=>setSpotId(e.target.value)}>
        {SPOTS.map(s=><option key={s.id} value={s.id}>{s.name}</option>)}
      </select>
    </div>
    <div className="card">
      <h3>Tides and Forecast</h3>
      <table className="table">
        <thead><tr><th>Date</th><th>Highs</th><th>Lows</th><th>Hi/Lo</th><th>Wind max</th><th>Rain max</th></tr></thead>
        <tbody>
        {rows.length===0 ? <tr><td colSpan={6}>Choose a spot</td></tr> :
          rows.map((d,i)=><tr key={i}>
            <td>{d.date}</td>
            <td>{d.highs.join(", ")||"—"}</td>
            <td>{d.lows.join(", ")||"—"}</td>
            <td>{(d.tmax!==undefined&&d.tmin!==undefined)?`${d.tmax}°/${d.tmin}°`:"—"}</td>
            <td>{(d.windMax!==undefined)?`${d.windMax} mph`:"—"}</td>
            <td>{(d.rainMax!==undefined)?`${d.rainMax}%`:"—"}</td>
          </tr>)
        }
        </tbody>
      </table>
    </div>
  </div></>;
}
