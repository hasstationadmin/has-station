const clock=require('./flightScheduleTime');
const equipment={'77W':'B777-300ER','772':'B777-200','77L':'B777-200LR','773':'B777-300','788':'B787-8','789':'B787-9','781':'B787-10','388':'A380-800','359':'A350-900','351':'A350-1000','332':'A330-200','333':'A330-300','339':'A330-900','338':'A330-800','7M8':'B737 MAX 8','7M9':'B737 MAX 9','738':'B737-800','739':'B737-900','320':'A320','321':'A321','32N':'A320NEO','32Q':'A321NEO'};
function parse(html,{flightNo,station,leg,now=new Date()}){
 const marker=/__NEXT_DATA__\s*=\s*/.exec(html);if(!marker)throw Error('Public schedule unavailable');
 // JSON only: never execute scripts supplied by the public website.
 const tail=html.slice(marker.index+marker[0].length),end=tail.indexOf(';__NEXT_LOADED_PAGES__');
 if(end<0)throw Error('Public schedule format changed');
 const flight=JSON.parse(tail.slice(0,end)).props?.initialState?.flightTracker?.flight;
 const match=/^([A-Z0-9]{2})\s*0*(\d{1,4})$/.exec(flightNo);
 if(!flight||!match||flight.resultHeader?.carrier?.fs!==match[1]||Number(flight.resultHeader.flightNumber)!==Number(match[2]))throw Error('Flight does not match');
 const airport=flight[leg==='inbound'?'arrivalAirport':'departureAirport'];
 if((airport?.iata||airport?.fs)!==station||flight.status?.diverted||flight.flightNote?.canceled)throw Error('No matching scheduled service');
 const scheduled=flight.schedule?.[leg==='inbound'?'scheduledArrival':'scheduledDeparture'];
 if(!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(scheduled||''))throw Error('Scheduled time unavailable');
 const age=Math.abs(Date.parse(scheduled.slice(0,10)+'T12:00:00Z')-now.getTime());if(age>8*86400000)throw Error('Public schedule is out of date');
 const eq=flight.additionalFlightInfo?.equipment;
 const name=String(eq?.name||'').replace(/^Airbus\s+/i,'').replace(/^Boeing\s+/i,'B').toUpperCase().replace(/\s+/g,' ').trim();
 const aircraftType=equipment[eq?.iata]||(/^[AB]\d[A-Z0-9 -]{1,35}$/.test(name)?name:'');
 return {time:clock.normalize(scheduled.slice(11,16)),date:scheduled.slice(0,10),aircraftType,source:'FlightStats',sourceUrl:'https://www.flightstats.com/v2/flight-tracker/'+match[1]+'/'+Number(match[2])};
}
async function lookup(input){
 const match=/^([A-Z0-9]{2})\s*0*(\d{1,4})$/.exec(input.flightNo);if(!match)throw Error('Unsupported flight number');
 const url='https://www.flightstats.com/v2/flight-tracker/'+match[1]+'/'+Number(match[2]);
 const response=await fetch(url,{signal:AbortSignal.timeout(12000),headers:{'User-Agent':'Mozilla/5.0','Accept':'text/html'}});
 if(!response.ok)throw Error('Public source unavailable');
 const html=await response.text();if(html.length>2000000)throw Error('Public response too large');
 return parse(html,input);
}
module.exports={lookup,parse};
