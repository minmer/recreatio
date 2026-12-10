import{t as p,appLang as C}from"./i18n-iugVyZbH.js";import{bA as l,bC as T,je as A,g_ as b,la as F,l7 as M,eT as $,hu as K,hg as B,fB as P,hf as L,iy as S,ew as R,he as Y,ld as _,ix as D,iu as I,eS as G,is as X,bz as H,ex as k}from"./mount-CCdEDa6V.js";import{t as J}from"./TextArticle-JceMzz51.js";function c(s){return s.replace(/\\/g,"\0").replace(/([{}$&#%_])/g,"\\$1").replace(/\^/g,"\\textasciicircum{}").replace(/~/g,"\\textasciitilde{}").replace(/\u0000/g,"\\textbackslash{}").replace(/…/g,"\\dots{}").replace(/\u00a0/g,"~").replace(/ – /g," -- ").replace(/ — /g," --- ").replace(/(\d)–(\d)/g,"$1--$2")}const x=s=>s.replace(/\\/g,"/").replace(/([#%])/g,"\\$1"),z=s=>s.map(e=>{const a=c(e.text),t=e.italic===!0?`\\emph{${a}}`:a;return e.href!==void 0&&/^https?:/i.test(e.href)?`\\href{${x(e.href)}}{${t}}`:t}).join("");function m(s,e,a=!1){return s.map(t=>{switch(t.t){case"text":return c(t.v);case"br":return a?" ":`\\\\
`;case"math":return t.display&&!a?`\\[${t.tex}\\]`:`$${t.tex}$`;case"b":return`\\textbf{${m(t.c,e,a)}}`;case"i":return`\\emph{${m(t.c,e,a)}}`;case"color":return m(t.c,e,a);case"link":return`\\href{${x(t.href)}}{${m(t.c,e,a)}}`;case"cite":{const r=t.items.filter(o=>!L($(e.look,o.key))).map(o=>{const i=$(e.look,o.key);return`\\emph{${c(S(i,e.look))}}${o.locator===""?"":`, ${c(o.locator)}`}`}),n=t.items.filter(o=>L($(e.look,o.key))).map(o=>{const i=$(e.look,o.key),u=B(i,e.look);return u!==void 0&&e.works.push(u),e.style==="authorYear"?c(Q(i,u,o.locator,e.look)):z(R(i,o.locator,e.look,e.state))});return e.style==="authorYear"?`${r.length===0?"":p("scriptorium.sermon.seeAlso",{list:r.join("; ")})}${n.length===0?"":` (${n.join("; ")})`}`:`${r.length===0?"":p("scriptorium.sermon.seeAlso",{list:r.join("; ")})}${n.length===0?"":`\\footnote{${n.join("; ")}.}`}`}case"ref":return m(t.c,e,a);case"note":return e.state.last=null,`\\footnote{${m(t.c,e,!0)}}`;default:return""}}).join("")}function Q(s,e,a,t){const r=e??s;if(r===void 0)return a;const n=t.get(T(r.data,"authors")[0]??""),o=n===void 0?l(r.data,"title").trim()||S(r,t):l(n.data,"surname").trim()||l(n.data,"name").trim()||_(n),i=a!==""?a:s!==void 0&&s.kind==="quote"?l(s.data,"locator"):"";return[[o,l(r.data,"year").trim()].filter(u=>u!=="").join(" "),i].filter(u=>u!=="").join(", ")}const U=["\\section*","\\subsection*","\\subsubsection*"];function g(s,e,a){var r;const t=[];for(const n of s)switch(n.t){case"p":t.push(m(n.c,e));break;case"h":{const o=Math.min(2,(n.level===2?0:1)+a);t.push(`${U[o]}{${m(n.c,e,!0)}}`);break}case"quote":t.push(`\\begin{quotation}
${g(n.c,e,a)}
\\end{quotation}`);break;case"details":t.push(`\\paragraph{${m(n.summary,e,!0)}}
${g(n.c,e,a)}`);break;case"list":{const o=n.ordered?"enumerate":"itemize",i=n.ordered&&n.start!==void 0?`
  \\setcounter{enumi}{${n.start-1}}`:"";t.push(`\\begin{${o}}${i}
${n.items.map(u=>`  \\item ${m(u,e)}`).join(`
`)}
\\end{${o}}`);break}case"hr":t.push("\\begin{center}*\\quad*\\quad*\\end{center}");break;case"embed":{const o=$(e.look,n.key),i=o===void 0?null:K(o,e.look);if(o!==void 0&&i!==null){if(((r=e.path)==null?void 0:r.has(o.id))===!0)break;t.push(V(o,i,{...e,path:new Set([...e.path??[],o.id])},a));break}if(o===void 0||o.kind!=="quote"){t.push(`% ${p("scriptorium.latex.missingRef")}`);break}const u=B(o,e.look);u!==void 0&&e.works.push(u);const f=l(o.data,"text").split(/\n\s*\n/).map(h=>c(h).replace(/\n/g,`\\\\
`)).join(`

`),d=l(o.data,"translation"),v=[P(o,e.look),n.locator].filter(h=>h.trim()!=="").join(", ");t.push(["\\begin{quotation}",f,d===""?"":`
\\emph{${c(d)}}`,`
\\hfill--- ${c(v)}`,"\\end{quotation}"].filter(h=>h!=="").join(`
`));break}}return t.join(`

`)}function q(s,e){return s.map(a=>"ref"in a?c(D(a.ref,a.locator??"",e.look)):m(I(a.text),e)).join("")}function V(s,e,a,t){const r=[];for(const n of Y(s.data,e)){if(n.type==="paragraph"){r.push(g(b(n.text),a,t));continue}if(n.type==="table"){const i=Math.max(1,n.columns.length,...n.rows.map(d=>d.length)),u=`p{${(.9/i).toFixed(3)}\\linewidth}`,f=n.columns.some(d=>d!=="")?[`${n.columns.map(d=>`\\textbf{${c(d)}}`).join(" & ")} \\\\`,"\\hline"]:[];r.push([`\\begin{tabular}{|${Array.from({length:i},()=>u).join("|")}|}`,"\\hline",...f,...n.rows.map(d=>`${Array.from({length:i},(v,h)=>q(d[h]??[],a)).join(" & ")} \\\\ \\hline`),"\\end{tabular}"].join(`
`));continue}const o=n.type==="ordered"?"enumerate":"itemize";r.push(`\\begin{${o}}
${n.items.map(i=>`  \\item ${q(i,a)}`).join(`
`)}
\\end{${o}}`)}return`\\begin{quote}
${r.join(`

`)}
\\end{quote}`}const W={en:"english",de:"ngerman",pl:"polish"},y=s=>[`\\documentclass[11pt,a4paper${s==="book"?",openany":""}]{${s}}`,"\\usepackage{iftex}","\\ifPDFTeX","  \\usepackage[utf8]{inputenc}","  \\usepackage[T1]{fontenc}","  \\usepackage{lmodern}","\\else","  \\usepackage{fontspec}","\\fi",`\\usepackage[${W[C()]}]{babel}`,"\\usepackage{amsmath,amssymb}","\\usepackage{microtype}","\\usepackage[hidelinks]{hyperref}","\\usepackage{enumitem}","\\setlist{itemsep=0.2em}","\\frenchspacing"].join(`
`);function j(s,e){const a=[F(s,e),l(s,"date"),l(s,"occasion"),l(s,"place")].filter(n=>n.trim()!==""),t=l(s,"readings"),r=J(s,e).map(n=>`\\par\\noindent ${c(n.label)}: ${c(n.value)}`);return[a.length>0?`\\noindent\\textsc{${c(a.join(" · "))}}`:"",t!==""?`\\par\\noindent ${c(p("scriptorium.article.readings"))} ${c(t)}`:"",...r].filter(Boolean).join(`
`)}function E(s,e){const a=[];let t=-1;const r=n=>"  ".repeat(n+1);for(const n of s){for(;t<n.depth;)t+=1,a.push(`${r(t-1)}\\begin{enumerate}${t===0?"":"[label*=.\\arabic*]"}`);for(;t>n.depth;)a.push(`${r(t-1)}\\end{enumerate}`),t-=1;const o=b(n.text),i=o.length===1&&o[0].t==="p"?m(o[0].c,e):g(o,e,1);a.push(`${r(t)}\\item ${i}`)}for(;t>=0;)a.push(`${r(t-1)}\\end{enumerate}`),t-=1;return a.join(`
`)}function O(s,e,a){const t=s.data,r=A(t),o=(r.length===0?"":`\\section*{${c(p("scriptorium.sermon.plan"))}}
${E(r,e)}

`)+g(b(l(t,"body")),e,a),i=l(t,"further").trim()===""?"":`

\\section*{${c(p("scriptorium.article.further"))}}
${g(b(l(t,"further")),e,a)}`;return`${o}${i}`}function w(s,e){const a=M(s.works,s.look);return a.length===0?"":[e,"\\begin{itemize}[label={},leftmargin=1.5em,itemindent=-1.5em]",...a.map(({segs:t})=>`  \\item ${z(t)}.`),"\\end{itemize}"].join(`
`)}function te(s,e,a={}){const t=s.data,r={look:e,state:k(),works:[]},n=e.get(T(t,"project")[0]??""),o=O(s,r,0);return[y("article"),"",`\\title{${c(l(t,"title")||p("common.untitled"))}${l(t,"subtitle")===""?"":`\\\\\\large ${c(l(t,"subtitle"))}`}}`,`\\author{${c(a.author??"")}}`,`\\date{${c(l(t,"date"))}}`,"","\\begin{document}","\\maketitle",n!==void 0?`\\begin{center}\\emph{${c(l(n.data,"title"))}}\\end{center}`:"",j(t,e),"",o,"",w(r,`\\section*{${c(p("scriptorium.article.sources"))}}`),"\\end{document}",""].filter((i,u,f)=>!(i===""&&f[u-1]==="")).join(`
`)}function ne(s,e,a={}){const t=s.data,r={look:e,state:k(),works:[]},n=[];for(const o of H(t)){if("heading"in o){n.push(`\\part*{${c(o.heading)}}
\\addcontentsline{toc}{part}{${c(o.heading)}}`);continue}const i=e.get(o.text)??e.byKey(o.text.replace(/^@/,""));if(i===void 0||i.kind!=="text"||a.only!==void 0&&!a.only(i))continue;const u=l(i.data,"title")||p("common.untitled");n.push([`\\chapter*{${c(u)}}`,`\\addcontentsline{toc}{chapter}{${c(u)}}`,l(i.data,"subtitle")===""?"":`\\noindent\\emph{${c(l(i.data,"subtitle"))}}\\par\\medskip`,j(i.data,e),"",O(i,r,0)].filter(f=>f!=="").join(`
`))}return[y("book"),"",`\\title{${c(l(t,"title")||p("scriptorium.archive.project"))}${l(t,"subtitle")===""?"":`\\\\\\large ${c(l(t,"subtitle"))}`}}`,`\\author{${c(a.author??"")}}`,"\\date{}","","\\begin{document}","\\maketitle",l(t,"description")===""?"":`\\begin{abstract}
${c(l(t,"description"))}
\\end{abstract}`,"\\tableofcontents","",n.join(`

`),"",w(r,`\\chapter*{${c(p("scriptorium.article.sources"))}}
\\addcontentsline{toc}{chapter}{${c(p("scriptorium.article.sources"))}}`),"\\end{document}",""].filter((o,i,u)=>!(o===""&&u[i-1]==="")).join(`
`)}function ae(s,e){const a=s.data,t={look:e,state:k(),works:[]},r=A(a);return[y("article").replace("[11pt,a4paper","[14pt,a4paper").replace("{article}","{extarticle}"),"\\usepackage[margin=2cm]{geometry}","\\pagestyle{empty}","","\\begin{document}",`\\noindent{\\LARGE\\bfseries ${c(l(a,"title")||p("common.untitled"))}}\\par\\medskip`,j(a,e),"",E(r,t),"",w(t,`\\vfill\\small\\section*{${c(p("scriptorium.article.sources"))}}`),"\\end{document}",""].filter((n,o,i)=>!(n===""&&i[o-1]==="")).join(`
`)}function oe(s,e=""){return`${(l(s.data,"title")||s.kind).toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g,"").replace(/ł/g,"l").replace(/[^a-z0-9]+/g,"-").replace(/^-+|-+$/g,"").slice(0,60)||"tekst"}${e}.tex`}function se(s,e){const a=new Set;for(const t of G(s))X(b(t),r=>{r.t==="embed"&&$(e,r.key)===void 0&&a.add(r.key)},r=>{if(r.t==="cite")for(const n of r.items)$(e,n.key)===void 0&&a.add(n.key)});return[...a]}const re=(s,e="notes")=>({look:s,state:k(),works:[],style:e});export{y as P,ne as a,c as b,g as c,E as d,oe as l,se as m,re as n,ae as p,w as s,te as t};
