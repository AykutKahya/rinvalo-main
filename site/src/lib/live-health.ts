export type Coverage={groups:number;polled:number;successful:number;failed:number;observed:number};
export function evaluateLiveHealth(checkedAt:unknown,coverage:unknown,now=Date.now()){
 const stamp=typeof checkedAt==="string"?Date.parse(checkedAt):NaN;
 const age=Number.isFinite(stamp)?Math.round((now-stamp)/1000):null;
 const c=coverage as Partial<Coverage>|null;
 const valid=!!c&&["groups","polled","successful","failed","observed"].every(k=>typeof c[k as keyof Coverage]==="number"&&Number.isFinite(c[k as keyof Coverage])&&c[k as keyof Coverage]!>=0);
 const reasons:string[]=[];
 if(age===null||age< -60||age>180)reasons.push("collector_stale");
 if(!valid)reasons.push("coverage_invalid");
 else if(c!.groups!>0&&c!.successful===0)reasons.push("provider_unavailable");
 else if(c!.failed!>0)reasons.push("provider_partial");
 const status=reasons.some(r=>r!=="provider_partial")?"unhealthy":reasons.length?"degraded":"healthy";
 return {status,checkedAt:age===null?null:checkedAt,ageSeconds:age,reasons,coverage:valid?{groups:c!.groups,polled:c!.polled,successful:c!.successful,failed:c!.failed,observed:c!.observed}:null};
}
