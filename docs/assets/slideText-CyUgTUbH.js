import{r as n}from"./EntityReading-C4pxHg75.js";function f(r,e){const o=r.fields.find(t=>t.type==="blocks");if(o!==void 0)return{text:o.text,blocks:!0,from:"blocks"};const s=e===null?void 0:e.entity(r.id);if(e!==null&&s!==void 0){const t=n(e,s).shown;if(t!==void 0&&t.trim()!=="")return{text:t,blocks:!1,from:"reading"}}const l=r.fields.filter(t=>t.type==="markup"&&t.text.trim()!==""&&t.text.trim()!==r.label.trim());return l.length>0?{text:l.map(t=>t.text).join(`

`),blocks:!1,from:"markup"}:null}export{f as s};
