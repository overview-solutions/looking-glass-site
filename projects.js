// This is an editorial selection of public work. Never derive it from a
// repository scan, partner grants, desktop history or local screenshots.
export const views=[
  ['Sundarbans delta','sundarbans.webp','A Landsat view of the waterways of the Sundarbans'],
  ['Little Bahama Bank','bahama-bank.webp','Islands and shallow banks photographed from the space station'],
  ['Earth at night','earth.webp','A nighttime view of the planet with a network of city lights']
];
// Only public destinations belong here. A site or simulator may have a
// different repository from the software used for private project work.
const pages='https://overview-solutions.github.io/';
const glass={name:'Looking Glass website',repo:'overview-solutions/looking-glass-site',url:'https://overview.solutions/looking-glass/',action:'Open map'};
export const floodplains={name:'Productive Floodplains',repo:'overview-solutions/floodplains',url:pages+'floodplains/',action:'Open atlas'};
const buoy={name:'Peek-a-Buoy',repo:'overview-solutions/wholome-monitor',url:pages+'wholome-monitor/Wholome-Reef-Ark.html',action:'Open demo'};
export const overviewRepos=[
  glass,buoy,
  {name:'Flightline simulator',repo:'overview-solutions/drone-sim',url:pages+'drone-sim/'},
  {name:'Conductor and Splice Atlas',repo:'overview-solutions/conductor-analysis',url:pages+'conductor-analysis/'},
  {name:'Smart Village Simulator',repo:'overview-solutions/smart-village-simulator',url:pages+'smart-village-simulator/',action:'Open simulator'},
  {name:'ISV.wiki',repo:'overview-solutions/isv-ai-wiki',url:'https://isv.wiki/',action:'Open wiki'},
  {name:'Remote Monitoring Map',repo:'overview-solutions/RemoteMonitorMap',url:pages+'RemoteMonitorMap/',action:'Open map'},
  {name:'REIc Cameroon projects',repo:'overview-solutions/reic-projects',url:pages+'reic-projects/',action:'Open map'}
];
export const battelleRepo={
  name:'DRC response map',repo:'OSU-Battelle-Center/DRC-Ebola-Conflict',
  url:'https://medium.com/the-battelle-center-for-science-engineering-and/an-open-source-geospatial-application-to-support-the-ebola-response-d53b81fad9a4',
  action:'Read the project story'
};
export const scodeRepos=[
  {name:'Fleet-4D',repo:'SCODEMeetup/Fleet-4D'},
  {name:'Data Layer Map',repo:'SCODEMeetup/data-layer-map'}
];
const demo=(title,id,duration,image)=>({
  title,duration,image,alt:'',url:'https://www.youtube.com/watch?v='+id
});
const gridDemo=demo('Virtual Power Grid','7qcSwsAVeaw','0:42','virtual-power-grid.webp');
const archive=(capture,slug)=>'https://web.archive.org/web/'+capture+'/https://www.smartcolumbusos.com/data-stories/'+slug;
const urbanOS='https://github.com/UrbanOS-Examples/';
export const projects=[
  {
    id:'aep', title:'Drone-in-a-Box at AEP', category:'Aerial mapping',
    image:'drone.avif', alt:'A drone lifting off near electrical infrastructure',
    line:'Connecting docked drones, flight planning and inspection imagery for American Electric Power.',
    detail:'As a contractor supporting American Electric Power (AEP), Adam Sauer works on Drone-in-a-Box system integration for transmission inspections. The work connects flight planning and a docked drone to the maps and photographs that engineers review after each flight.',
    note:'In a separate fixed-wing trial, the team tested a CensysTech Sentaero 5. A Skydio X10E captured the first flights.',
    tools:['Drone docks','Transmission lines','3D mapping'],
    links:[['Watch the Sentaero 5 first flights','https://www.youtube.com/watch?v=wXPrHScr-RM']]
  },{
    id:'smart-columbus', title:'Smart Columbus', category:'Civic data · SCOS & SCODE',
    image:gridDemo.image, alt:'A 3D model of a city power grid with color-coded buildings beside a river',
    line:'From a live bus map to a food pantry locator, Columbus teams built tools from the city’s open data.',
    intro:'In 2018, Adam Sauer worked with the Pillar Technology team on the Smart Columbus Operating System (SCOS), the city’s open data platform. He updated the live transit map and the portal’s link to JupyterHub, where people could explore the data in notebooks.',
    sources:[
      ['City project report','https://static1.squarespace.com/static/6543abac601e3621dd3fe76d/t/68b831a0a40821340f0e5ef2/1756901792549/SCC-J-Program-Final%2BReport-Final-V2_0.pdf#page=194'],
      ['Portal change',urbanOS+'scos-joomla/commit/2b643ea77d873d6ed9923c643e9f457eadf01bf9'],
      ['Original case studies',archive('20220124000331','case-studies')]
    ],
    stories:[
      {
        title:'Catching the bus on High Street',image:'scos-cota.webp',
        alt:'The COTA map shows individual buses and their direction of travel across Columbus.',
        text:'A rider heading to Clintonville could see the northbound No. 2 approaching downtown. The map plotted live COTA bus positions and direction. Adam switched its base map to Mapbox.',
        links:[['Bus story',archive('20211208201537','streaming-data-feed-shows-riders-where-their-bus-is-in-real-time')],
          ['Adam’s map change',urbanOS+'cota-streaming-ui/commit/db5a6465fdb899bd5e58c1c1a39251ac9198fb47']],
        credit:'COTA bus map · Smart Columbus OS',creditUrl:urbanOS+'scos-joomla/blob/master/images/streaming_data_story/cota_map.png'
      },{
        title:'Finding a food pantry',image:'scos-pantry.webp',
        alt:'SCODE’s prototype map of Mid-Ohio Foodbank agencies in and around Columbus.',
        text:'At two dinners at Reeb Avenue Center, families helped SCODE volunteers design a locator for nearby services. Adam’s Mapbox prototype put Mid-Ohio Foodbank agencies on the map.',
        links:[['Pantry story',archive('20220123235344','volunteer-coders-help-families-in-need-find-food-pantries')],
          ['SCODE build notes','https://scodemeetup.github.io/locator-jekyll/#mapbox']],
        credit:'Community Service Locator map · SCODE',creditUrl:'https://scodemeetup.github.io/locator-jekyll/img/Locations.png'
      },{
        title:'Will the truck fit?',image:'scos-bridges.webp',
        alt:'Franklin County bridges colored by vertical clearance on a Tableau map.',
        text:'Smart Columbus challenged developers to use bridge heights to route tall trucks around low crossings. Another story explored how weather and traffic counts could help explain crash patterns.',
        links:[['Bridge challenge',archive('20211208193807','how-might-bridge-data-help-drivers-avoid-can-opener-accidents')],
          ['Crash data',archive('20211208194555','crash-data-puts-city-in-the-know-for-improved-traffic-safety')]],
        credit:'Bridge clearances · Tableau Public, Mapbox and OpenStreetMap',creditUrl:'https://public.tableau.com/views/BridgeswithVertClearance/Dashboard1'
      },{
        title:'The software as a forest',image:'scos-forest.webp',
        alt:'A grove of 3D trees with branching, color-coded file paths in Bonsai Data.',
        text:'In a separate project, Adam used Bonsai Data to draw each SCOS code repository as a tree. Folders branch from the trunk, and the colors of the branches show file types.',
        links:[['Bonsai Data','https://github.com/EarthAdam/bonsai-data#eventually']],
        credit:'Smart Columbus forest · Adam Sauer',creditUrl:'https://github.com/EarthAdam/bonsai-data/blob/master/images/SCOS3.png'
      }
    ],
    detail:'Adam led the mapping group at the August 2018 Smart Columbus Open Data Enthusiasts (SCODE) meetup. His Fleet-4D prototype plotted scheduled bus trips in three dimensions. A second map compared transit routes with the locations of food pantries and stores.',
    note:'In a related experiment, ViDaL (Virtual Data Lab) imagined a shared room where people could walk around a city map. Adam’s Mapping Relays proposal explored how volunteers could carry mapping projects from one meetup to the next.',
    tools:['Open data','Unity','Virtual reality'],
    videos:[
      demo('ViDaL · Virtual Data Lab','Ij7q8chwWRA','2:15','vidal.webp'),
      demo('VR Data Project Overview','XyBAfLCQG2E','4:20','vr-data.webp'),
      gridDemo,
      demo('Overview · Compilation 1','lQkhtxUhv_M','4:32','overview-compilation.webp')
    ],
    credit:'Virtual Power Grid · Thinking in 3D', creditUrl:gridDemo.url,
    links:[
      ...scodeRepos.map(r=>[r.name,'https://github.com/'+r.repo]),
      ['SCODE meetup agenda','https://github.com/SCODEMeetup/meeting_notes/blob/master/2018-08-07/Smart%20Columbus%20Open%20Data%20Enthusiasts%20-%20August%202018.pdf'],
      ['Mapping Relays','https://medium.com/@UpAndAdam/humanitarian-mapping-with-scrum-relays-c06a0c0474d3']
    ]
  },{
    id:'battelle', title:'OSU Battelle Center', category:'Humanitarian mapping', repository:battelleRepo,
    image:'battelle-map.webp', alt:'The Battelle Center’s interactive map of eastern Democratic Republic of the Congo with a panel of map layers',
    line:'An open-source map for the 2019 Ebola response in the Democratic Republic of the Congo.',
    detail:'Ohio State University’s Battelle Center built a map to help humanitarian responders compare information from several agencies in one place.',
    note:'Adam Sauer contributed to the map interface, developing layer controls, menus and map styles. The screenshot shows the 2019 prototype.',
    tools:['Mapbox GL JS','Open source','2019'],
    credit:'Map prototype · OSU Battelle Center',
    creditUrl:'https://github.com/'+battelleRepo.repo+'/blob/master/Images/most_recent_master.png'
  }
];

