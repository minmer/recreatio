function r(t,n,f){if(t===void 0)return"";if(typeof t=="string")return t;for(const e of[t[n],t[f],...Object.values(t)])if(typeof e=="string"&&e!=="")return e;return""}export{r as wordsOf};
