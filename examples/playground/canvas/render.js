import {ArrowUpDown,Check,ChevronRight,Star,Plus,Search,PanelLeft,PanelRight,MousePointer2,Hand,Frame,CodeXml,Play,Download,Undo2,Redo2,Minus,Maximize,Layers,Settings2,Command,ChevronDown,FileText,Table2,LayoutGrid,Smartphone,Square,Ellipsis,SlidersHorizontal,X,PanelTop,Menu,Box,ExternalLink} from "lucide";
import headphones from "./photos/1505740420928-5e560c06d30e.jpg";
import instant from "./photos/1526170375885-4d8ecf77b99f.jpg";
import shoes from "./photos/1542291026-7eec264c27ff.jpg";
import watch from "./photos/1523275335684-37898b6baf30.jpg";
import camera from "./photos/1516035069371-29a1b244cc32.jpg";
import sneakers from "./photos/1491553895911-0055eca6402d.jpg";
const photos=[headphones,instant,shoes,watch,camera,sneakers];
const icons={ArrowUpDown,Check,ChevronRight,Star,Plus,Search,PanelLeft,PanelRight,MousePointer2,Hand,Frame,CodeXml,Play,Download,Undo2,Redo2,Minus,Maximize,Layers,Settings2,Command,ChevronDown,FileText,Table2,LayoutGrid,Smartphone,Square,Ellipsis,SlidersHorizontal,X,PanelTop,Menu,Box,ExternalLink};
export const esc = value => String(value).replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;").replaceAll('"',"&quot;");
export function icon(name,size=16) {
 return `<svg aria-hidden="true" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">${icons[name].map(([tag,attrs])=>`<${tag} ${Object.entries(attrs).map(([k,v])=>k+'="'+v+'"').join(" ")}/>`).join("")}</svg>`;
}
export const tool=(id,label,symbol,extra="")=>`<button data-do="${id}" title="${label}" aria-label="${label}" ${extra}>${icon(symbol,17)}</button>`;
const price = row=>row.amount===""?"":"$"+Number(row.amount).toLocaleString("en-US",{maximumFractionDigits:2});
const detail=row=>esc(price(row)||row.detail);
const photo=row=>photos[row.photo]?`<img class="image image-aspect-ratio-4-3 image-size-fill image-variant-rounded" alt="" src="${photos[row.photo]}">`:`<span class="initial">${esc(row.name.charAt(0))}</span>`;
const flag=row=>`<button class="flag" aria-pressed="${row.saved}" aria-label="Save ${esc(row.name)}" data-do="save:${row.id}">${icon("Star",16)}</button>`;

function list(rows){
 return `<div class="group">${rows.map(row=>`<button data-do="edit:${row.id}"><span>${esc(row.name)}</span><span>${detail(row)}</span>${icon("ChevronRight",16)}</button>`).join("")}</div>`;
}
function cards(rows){
 return `<div class="grid">${rows.map(row=>`<article class="card card-direction-vertical card-variant-stroke card-align-start">
 <div class="card-asset">${photo(row)}</div>
 <div class="caption"><span class="text-body-strong">${esc(row.name)}</span><span class="text-body-small">${detail(row)}</span></div>
 <button aria-label="Open ${esc(row.name)}" class="card-interaction" data-do="edit:${row.id}"></button>
 ${flag(row)}</article>`).join("")}</div>`;
}
function table(rows){
 return `<table><thead><tr><th>Name</th><th>Detail</th><th>USD</th><th aria-label="Saved"></th></tr></thead><tbody>${rows.map(row=>`<tr>
 <td><button data-do="edit:${row.id}">${photo(row)}<span>${esc(row.name)}</span></button></td>
 <td>${esc(row.detail)||"—"}</td><td>${price(row)||"—"}</td><td>${flag(row)}</td></tr>`).join("")}</tbody></table>`;
}
export function collection(system,rows){
 if(!rows.length)return '<p class="empty">No matching records</p>';
 return ({focus:list,guided:cards,expert:table})[system.id](rows);
}
export function surface(system,product,view,rows){
 const apple=system.id==="focus",figma=system.id==="guided";
 const has=kind=>product.supported.some(c=>c.kind===kind);
 const add=product.supported.find(c=>c.kind==="create");
 const search=has("search")?`<label class="search">${icon("Search")}<input data-search aria-label="Search ${system.name}" placeholder="Search" value="${esc(view.query)}"></label>`:"";
 return `<div class="surface ${system.id}">
 <div class="head"><h2>${esc(product.manifest.name)}</h2>
 ${add?`<button data-do="new" class="add ${figma?"button button-size-small button-variant-primary":""}" aria-label="${esc(add.label)}">${icon("Plus",apple?24:16)}${apple?"":esc(add.label)}</button>`:""}</div>
 <div class="tools">${search}
 ${has("filter")?tool("filter","Saved only","Star",`aria-pressed="${view.mode==="saved"}"`):""}
 ${has("sort")?tool("sort","Sort records","ArrowUpDown",`aria-pressed="${view.order!=="original"}"`):""}</div>
 <div class="results">${collection(system,rows)}</div></div>`;
}
