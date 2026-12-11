'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const root = path.resolve(__dirname,'..');
const source = fs.readFileSync(path.join(root,'assets/app.js'),'utf8');
const html = fs.readFileSync(path.join(root,'index.html'),'utf8');
const style = fs.readFileSync(path.join(root,'assets/style.css'),'utf8');
const getDate = () => {
  const parts = new Intl.DateTimeFormat('en-US',{timeZone:'America/Santo_Domingo',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date());
  const val = key => parts.find(p=>p.type===key).value;
  return val('year')+'-'+val('month')+'-'+val('day');
};

async function mount(snapshot, failure=false, scoreboard=null) {
  const nodes = new Map();
  function node(id) {
    if(!nodes.has(id)) nodes.set(id,{
      textContent: id==='seed' ? JSON.stringify({as_of:null, games:[]}) : '',
      innerHTML: '', className:'', disabled:false, listeners:{},
      classList:{toggle(){},add(){},remove(){}},
      addEventListener(event,callback){this.listeners[event]=callback;},
      querySelectorAll(){return [];}
    });
    return nodes.get(id);
  }
  const context = {
    document:{getElementById:node},Intl,Date,URL,console,
    location:{protocol:'https:'},
    fetch: async (url) => {
      if (failure) throw new Error('network');
      if (String(url).includes('site.api.espn.com')) {
        if (!scoreboard) throw new Error('ESPN no disponible en la prueba');
        return {ok:true,json:async()=>scoreboard};
      }
      return {ok:true,json:async()=>snapshot};
    }
  };
  vm.runInNewContext(source,context);
  await new Promise(r=>setTimeout(r,20));
  return {node};
}

(async () => {
  assert.match(html,/id="games"/);
  assert.match(html,/<noscript>/);
  assert.doesNotMatch(html,/id="games"[^>]*aria-live/);
  assert.match(html,/og:image/);
  assert.match(html,/No afiliado a la NBA ni a ESPN/);
  assert.match(html,/id="team-filter"/);
  assert.match(html,/Descargar historial CSV/);
  assert.match(html,/how-it-works/);
  assert.match(html,/Historial: últimos 7 días/);
  assert.match(html,/id="scouting-games"/);
  assert.match(html,/id="news-list"/);
  assert.match(html,/class="news-grid"/);
  assert.match(html,/id="back-to-top"/);
  assert.match(html,/Noticias NBA/);
  assert.doesNotMatch(html,/thescore|theScore/i);
  assert.match(source,/const LIVE_INTERVAL_MS = 10000;/);
  assert.match(source,/const IDLE_INTERVAL_MS = 30000;/);
  assert.match(source,/visibilityState === 'hidden'/);
  assert.match(source,/nextLiveRetryAt/);
  assert.match(source,/prob-strong/);
  assert.match(source,/streak-container/);
  assert.match(source,/g\.win === true/);
  assert.match(source,/g\.win === false/);
  assert.match(source,/updateBackToTop/);
  assert.match(source,/scrollTo\(\{top: 0, behavior: reducedMotion \? 'auto' : 'smooth'\}\)/);
  assert.match(style,/scroll-snap-type:\s*x mandatory/);
  assert.match(style,/\.news-card/);
  assert.match(style,/\.back-to-top\.visible/);
  assert.match(style,/\.streak-item/);
  assert.match(style,/\.streak-win/);
  assert.match(style,/\.streak-loss/);
  assert.match(style,/\.streak-tie/);
  assert.match(style,/\.team-leaders/);
  assert.match(style,/\.possible-starter-badge/);
  assert.match(source,/function teamLeadersPanel/);
  assert.match(source,/verifiedPlayerSides/);
  assert.match(html,/id="model-validation"/);
  assert.match(html,/id="elo-validation"/);
  assert.match(html,/id="calibration-chart"/);
  assert.match(html,/id="paired-diagnostics"/);
  assert.match(html,/id="model-versions"/);
  assert.match(html,/id="history-filter"/);
  assert.match(html,/data-history-filter="hit"/);
  assert.match(html,/data-history-filter="miss"/);
  assert.match(html,/data-history-filter="pending"/);
  assert.match(html,/skeleton-game/);
  assert.match(html,/skeleton-metric/);
  assert.match(source,/const sorted = safe\.slice\(\)\.sort/);
  assert.match(html,/id="data-health"/);
  assert.match(html,/id="history-list"/);
  assert.match(html,/id="quality-caveat"/);
  assert.doesNotMatch(html,/id="details"|id="export"/);
  const today=getDate(),future=new Date(Date.now()+3*3600_000).toISOString();
  const game={
    id:'test-123', date:today, datetime:future, status:'pre',
    away:{id:'1',abbr:'BOS',name:'Boston Celtics'},
    home:{id:'2',abbr:'NYK',name:'New York Knicks'},
    prediction:{away_pct:36.6,home_pct:63.4,reason:'Ventaja por localía y mejor forma reciente.'}
  };
  let view=await mount({as_of:new Date().toISOString(),date:today,games:[game]});
  assert.match(view.node('games').innerHTML,/Boston Celtics/);
  assert.match(view.node('games').innerHTML,/New York Knicks/);
  assert.match(view.node('games').innerHTML,/36\.6/);
  assert.match(view.node('games').innerHTML,/63\.4/);
  assert.match(view.node('games').innerHTML,/Ventaja por localía/);
  const contextGame={...game,context:{
    official_injury_report:'https://official.nba.com/nba-injury-report-2026-27-season/',
    context_updated_at:new Date().toISOString(),
    injuries:{away:{source:'https://www.espn.com/nba/team/injuries/_/name/1',items:[
      {player:'Jugador BOS',status:'Cuestionable',reason:'Tobillo'}]},home:{items:[]}},
    news:[{title:'Noticia relacionada',source:'FOX Sports',published:'hoy',
      url:'https://www.foxsports.com/stories/nba/test'}]
  }};
  const contextView=await mount({as_of:new Date().toISOString(),date:today,games:[contextGame],
    news:[{title:'Titular FOX',source:'FOX Sports',published:'hoy',
      url:'https://www.foxsports.com/stories/nba/headline'}],
    news_updated_at:new Date().toISOString()});
  assert.match(contextView.node('games').innerHTML,/Jugador BOS/);
  assert.match(contextView.node('games').innerHTML,/Cuestionable/);
  assert.match(contextView.node('games').innerHTML,/Ver el informe oficial de lesiones de la NBA/);
  assert.match(contextView.node('games').innerHTML,/Noticia relacionada/);
  assert.match(contextView.node('news-list').innerHTML,/Titular FOX/);
  assert.match(contextView.node('news-list').innerHTML,/FOX Sports/);
  const pastDate = new Date(Date.now()-86400000).toISOString().slice(0,10);
  const archiveGame={...game,id:'past',date:pastDate,status:'post',historical:true,
    home_score:24,away_score:27,player_stats:{
      '1':[{id:'bos-1',name:'Jugador Boston',pts:27,reb:6,ast:8,min:'34:10',starter:true}],
      '2':[{id:'ny-1',name:'Jugador Nueva York',pts:24,reb:11,ast:3,min:'36:02',starter:true}]
    }};
  const archiveView=await mount({as_of:new Date().toISOString(),
    date:today,games:[archiveGame,game]});
  assert.match(archiveView.node('date-tabs').innerHTML,/data-date=/);
  // Elegir fecha pasada en la interfaz y mostrar resultado verdadero.
  const historicalTab = archiveView.node('date-tabs').innerHTML;
  assert.match(historicalTab,new RegExp(pastDate));
  assert.match(source,/archive-note/);
  const boxArchiveView=await mount({as_of:new Date().toISOString(),games:[archiveGame]});
  assert.match(boxArchiveView.node('games').innerHTML,/Jugador Boston/);
  assert.match(boxArchiveView.node('games').innerHTML,/27/);
  assert.match(boxArchiveView.node('games').innerHTML,/36:02/);
  assert.match(boxArchiveView.node('games').innerHTML,/Team Leaders/);
  assert.match(boxArchiveView.node('games').innerHTML,/Jugador Nueva York/);
  const partialView = await mount({as_of:new Date().toISOString(),
      games:[{...archiveGame,home_score:112,away_score:108}]});
  assert.match(partialView.node('games').innerHTML,/108.*MARCADOR.*112/);
  assert.doesNotMatch(partialView.node('games').innerHTML,/Jugador Boston/);
  const franchiseOptions = view.node('team-filter').innerHTML;
  assert.equal((franchiseOptions.match(/<option /g) || []).length,31);
  assert.match(franchiseOptions,/value="6">Dallas Mavericks/);
  assert.match(franchiseOptions,/value="13">Los Angeles Lakers/);
  const csvContext = {document:{getElementById:()=>({textContent:'{"games":[]}'})},Intl,Date};
  vm.runInNewContext(source.slice(0,source.indexOf("  function renderLive()")) +
    'globalThis.testCsv = historyCsv;})();',csvContext);
  const history = {predictions:{
    '123':{home:'Team, "A"',away:'Team B',home_pct:62,away_pct:38,
      model:'hybrid-v2-v3-experimental', result:{winner:'away',away_score:112,home_score:100}},
    '401909456':{home:'Boston',away:'San Antonio'}
  }};
  const csv = csvContext.testCsv(history);
  assert.match(csv,/"model","prediction_result"/);
  assert.match(csv,/"123","","","Team B","Team, ""A""","38","62","away","112","100","hybrid-v2-v3-experimental","fallo"/);
  assert.doesNotMatch(csv,/401909456/);

  const revisionGame = {...game,
    prediction:{...game.prediction,predicted_at:new Date(Date.now()-3600_000).toISOString()},
    revised_prediction:{home_pct:57.2,away_pct:42.8,
      predicted_at:new Date().toISOString(),model:'elo-forma10-v2',reason:'Actualizado'}};
  const revisionView = await mount({as_of:new Date().toISOString(),date:today,games:[revisionGame]});
  assert.match(revisionView.node('games').innerHTML,/ACTUALIZADO PREPARTIDO/);
  assert.match(revisionView.node('games').innerHTML,/Primera predicción:/);
  assert.match(revisionView.node('games').innerHTML,/57\.2/);
  assert.match(revisionView.node('games').innerHTML,/63\.4/);
  assert.match(view.node('scouting-games').innerHTML,/Análisis descriptivo todavía no disponible/);
  const scoutGame = {...game, scouting:{
    favorite:'New York Knicks',favorite_pct_original:63.4,
    classification:'Ventaja moderada',
    away_form:{games:10,wins:6,margin:3.1},
    home_form:{games:10,wins:8,margin:6.2},
    observations:['Los equipos tienen una diferencia de rendimiento.']
  }};
  const cup = {...scoutGame, id:'401909456', status:'post', away_score:108, home_score:112,
    revised_prediction:revisionGame.revised_prediction};
  const cupView = await mount({as_of:new Date().toISOString(),date:today,games:[cup],
    history_recent:[{id:cup.id, home_pct:77, away_pct:23, home:'Boston', away:'San Antonio',
      predicted_at:revisionGame.prediction.predicted_at, scheduled_at:future}]},false,
    {events:[{id:cup.id,date:future,status:{type:{state:'post'}},competitions:[{neutralSite:true,
      venue:{fullName:'Hinkle Fieldhouse'},competitors:[
        {homeAway:'away',team:{id:'1',abbreviation:'SA'},score:108},
        {homeAway:'home',team:{id:'2',abbreviation:'BOS'},score:112}
      ]}]}]});
  const cupCard = cupView.node('games').innerHTML;
  assert.match(cupCard,/Final de la NBA Cup · Sede neutral/);
  assert.match(cupCard,/Hinkle Fieldhouse · Indianapolis/);
  assert.match(cupCard,/no cuenta para la temporada regular/);
  assert.match(cupCard,/108.*MARCADOR.*112/);
  assert.doesNotMatch(cupCard,/probability-track|ACTUALIZADO PREPARTIDO|Ventaja por localía/);
  assert.doesNotMatch(cupView.node('history-list').innerHTML,/77\.0%/);
  assert.doesNotMatch(cupView.node('scouting-games').innerHTML,/63\.4%/);
  const scoutView = await mount({as_of:new Date().toISOString(),date:today,games:[scoutGame]});
  assert.match(scoutView.node('scouting-games').innerHTML,/New York Knicks · 63\.4%/);
  assert.match(scoutView.node('scouting-games').innerHTML,/diagnóstico|Diagnóstico/);
  assert.match(scoutView.node('scouting-games').innerHTML,/6 victorias en 10 juegos/);
  assert.doesNotMatch(view.node('games').innerHTML,/\bBrier\b|\bElo\b|Noticias|Lesiones|últimos partidos/i);
  assert.equal(view.node('game-count').textContent,'1 partido');
  assert.match(view.node('model-validation').innerHTML,/Pronósticos Híbrido V2\/V3 evaluados/);
  assert.match(view.node('quality-caveat').textContent,/Híbrido V2\/V3 está activo/);
  assert.match(view.node('history-list').innerHTML,/Todavía no tenemos pronósticos/);
  view=await mount({as_of:new Date().toISOString(),date:today,games:[game],
    validation:{active_model:'hybrid-v2-v3-experimental',
      by_model:{'hybrid-v2-v3-experimental':{n:8,favorite_accuracy_pct:62.5,brier:0.22,log_loss:0.68}},
      prospective_model_comparison:{completed_paired_games:12,pending_forecasts:3,
        models:{v2:{n:12,favorite_accuracy_pct:58.3,brier:.22,log_loss:.64},
          v3:{n:12,favorite_accuracy_pct:66.7,brier:.21,log_loss:.61},
          hybrid:{n:12,favorite_accuracy_pct:66.7,brier:.2084,log_loss:.6048}},
        diagnostics:{hybrid_vs_v2:{hybrid_only:2,v2_only:1},
          high_confidence:{all:{n:3,wins:2,expected_wins:2.3},home:{n:2,wins:2,expected_wins:1.5},away:{n:1,wins:0,expected_wins:.8}},
          top_misses:[{home:'Boston',away:'<Nueva York>',home_score:111,away_score:98,favorite:'away',winner:'home',confidence_pct:80,scheduled_at:'2026-12-05T00:00Z'}]}}}});
  assert.match(view.node('model-validation').innerHTML,/62\.5%/);
  assert.match(view.node('model-validation').innerHTML,/accuracy-bar/);
  assert.match(view.node('model-validation').innerHTML,/0\.2200/);
  assert.match(view.node('quality-caveat').textContent,/Muestra de Híbrido V2\/V3/);
  assert.match(view.node('prospective-comparison').innerHTML,/Híbrido 50\/50/);
  assert.match(view.node('prospective-comparison').innerHTML,/0\.2084/);
  assert.match(view.node('prospective-comparison').innerHTML,/12 partidos evaluados y 3 pendientes/);
  const diagnostic = view.node('paired-diagnostics').innerHTML;
  assert.match(diagnostic,/solo acertó el híbrido en 2/);
  assert.match(diagnostic,/Visitantes.*0 \/ 1/);
  assert.match(diagnostic,/2\.3 triunfos esperados/);
  assert.match(diagnostic,/&lt;Nueva York&gt; vs\. Boston · 98–111/);
  assert.doesNotMatch(diagnostic,/<Nueva York>/);
  assert.match(view.node('calibration-chart').innerHTML,/resultados suficientes/);
  view=await mount({as_of:new Date().toISOString(),date:today,games:[game],
    validation:{active_model:'hybrid-v2-v3-experimental',
      by_model:{'hybrid-v2-v3-experimental':{n:8,favorite_accuracy_pct:62.5,brier:0.22,log_loss:0.68}},
      elo_comparison:{n:4,model_brier:.22,elo_brier:.25}},
    history_recent:[
      {id:'done',date:today,home:'New York Knicks',away:'Boston Celtics',
        home_pct:63.4,away_pct:36.6,model:'elo-forma10-v2',
        predicted_at:new Date(Date.now()-3*3600_000).toISOString(),
        scheduled_at:new Date(Date.now()+3*3600_000).toISOString(),
        result:{winner:'home',home_score:112,away_score:108}},
      {id:'late',date:today,home:'New York Knicks',away:'Boston Celtics',
        home_pct:60,away_pct:40,model:'v2',
        predicted_at:new Date(Date.now()+4*3600_000).toISOString(),
        scheduled_at:new Date(Date.now()+3*3600_000).toISOString(),result:null}
    ]});
  assert.match(view.node('elo-validation').innerHTML,/0\.2200/);
  assert.match(view.node('history-list').innerHTML,/ACIERTO/);
  assert.match(view.node('history-count').textContent,/1 de 1/);
  assert.match(view.node('data-health').textContent,/ESPN/);
  assert.doesNotMatch(view.node('history-list').innerHTML,/late/);
  assert.match(view.node('games').innerHTML,/Ver jugadores y titulares/);
  assert.match(view.node('games').innerHTML,/Forma de los equipos/);
  assert.match(view.node('games').innerHTML,/Tipo de pronóstico: ganador del partido/);
  assert.doesNotMatch(view.node('games').innerHTML,/theScore/i);
  assert.match(view.node('games').innerHTML,/<details class="game-card"/);
  const streakView=await mount({as_of:new Date().toISOString(),games:[game],teams:{
    '1':{form:{played:3,wins:2,points_for:108,points_against:104,recent:[
      {date:'2026-11-10',opponent:'MIA',points:110,opponent_points:102,win:true},
      {date:'2026-11-08',opponent:'CHI',points:98,opponent_points:105,win:false},
      {date:'2026-11-06',opponent:'ATL',points:104,opponent_points:104}
    ]}},
    '2':{form:{played:0,wins:0,points_for:null,points_against:null,recent:[]}}
  }});
  assert.match(streakView.node('games').innerHTML,/streak-item streak-win/);
  assert.match(streakView.node('games').innerHTML,/streak-item streak-loss/);
  assert.match(streakView.node('games').innerHTML,/streak-item streak-tie/);
  assert.match(streakView.node('games').innerHTML,/aria-label="Sin datos recientes"/);
  view=await mount({as_of:new Date(Date.now()-48*3600_000).toISOString(),games:[game]});
  assert.doesNotMatch(view.node('games').innerHTML,/63\.4/);
  assert.match(view.node('games').innerHTML,/datos desactualizados/i);
  view=await mount({as_of:new Date().toISOString(),games:[{...game,status:'post'}]});
  assert.match(view.node('games').innerHTML,/63\.4/);
  assert.match(view.node('games').innerHTML,/ANTES del partido/);
  view=await mount({as_of:new Date().toISOString(),games:[{...game,prediction:{away_pct:60,home_pct:60}}]});
  assert.doesNotMatch(view.node('games').innerHTML,/>60\.0/);
  view=await mount({as_of:new Date().toISOString(),games:[{...game,prediction:{away_pct:50,home_pct:50,reason:'Encuentro equilibrado; sin favorito claro.'}}]});
  assert.doesNotMatch(view.node('games').innerHTML,/MÁS PROBABLE/);
  assert.match(view.node('games').innerHTML,/sin favorito claro/);

  // Scoreboard en vivo: se agregan juegos no incluidos en el snapshot,
  // se actualizan los tanteos y se conservan pronósticos prepartido.
  const event = (id, state, awayScore, homeScore) => ({
    id, date:future, status:{type:{state,shortDetail: 'Q2 06:30'}},
    competitions:[{competitors:[
      {homeAway:'home',team:{id:'2',abbreviation:'NYK',displayName:'New York Knicks'},score:homeScore},
      {homeAway:'away',team:{id:'1',abbreviation:'BOS',displayName:'Boston Celtics'},score:awayScore}
    ]}]
  });
  view=await mount({as_of:new Date().toISOString(),games:[game]},false,{
    events:[event('test-123','in','52','61'),event('test-456','pre','','')]
  });
  assert.match(view.node('games').innerHTML,/EN VIVO/);
  assert.match(view.node('games').innerHTML,/live-score">52/);
  assert.match(view.node('games').innerHTML,/live-score">61/);
  assert.match(view.node('games').innerHTML,/63\.4/);
  assert.equal(view.node('game-count').textContent,'2 partidos');
  view=await mount({
    as_of:new Date().toISOString(),games:[game],
    teams:{
      '1':{players:[{id:'10',name:'Jugador de Boston',games:5,pts:21.4,reb:5.2,ast:4.6,
        possible_starter:true,starter_games:4,sample_games:5}]},
      '2':{players:[{id:'11',name:'Jugador de NY',games:4,pts:18.7,reb:7.1,ast:3.2}]}
    }
  });
  assert.match(view.node('games').innerHTML,/Jugador de Boston/);
  assert.match(view.node('games').innerHTML,/21\.4/);
  assert.match(view.node('games').innerHTML,/18\.7/);
  assert.match(view.node('games').innerHTML,/POSIBLE · 4\/5/);
  assert.match(view.node('games').innerHTML,/class="possible-starters-grid"/);
  assert.match(view.node('games').innerHTML,/4\/5 aperturas recientes/);
  assert.match(view.node('games').innerHTML,/no están confirmados/);
  assert.match(view.node('games').innerHTML,/Posibles titulares/);
  assert.match(view.node('games').innerHTML,/Team Leaders/);
  assert.match(view.node('games').innerHTML,/Prom\. REB/);
  view=await mount(null,true);
  assert.match(view.node('alert').textContent,/No fue posible conectar/);
  console.log('OK: probabilidades prepartido, marcador vivo, agenda y errores de red.');
})().catch(e=>{console.error(e);process.exitCode=1;});