// Public IEEE Smart Village resources. Keep titles, links and image provenance
// together so the same projects can appear in display mode without local data.
const fromOverview = slug => overviewRepos.find(p=>p.repo==='overview-solutions/'+slug);
export const villageProjects = [
  {
    id:'village-simulator', title:'Smart Village Simulator', category:'Microgrids',
    image:'voundou.webp', alt:'Aerial schematic of a village grid in Voundou, Cameroon',
    line:'Follow a simulated day of solar generation, household demand and prepaid electricity.',
    detail:'Explore a 3D village grid inspired by Voundou, Cameroon. Follow power from a solar plant through the distribution network to individual homes, then see how prepaid balances change as households use electricity.',
    repository:fromOverview('smart-village-simulator'),tools:['3D simulation','Solar power','Prepaid meters'],
    note:'The layout and energy use are hypothetical. The site image shows the reference schematic.',
    credit:'Smart Village Simulator · Voundou', source:'main/villages/voundou-grid/source-schematic.jpg'
  },{
    id:'isv-wiki', title:'ISV.wiki', category:'Engineering guides',
    image:'meshems.webp', alt:'Detail of the MeshEMS energy management development board',
    line:'Compare metering options and explore how a village grid can work with limited connectivity.',
    detail:'The IEEE Smart Village technical working group documents the choices behind village energy systems. Explore OpenAMI metering, the MeshEMS board and design questions for operators who need to collect payments and monitor equipment offline.',
    repository:fromOverview('isv-ai-wiki'),tools:['OpenAMI','MeshEMS','Metering'],
    note:'The public wiki includes technical references and a roadmap for contributors.',
    credit:'ISV.wiki · MeshEMS',source:'main/assets/meshems-ems-dev-kit-v001-2025.png'
  },{
    id:'isv-map', title:'Remote Monitoring Map', category:'Global projects',
    image:'village-map.webp', alt:'World map of Smart Village sites and the electricity network',
    line:'Locate village energy projects around the world and see the infrastructure nearby.',
    detail:'Select a point on the IEEE Smart Village map to learn about a project. Compare locations across regions and use the surrounding power lines to put remote sites in context.',
    repository:fromOverview('RemoteMonitorMap'),tools:['Site map','Power lines','Energy access'],
    note:'This map is a project directory. Site markers do not indicate current operating status.',
    credit:'IEEE Smart Village Map · Mapbox / OSM', source:'master/Img/smart_village_map.png'
  },{
    id:'reic-map', title:'REIc Cameroon', category:'Regional projects',
    image:'cameroon.webp', alt:'Map of Cameroon highlighting electricity infrastructure',
    line:'Explore rural electrification projects across Cameroon, from the national grid to village sites.',
    detail:'Renewable Energy Innovators Cameroon (REIc) works on rural electrification using renewable energy. This map places individual projects in the context of Cameroon’s electricity network.',
    repository:fromOverview('reic-projects'),tools:['Cameroon','Renewables','Village mapping'],
    note:'Use the regional map alongside the Voundou simulator to compare geographic context with a hypothetical village network.',
    credit:'REIc Cameroon · Project map',source:'master/Img/map.png'
  }
];
