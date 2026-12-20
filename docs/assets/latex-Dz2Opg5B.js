import{t as p,appLang as C}from"./i18n-CO8pC_Pb.js";import{bC as l,bE as T,k4 as B,g$ as b,lo as F,ll as M,eV as $,hh as D,im as E,fD as K,io as L,is as z,ey as P,hr as R,lr as Y,ir as I,il as _,eU as G,ij as U,bB as V,ez as k}from"./mount-BVbimC-o.js";import{t as X}from"./TextArticle-D6Z1_VH8.js";function c(r){return r.replace(/\\/g,"\0").replace(/([{}$&#%_])/g,"\\$1").replace(/\^/g,"\\textasciicircum{}").replace(/~/g,"\\textasciitilde{}").replace(/\u0000/g,"\\textbackslash{}").replace(/…/g,"\\dots{}").replace(/\u00a0/g,"~").replace(/ – /g," -- ").replace(/ — /g," --- ").replace(/(\d)–(\d)/g,"$1--$2")}const A=r=>r.replace(/\\/g,"/").replace(/([#%])/g,"\\$1"),S=r=>r.map(e=>{const a=c(e.text),t=e.italic===!0?`\\emph{${a}}`:a;return e.href!==void 0&&/^https?:/i.test(e.href)?`\\href{${A(e.href)}}{${t}}`:t}).join("");function m(r,e,a=!1){return r.map(t=>{switch(t.t){case"text":return c(t.v);case"br":return a?" ":`\\\\
`;case"math":return t.display&&!a?`\\[${t.tex}\\]`:`$${t.tex}$`;case"b":return`\\textbf{${m(t.c,e,a)}}`;case"i":return`\\emph{${m(t.c,e,a)}}`;case"color":return m(t.c,e,a);case"link":return`\\href{${A(t.href)}}{${m(t.c,e,a)}}`;case"cite":{const s=t.items.filter(o=>!L($(e.look,o.key))).map(o=>{const i=$(e.look,o.key);return`\\emph{${c(z(i,e.look))}}${o.locator===""?"":`, ${c(o.locator)}`}`}),n=t.items.filter(o=>L($(e.look,o.key))).map(o=>{const i=$(e.look,o.key),u=E(i,e.look);return u!==void 0&&e.works.push(u),e.style==="authorYear"?c(H(i,u,o.locator,e.look)):S(P(i,o.locator,e.look,e.state))});return e.style==="authorYear"?`${s.length===0?"":p("scriptorium.sermon.seeAlso",{list:s.join("; ")})}${n.length===0?"":` (${n.join("; ")})`}`:`${s.length===0?"":p("scriptorium.sermon.seeAlso",{list:s.join("; ")})}${n.length===0?"":`\\footnote{${n.join("; ")}.}`}`}case"ref":return m(t.c,e,a);case"note":return e.state.last=null,`\\footnote{${m(t.c,e,!0)}}`;default:return""}}).join("")}function H(r,e,a,t){const s=e??r;if(s===void 0)return a;const n=t.get(T(s.data,"authors")[0]??""),o=n===void 0?l(s.data,"title").trim()||z(s,t):l(n.data,"surname").trim()||l(n.data,"name").trim()||Y(n),i=a!==""?a:r!==void 0&&r.kind==="quote"?l(r.data,"locator"):"";return[[o,l(s.data,"year").trim()].filter(u=>u!=="").join(" "),i].filter(u=>u!=="").join(", ")}const J=["\\section*","\\subsection*","\\subsubsection*"];function g(r,e,a){var s;const t=[];for(const n of r)switch(n.t){case"p":t.push(m(n.c,e));break;case"h":{const o=Math.min(2,(n.level===2?0:1)+a);t.push(`${J[o]}{${m(n.c,e,!0)}}`);break}case"quote":t.push(`\\begin{quotation}
${g(n.c,e,a)}
\\end{quotation}`);break;case"details":t.push(`\\paragraph{${m(n.summary,e,!0)}}
${g(n.c,e,a)}`);break;case"list":{const o=n.ordered?"enumerate":"itemize",i=n.ordered&&n.start!==void 0?`
  \\setcounter{enumi}{${n.start-1}}`:"";t.push(`\\begin{${o}}${i}
${n.items.map(u=>`  \\item ${m(u,e)}`).join(`
`)}
\\end{${o}}`);break}case"hr":t.push("\\begin{center}*\\quad*\\quad*\\end{center}");break;case"embed":{const o=$(e.look,n.key),i=o===void 0?null:D(o,e.look);if(o!==void 0&&i!==null){if(((s=e.path)==null?void 0:s.has(o.id))===!0)break;t.push(Q(o,i,{...e,path:new Set([...e.path??[],o.id])},a));break}if(o===void 0||o.kind!=="quote"){t.push(`% ${p("scriptorium.latex.missingRef")}`);break}const u=E(o,e.look);u!==void 0&&e.works.push(u);const f=l(o.data,"text").split(/\n\s*\n/).map(h=>c(h).replace(/\n/g,`\\\\
`)).join(`

`),d=l(o.data,"translation"),v=[K(o,e.look),n.locator].filter(h=>h.trim()!=="").join(", ");t.push(["\\begin{quotation}",f,d===""?"":`
\\emph{${c(d)}}`,`
\\hfill--- ${c(v)}`,"\\end{quotation}"].filter(h=>h!=="").join(`
`));break}}return t.join(`

`)}function q(r,e){return r.map(a=>"ref"in a?c(I(a.ref,a.locator??"",e.look)):m(_(a.text),e)).join("")}function Q(r,e,a,t){const s=[];for(const n of R(r.data,e)){if(n.type==="paragraph"){s.push(g(b(n.text),a,t));continue}if(n.type==="table"){const i=Math.max(1,n.columns.length,...n.rows.map(d=>d.length)),u=`p{${(.9/i).toFixed(3)}\\linewidth}`,f=n.columns.some(d=>d!=="")?[`${n.columns.map(d=>`\\textbf{${c(d)}}`).join(" & ")} \\\\`,"\\hline"]:[];s.push([`\\begin{tabular}{|${Array.from({length:i},()=>u).join("|")}|}`,"\\hline",...f,...n.rows.map(d=>`${Array.from({length:i},(v,h)=>q(d[h]??[],a)).join(" & ")} \\\\ \\hline`),"\\end{tabular}"].join(`
`));continue}const o=n.type==="ordered"?"enumerate":"itemize";s.push(`\\begin{${o}}
${n.items.map(i=>`  \\item ${q(i,a)}`).join(`
`)}
\\end{${o}}`)}return`\\begin{quote}
${s.join(`

`)}
\\end{quote}`}const W={en:"english",de:"ngerman",pl:"polish"},y=r=>[`\\documentclass[11pt,a4paper${r==="book"?",openany":""}]{${r}}`,"\\usepackage{iftex}","\\ifPDFTeX","  \\usepackage[utf8]{inputenc}","  \\usepackage[T1]{fontenc}","  \\usepackage{lmodern}","\\else","  \\usepackage{fontspec}","\\fi",`\\usepackage[${W[C()]}]{babel}`,"\\usepackage{amsmath,amssymb}","\\usepackage{microtype}","\\usepackage[hidelinks]{hyperref}","\\usepackage{enumitem}","\\setlist{itemsep=0.2em}","\\frenchspacing"].join(`
`);function j(r,e){const a=[F(r,e),l(r,"date"),l(r,"occasion"),l(r,"place")].filter(n=>n.trim()!==""),t=l(r,"readings"),s=X(r,e).map(n=>`\\par\\noindent ${c(n.label)}: ${c(n.value)}`);return[a.length>0?`\\noindent\\textsc{${c(a.join(" · "))}}`:"",t!==""?`\\par\\noindent ${c(p("scriptorium.article.readings"))} ${c(t)}`:"",...s].filter(Boolean).join(`
`)}function O(r,e){const a=[];let t=-1;const s=n=>"  ".repeat(n+1);for(const n of r){for(;t<n.depth;)t+=1,a.push(`${s(t-1)}\\begin{enumerate}${t===0?"":"[label*=.\\arabic*]"}`);for(;t>n.depth;)a.push(`${s(t-1)}\\end{enumerate}`),t-=1;const o=b(n.text),i=o.length===1&&o[0].t==="p"?m(o[0].c,e):g(o,e,1);a.push(`${s(t)}\\item ${i}`)}for(;t>=0;)a.push(`${s(t-1)}\\end{enumerate}`),t-=1;return a.join(`
`)}function x(r,e,a){const t=r.data,s=B(t),o=(s.length===0?"":`\\section*{${c(p("scriptorium.sermon.plan"))}}
${O(s,e)}

`)+g(b(l(t,"body")),e,a),i=l(t,"further").trim()===""?"":`

\\section*{${c(p("scriptorium.article.further"))}}
${g(b(l(t,"further")),e,a)}`;return`${o}${i}`}function w(r,e){const a=M(r.works,r.look);return a.length===0?"":[e,"\\begin{itemize}[label={},leftmargin=1.5em,itemindent=-1.5em]",...a.map(({segs:t})=>`  \\item ${S(t)}.`),"\\end{itemize}"].join(`
`)}function te(r,e,a={}){const t=r.data,s={look:e,state:k(),works:[]},n=e.get(T(t,"project")[0]??""),o=x(r,s,0);return[y("article"),"",`\\title{${c(l(t,"title")||p("common.untitled"))}${l(t,"subtitle")===""?"":`\\\\\\large ${c(l(t,"subtitle"))}`}}`,`\\author{${c(a.author??"")}}`,`\\date{${c(l(t,"date"))}}`,"","\\begin{document}","\\maketitle",n!==void 0?`\\begin{center}\\emph{${c(l(n.data,"title"))}}\\end{center}`:"",j(t,e),"",o,"",w(s,`\\section*{${c(p("scriptorium.article.sources"))}}`),"\\end{document}",""].filter((i,u,f)=>!(i===""&&f[u-1]==="")).join(`
`)}function ne(r,e,a={}){const t=r.data,s={look:e,state:k(),works:[]},n=[];for(const o of V(t)){if("heading"in o){n.push(`\\part*{${c(o.heading)}}
\\addcontentsline{toc}{part}{${c(o.heading)}}`);continue}const i=e.get(o.text)??e.byKey(o.text.replace(/^@/,""));if(i===void 0||i.kind!=="text"||a.only!==void 0&&!a.only(i))continue;const u=l(i.data,"title")||p("common.untitled");n.push([`\\chapter*{${c(u)}}`,`\\addcontentsline{toc}{chapter}{${c(u)}}`,l(i.data,"subtitle")===""?"":`\\noindent\\emph{${c(l(i.data,"subtitle"))}}\\par\\medskip`,j(i.data,e),"",x(i,s,0)].filter(f=>f!=="").join(`
`))}return[y("book"),"",`\\title{${c(l(t,"title")||p("scriptorium.archive.project"))}${l(t,"subtitle")===""?"":`\\\\\\large ${c(l(t,"subtitle"))}`}}`,`\\author{${c(a.author??"")}}`,"\\date{}","","\\begin{document}","\\maketitle",l(t,"description")===""?"":`\\begin{abstract}
${c(l(t,"description"))}
\\end{abstract}`,"\\tableofcontents","",n.join(`

`),"",w(s,`\\chapter*{${c(p("scriptorium.article.sources"))}}
\\addcontentsline{toc}{chapter}{${c(p("scriptorium.article.sources"))}}`),"\\end{document}",""].filter((o,i,u)=>!(o===""&&u[i-1]==="")).join(`
`)}function ae(r,e){const a=r.data,t={look:e,state:k(),works:[]},s=B(a);return[y("article").replace("[11pt,a4paper","[14pt,a4paper").replace("{article}","{extarticle}"),"\\usepackage[margin=2cm]{geometry}","\\pagestyle{empty}","","\\begin{document}",`\\noindent{\\LARGE\\bfseries ${c(l(a,"title")||p("common.untitled"))}}\\par\\medskip`,j(a,e),"",O(s,t),"",w(t,`\\vfill\\small\\section*{${c(p("scriptorium.article.sources"))}}`),"\\end{document}",""].filter((n,o,i)=>!(n===""&&i[o-1]==="")).join(`
`)}function oe(r,e=""){return`${(l(r.data,"title")||r.kind).toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g,"").replace(/ł/g,"l").replace(/[^a-z0-9]+/g,"-").replace(/^-+|-+$/g,"").slice(0,60)||"tekst"}${e}.tex`}function re(r,e){const a=new Set;for(const t of G(r))U(b(t),s=>{s.t==="embed"&&$(e,s.key)===void 0&&a.add(s.key)},s=>{if(s.t==="cite")for(const n of s.items)$(e,n.key)===void 0&&a.add(n.key)});return[...a]}const se=(r,e="notes")=>({look:r,state:k(),works:[],style:e});export{y as P,ne as a,c as b,g as c,O as d,oe as l,re as m,se as n,ae as p,w as s,te as t};
