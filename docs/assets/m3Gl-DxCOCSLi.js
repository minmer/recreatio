var ec=Object.defineProperty;var tc=(i,e,t)=>e in i?ec(i,e,{enumerable:!0,configurable:!0,writable:!0,value:t}):i[e]=t;var Qi=(i,e,t)=>tc(i,typeof e!="symbol"?e+"":e,t);import{ai as nc,aj as ic,ad as Kr,ak as rc,al as sc,am as oc,an as ac,ao as lc,ap as cc,aq as Jo,ar as uc,as as hc,at as fc,au as dc,F as Qo,av as pc,aw as mc,ax as gc,ay as vc,i as Jt,az as _c,aA as ps,T as xc,aB as Mc,aC as Sc,aD as yc,d as Ec,l as wc,c as Tc,aE as bc,aF as Ac}from"./m3Glide-C5KurCGM.js";import{O as Rc,I as fl,B as ea,F as ta,C as Cc,K as Pc,L as ms,J as xr,M as cr,p as dl,E as Lc,P as Dc,n as Ic,q as Uc,s as Fc,D as pl,l as Nc}from"./rgWarp-5Fvy3GmS.js";import{m as Oc}from"./m3Relief-rumi7zzi.js";/**
 * @license
 * Copyright 2010-2024 Three.js Authors
 * SPDX-License-Identifier: MIT
 */const Ho="172",Bc=0,na=1,kc=2,ml=1,zc=2,Dn=3,On=0,$t=1,pn=2,jn=0,Fi=1,ia=2,ra=3,sa=4,Hc=5,ci=100,Gc=101,Vc=102,Wc=103,Xc=104,qc=200,Yc=201,Kc=202,$c=203,Ks=204,$s=205,jc=206,Zc=207,Jc=208,Qc=209,eu=210,tu=211,nu=212,iu=213,ru=214,js=0,Zs=1,Js=2,Bi=3,Qs=4,eo=5,to=6,no=7,gl=0,su=1,ou=2,Fn=0,au=1,lu=2,cu=3,uu=4,hu=5,fu=6,du=7,vl=300,ki=301,zi=302,io=303,ro=304,ls=306,fr=1e3,In=1001,so=1002,Dt=1003,pu=1004,Mr=1005,cn=1006,gs=1007,Kn=1008,Sn=1009,_l=1010,xl=1011,dr=1012,Go=1013,hi=1014,gn=1015,mr=1016,Vo=1017,Wo=1018,Hi=1020,Ml=35902,Sl=1021,yl=1022,tn=1023,El=1024,wl=1025,Ni=1026,Gi=1027,Xo=1028,qo=1029,Tl=1030,Yo=1031,Ko=1033,$r=33776,jr=33777,Zr=33778,Jr=33779,oo=35840,ao=35841,lo=35842,co=35843,uo=36196,ho=37492,fo=37496,po=37808,mo=37809,go=37810,vo=37811,_o=37812,xo=37813,Mo=37814,So=37815,yo=37816,Eo=37817,wo=37818,To=37819,bo=37820,Ao=37821,Qr=36492,Ro=36494,Co=36495,bl=36283,Po=36284,Lo=36285,Do=36286,mu=3200,gu=3201,vu=0,_u=1,Yn="",Kt="srgb",Vi="srgb-linear",rs="linear",ht="srgb",gi=7680,oa=519,xu=512,Mu=513,Su=514,Al=515,yu=516,Eu=517,wu=518,Tu=519,aa=35044,la="300 es",Un=2e3,ss=2001;class qi{addEventListener(e,t){this._listeners===void 0&&(this._listeners={});const n=this._listeners;n[e]===void 0&&(n[e]=[]),n[e].indexOf(t)===-1&&n[e].push(t)}hasEventListener(e,t){if(this._listeners===void 0)return!1;const n=this._listeners;return n[e]!==void 0&&n[e].indexOf(t)!==-1}removeEventListener(e,t){if(this._listeners===void 0)return;const r=this._listeners[e];if(r!==void 0){const s=r.indexOf(t);s!==-1&&r.splice(s,1)}}dispatchEvent(e){if(this._listeners===void 0)return;const n=this._listeners[e.type];if(n!==void 0){e.target=this;const r=n.slice(0);for(let s=0,o=r.length;s<o;s++)r[s].call(this,e);e.target=null}}}const Ft=["00","01","02","03","04","05","06","07","08","09","0a","0b","0c","0d","0e","0f","10","11","12","13","14","15","16","17","18","19","1a","1b","1c","1d","1e","1f","20","21","22","23","24","25","26","27","28","29","2a","2b","2c","2d","2e","2f","30","31","32","33","34","35","36","37","38","39","3a","3b","3c","3d","3e","3f","40","41","42","43","44","45","46","47","48","49","4a","4b","4c","4d","4e","4f","50","51","52","53","54","55","56","57","58","59","5a","5b","5c","5d","5e","5f","60","61","62","63","64","65","66","67","68","69","6a","6b","6c","6d","6e","6f","70","71","72","73","74","75","76","77","78","79","7a","7b","7c","7d","7e","7f","80","81","82","83","84","85","86","87","88","89","8a","8b","8c","8d","8e","8f","90","91","92","93","94","95","96","97","98","99","9a","9b","9c","9d","9e","9f","a0","a1","a2","a3","a4","a5","a6","a7","a8","a9","aa","ab","ac","ad","ae","af","b0","b1","b2","b3","b4","b5","b6","b7","b8","b9","ba","bb","bc","bd","be","bf","c0","c1","c2","c3","c4","c5","c6","c7","c8","c9","ca","cb","cc","cd","ce","cf","d0","d1","d2","d3","d4","d5","d6","d7","d8","d9","da","db","dc","dd","de","df","e0","e1","e2","e3","e4","e5","e6","e7","e8","e9","ea","eb","ec","ed","ee","ef","f0","f1","f2","f3","f4","f5","f6","f7","f8","f9","fa","fb","fc","fd","fe","ff"],vs=Math.PI/180,Io=180/Math.PI;function gr(){const i=Math.random()*4294967295|0,e=Math.random()*4294967295|0,t=Math.random()*4294967295|0,n=Math.random()*4294967295|0;return(Ft[i&255]+Ft[i>>8&255]+Ft[i>>16&255]+Ft[i>>24&255]+"-"+Ft[e&255]+Ft[e>>8&255]+"-"+Ft[e>>16&15|64]+Ft[e>>24&255]+"-"+Ft[t&63|128]+Ft[t>>8&255]+"-"+Ft[t>>16&255]+Ft[t>>24&255]+Ft[n&255]+Ft[n>>8&255]+Ft[n>>16&255]+Ft[n>>24&255]).toLowerCase()}function Je(i,e,t){return Math.max(e,Math.min(t,i))}function bu(i,e){return(i%e+e)%e}function _s(i,e,t){return(1-t)*i+t*e}function er(i,e){switch(e.constructor){case Float32Array:return i;case Uint32Array:return i/4294967295;case Uint16Array:return i/65535;case Uint8Array:return i/255;case Int32Array:return Math.max(i/2147483647,-1);case Int16Array:return Math.max(i/32767,-1);case Int8Array:return Math.max(i/127,-1);default:throw new Error("Invalid component type.")}}function Xt(i,e){switch(e.constructor){case Float32Array:return i;case Uint32Array:return Math.round(i*4294967295);case Uint16Array:return Math.round(i*65535);case Uint8Array:return Math.round(i*255);case Int32Array:return Math.round(i*2147483647);case Int16Array:return Math.round(i*32767);case Int8Array:return Math.round(i*127);default:throw new Error("Invalid component type.")}}class it{constructor(e=0,t=0){it.prototype.isVector2=!0,this.x=e,this.y=t}get width(){return this.x}set width(e){this.x=e}get height(){return this.y}set height(e){this.y=e}set(e,t){return this.x=e,this.y=t,this}setScalar(e){return this.x=e,this.y=e,this}setX(e){return this.x=e,this}setY(e){return this.y=e,this}setComponent(e,t){switch(e){case 0:this.x=t;break;case 1:this.y=t;break;default:throw new Error("index is out of range: "+e)}return this}getComponent(e){switch(e){case 0:return this.x;case 1:return this.y;default:throw new Error("index is out of range: "+e)}}clone(){return new this.constructor(this.x,this.y)}copy(e){return this.x=e.x,this.y=e.y,this}add(e){return this.x+=e.x,this.y+=e.y,this}addScalar(e){return this.x+=e,this.y+=e,this}addVectors(e,t){return this.x=e.x+t.x,this.y=e.y+t.y,this}addScaledVector(e,t){return this.x+=e.x*t,this.y+=e.y*t,this}sub(e){return this.x-=e.x,this.y-=e.y,this}subScalar(e){return this.x-=e,this.y-=e,this}subVectors(e,t){return this.x=e.x-t.x,this.y=e.y-t.y,this}multiply(e){return this.x*=e.x,this.y*=e.y,this}multiplyScalar(e){return this.x*=e,this.y*=e,this}divide(e){return this.x/=e.x,this.y/=e.y,this}divideScalar(e){return this.multiplyScalar(1/e)}applyMatrix3(e){const t=this.x,n=this.y,r=e.elements;return this.x=r[0]*t+r[3]*n+r[6],this.y=r[1]*t+r[4]*n+r[7],this}min(e){return this.x=Math.min(this.x,e.x),this.y=Math.min(this.y,e.y),this}max(e){return this.x=Math.max(this.x,e.x),this.y=Math.max(this.y,e.y),this}clamp(e,t){return this.x=Je(this.x,e.x,t.x),this.y=Je(this.y,e.y,t.y),this}clampScalar(e,t){return this.x=Je(this.x,e,t),this.y=Je(this.y,e,t),this}clampLength(e,t){const n=this.length();return this.divideScalar(n||1).multiplyScalar(Je(n,e,t))}floor(){return this.x=Math.floor(this.x),this.y=Math.floor(this.y),this}ceil(){return this.x=Math.ceil(this.x),this.y=Math.ceil(this.y),this}round(){return this.x=Math.round(this.x),this.y=Math.round(this.y),this}roundToZero(){return this.x=Math.trunc(this.x),this.y=Math.trunc(this.y),this}negate(){return this.x=-this.x,this.y=-this.y,this}dot(e){return this.x*e.x+this.y*e.y}cross(e){return this.x*e.y-this.y*e.x}lengthSq(){return this.x*this.x+this.y*this.y}length(){return Math.sqrt(this.x*this.x+this.y*this.y)}manhattanLength(){return Math.abs(this.x)+Math.abs(this.y)}normalize(){return this.divideScalar(this.length()||1)}angle(){return Math.atan2(-this.y,-this.x)+Math.PI}angleTo(e){const t=Math.sqrt(this.lengthSq()*e.lengthSq());if(t===0)return Math.PI/2;const n=this.dot(e)/t;return Math.acos(Je(n,-1,1))}distanceTo(e){return Math.sqrt(this.distanceToSquared(e))}distanceToSquared(e){const t=this.x-e.x,n=this.y-e.y;return t*t+n*n}manhattanDistanceTo(e){return Math.abs(this.x-e.x)+Math.abs(this.y-e.y)}setLength(e){return this.normalize().multiplyScalar(e)}lerp(e,t){return this.x+=(e.x-this.x)*t,this.y+=(e.y-this.y)*t,this}lerpVectors(e,t,n){return this.x=e.x+(t.x-e.x)*n,this.y=e.y+(t.y-e.y)*n,this}equals(e){return e.x===this.x&&e.y===this.y}fromArray(e,t=0){return this.x=e[t],this.y=e[t+1],this}toArray(e=[],t=0){return e[t]=this.x,e[t+1]=this.y,e}fromBufferAttribute(e,t){return this.x=e.getX(t),this.y=e.getY(t),this}rotateAround(e,t){const n=Math.cos(t),r=Math.sin(t),s=this.x-e.x,o=this.y-e.y;return this.x=s*n-o*r+e.x,this.y=s*r+o*n+e.y,this}random(){return this.x=Math.random(),this.y=Math.random(),this}*[Symbol.iterator](){yield this.x,yield this.y}}class qe{constructor(e,t,n,r,s,o,a,l,u){qe.prototype.isMatrix3=!0,this.elements=[1,0,0,0,1,0,0,0,1],e!==void 0&&this.set(e,t,n,r,s,o,a,l,u)}set(e,t,n,r,s,o,a,l,u){const c=this.elements;return c[0]=e,c[1]=r,c[2]=a,c[3]=t,c[4]=s,c[5]=l,c[6]=n,c[7]=o,c[8]=u,this}identity(){return this.set(1,0,0,0,1,0,0,0,1),this}copy(e){const t=this.elements,n=e.elements;return t[0]=n[0],t[1]=n[1],t[2]=n[2],t[3]=n[3],t[4]=n[4],t[5]=n[5],t[6]=n[6],t[7]=n[7],t[8]=n[8],this}extractBasis(e,t,n){return e.setFromMatrix3Column(this,0),t.setFromMatrix3Column(this,1),n.setFromMatrix3Column(this,2),this}setFromMatrix4(e){const t=e.elements;return this.set(t[0],t[4],t[8],t[1],t[5],t[9],t[2],t[6],t[10]),this}multiply(e){return this.multiplyMatrices(this,e)}premultiply(e){return this.multiplyMatrices(e,this)}multiplyMatrices(e,t){const n=e.elements,r=t.elements,s=this.elements,o=n[0],a=n[3],l=n[6],u=n[1],c=n[4],h=n[7],d=n[2],m=n[5],_=n[8],M=r[0],p=r[3],f=r[6],T=r[1],w=r[4],x=r[7],L=r[2],C=r[5],b=r[8];return s[0]=o*M+a*T+l*L,s[3]=o*p+a*w+l*C,s[6]=o*f+a*x+l*b,s[1]=u*M+c*T+h*L,s[4]=u*p+c*w+h*C,s[7]=u*f+c*x+h*b,s[2]=d*M+m*T+_*L,s[5]=d*p+m*w+_*C,s[8]=d*f+m*x+_*b,this}multiplyScalar(e){const t=this.elements;return t[0]*=e,t[3]*=e,t[6]*=e,t[1]*=e,t[4]*=e,t[7]*=e,t[2]*=e,t[5]*=e,t[8]*=e,this}determinant(){const e=this.elements,t=e[0],n=e[1],r=e[2],s=e[3],o=e[4],a=e[5],l=e[6],u=e[7],c=e[8];return t*o*c-t*a*u-n*s*c+n*a*l+r*s*u-r*o*l}invert(){const e=this.elements,t=e[0],n=e[1],r=e[2],s=e[3],o=e[4],a=e[5],l=e[6],u=e[7],c=e[8],h=c*o-a*u,d=a*l-c*s,m=u*s-o*l,_=t*h+n*d+r*m;if(_===0)return this.set(0,0,0,0,0,0,0,0,0);const M=1/_;return e[0]=h*M,e[1]=(r*u-c*n)*M,e[2]=(a*n-r*o)*M,e[3]=d*M,e[4]=(c*t-r*l)*M,e[5]=(r*s-a*t)*M,e[6]=m*M,e[7]=(n*l-u*t)*M,e[8]=(o*t-n*s)*M,this}transpose(){let e;const t=this.elements;return e=t[1],t[1]=t[3],t[3]=e,e=t[2],t[2]=t[6],t[6]=e,e=t[5],t[5]=t[7],t[7]=e,this}getNormalMatrix(e){return this.setFromMatrix4(e).invert().transpose()}transposeIntoArray(e){const t=this.elements;return e[0]=t[0],e[1]=t[3],e[2]=t[6],e[3]=t[1],e[4]=t[4],e[5]=t[7],e[6]=t[2],e[7]=t[5],e[8]=t[8],this}setUvTransform(e,t,n,r,s,o,a){const l=Math.cos(s),u=Math.sin(s);return this.set(n*l,n*u,-n*(l*o+u*a)+o+e,-r*u,r*l,-r*(-u*o+l*a)+a+t,0,0,1),this}scale(e,t){return this.premultiply(xs.makeScale(e,t)),this}rotate(e){return this.premultiply(xs.makeRotation(-e)),this}translate(e,t){return this.premultiply(xs.makeTranslation(e,t)),this}makeTranslation(e,t){return e.isVector2?this.set(1,0,e.x,0,1,e.y,0,0,1):this.set(1,0,e,0,1,t,0,0,1),this}makeRotation(e){const t=Math.cos(e),n=Math.sin(e);return this.set(t,-n,0,n,t,0,0,0,1),this}makeScale(e,t){return this.set(e,0,0,0,t,0,0,0,1),this}equals(e){const t=this.elements,n=e.elements;for(let r=0;r<9;r++)if(t[r]!==n[r])return!1;return!0}fromArray(e,t=0){for(let n=0;n<9;n++)this.elements[n]=e[n+t];return this}toArray(e=[],t=0){const n=this.elements;return e[t]=n[0],e[t+1]=n[1],e[t+2]=n[2],e[t+3]=n[3],e[t+4]=n[4],e[t+5]=n[5],e[t+6]=n[6],e[t+7]=n[7],e[t+8]=n[8],e}clone(){return new this.constructor().fromArray(this.elements)}}const xs=new qe;function Rl(i){for(let e=i.length-1;e>=0;--e)if(i[e]>=65535)return!0;return!1}function os(i){return document.createElementNS("http://www.w3.org/1999/xhtml",i)}function Au(){const i=os("canvas");return i.style.display="block",i}const ca={};function Ii(i){i in ca||(ca[i]=!0,console.warn(i))}function Ru(i,e,t){return new Promise(function(n,r){function s(){switch(i.clientWaitSync(e,i.SYNC_FLUSH_COMMANDS_BIT,0)){case i.WAIT_FAILED:r();break;case i.TIMEOUT_EXPIRED:setTimeout(s,t);break;default:n()}}setTimeout(s,t)})}function Cu(i){const e=i.elements;e[2]=.5*e[2]+.5*e[3],e[6]=.5*e[6]+.5*e[7],e[10]=.5*e[10]+.5*e[11],e[14]=.5*e[14]+.5*e[15]}function Pu(i){const e=i.elements;e[11]===-1?(e[10]=-e[10]-1,e[14]=-e[14]):(e[10]=-e[10],e[14]=-e[14]+1)}const ua=new qe().set(.4123908,.3575843,.1804808,.212639,.7151687,.0721923,.0193308,.1191948,.9505322),ha=new qe().set(3.2409699,-1.5373832,-.4986108,-.9692436,1.8759675,.0415551,.0556301,-.203977,1.0569715);function Lu(){const i={enabled:!0,workingColorSpace:Vi,spaces:{},convert:function(r,s,o){return this.enabled===!1||s===o||!s||!o||(this.spaces[s].transfer===ht&&(r.r=Nn(r.r),r.g=Nn(r.g),r.b=Nn(r.b)),this.spaces[s].primaries!==this.spaces[o].primaries&&(r.applyMatrix3(this.spaces[s].toXYZ),r.applyMatrix3(this.spaces[o].fromXYZ)),this.spaces[o].transfer===ht&&(r.r=Oi(r.r),r.g=Oi(r.g),r.b=Oi(r.b))),r},fromWorkingColorSpace:function(r,s){return this.convert(r,this.workingColorSpace,s)},toWorkingColorSpace:function(r,s){return this.convert(r,s,this.workingColorSpace)},getPrimaries:function(r){return this.spaces[r].primaries},getTransfer:function(r){return r===Yn?rs:this.spaces[r].transfer},getLuminanceCoefficients:function(r,s=this.workingColorSpace){return r.fromArray(this.spaces[s].luminanceCoefficients)},define:function(r){Object.assign(this.spaces,r)},_getMatrix:function(r,s,o){return r.copy(this.spaces[s].toXYZ).multiply(this.spaces[o].fromXYZ)},_getDrawingBufferColorSpace:function(r){return this.spaces[r].outputColorSpaceConfig.drawingBufferColorSpace},_getUnpackColorSpace:function(r=this.workingColorSpace){return this.spaces[r].workingColorSpaceConfig.unpackColorSpace}},e=[.64,.33,.3,.6,.15,.06],t=[.2126,.7152,.0722],n=[.3127,.329];return i.define({[Vi]:{primaries:e,whitePoint:n,transfer:rs,toXYZ:ua,fromXYZ:ha,luminanceCoefficients:t,workingColorSpaceConfig:{unpackColorSpace:Kt},outputColorSpaceConfig:{drawingBufferColorSpace:Kt}},[Kt]:{primaries:e,whitePoint:n,transfer:ht,toXYZ:ua,fromXYZ:ha,luminanceCoefficients:t,outputColorSpaceConfig:{drawingBufferColorSpace:Kt}}}),i}const nt=Lu();function Nn(i){return i<.04045?i*.0773993808:Math.pow(i*.9478672986+.0521327014,2.4)}function Oi(i){return i<.0031308?i*12.92:1.055*Math.pow(i,.41666)-.055}let vi;class Du{static getDataURL(e){if(/^data:/i.test(e.src)||typeof HTMLCanvasElement>"u")return e.src;let t;if(e instanceof HTMLCanvasElement)t=e;else{vi===void 0&&(vi=os("canvas")),vi.width=e.width,vi.height=e.height;const n=vi.getContext("2d");e instanceof ImageData?n.putImageData(e,0,0):n.drawImage(e,0,0,e.width,e.height),t=vi}return t.width>2048||t.height>2048?(console.warn("THREE.ImageUtils.getDataURL: Image converted to jpg for performance reasons",e),t.toDataURL("image/jpeg",.6)):t.toDataURL("image/png")}static sRGBToLinear(e){if(typeof HTMLImageElement<"u"&&e instanceof HTMLImageElement||typeof HTMLCanvasElement<"u"&&e instanceof HTMLCanvasElement||typeof ImageBitmap<"u"&&e instanceof ImageBitmap){const t=os("canvas");t.width=e.width,t.height=e.height;const n=t.getContext("2d");n.drawImage(e,0,0,e.width,e.height);const r=n.getImageData(0,0,e.width,e.height),s=r.data;for(let o=0;o<s.length;o++)s[o]=Nn(s[o]/255)*255;return n.putImageData(r,0,0),t}else if(e.data){const t=e.data.slice(0);for(let n=0;n<t.length;n++)t instanceof Uint8Array||t instanceof Uint8ClampedArray?t[n]=Math.floor(Nn(t[n]/255)*255):t[n]=Nn(t[n]);return{data:t,width:e.width,height:e.height}}else return console.warn("THREE.ImageUtils.sRGBToLinear(): Unsupported image type. No color space conversion applied."),e}}let Iu=0;class Cl{constructor(e=null){this.isSource=!0,Object.defineProperty(this,"id",{value:Iu++}),this.uuid=gr(),this.data=e,this.dataReady=!0,this.version=0}set needsUpdate(e){e===!0&&this.version++}toJSON(e){const t=e===void 0||typeof e=="string";if(!t&&e.images[this.uuid]!==void 0)return e.images[this.uuid];const n={uuid:this.uuid,url:""},r=this.data;if(r!==null){let s;if(Array.isArray(r)){s=[];for(let o=0,a=r.length;o<a;o++)r[o].isDataTexture?s.push(Ms(r[o].image)):s.push(Ms(r[o]))}else s=Ms(r);n.url=s}return t||(e.images[this.uuid]=n),n}}function Ms(i){return typeof HTMLImageElement<"u"&&i instanceof HTMLImageElement||typeof HTMLCanvasElement<"u"&&i instanceof HTMLCanvasElement||typeof ImageBitmap<"u"&&i instanceof ImageBitmap?Du.getDataURL(i):i.data?{data:Array.from(i.data),width:i.width,height:i.height,type:i.data.constructor.name}:(console.warn("THREE.Texture: Unable to serialize Texture."),{})}let Uu=0;class Gt extends qi{constructor(e=Gt.DEFAULT_IMAGE,t=Gt.DEFAULT_MAPPING,n=In,r=In,s=cn,o=Kn,a=tn,l=Sn,u=Gt.DEFAULT_ANISOTROPY,c=Yn){super(),this.isTexture=!0,Object.defineProperty(this,"id",{value:Uu++}),this.uuid=gr(),this.name="",this.source=new Cl(e),this.mipmaps=[],this.mapping=t,this.channel=0,this.wrapS=n,this.wrapT=r,this.magFilter=s,this.minFilter=o,this.anisotropy=u,this.format=a,this.internalFormat=null,this.type=l,this.offset=new it(0,0),this.repeat=new it(1,1),this.center=new it(0,0),this.rotation=0,this.matrixAutoUpdate=!0,this.matrix=new qe,this.generateMipmaps=!0,this.premultiplyAlpha=!1,this.flipY=!0,this.unpackAlignment=4,this.colorSpace=c,this.userData={},this.version=0,this.onUpdate=null,this.renderTarget=null,this.isRenderTargetTexture=!1,this.pmremVersion=0}get image(){return this.source.data}set image(e=null){this.source.data=e}updateMatrix(){this.matrix.setUvTransform(this.offset.x,this.offset.y,this.repeat.x,this.repeat.y,this.rotation,this.center.x,this.center.y)}clone(){return new this.constructor().copy(this)}copy(e){return this.name=e.name,this.source=e.source,this.mipmaps=e.mipmaps.slice(0),this.mapping=e.mapping,this.channel=e.channel,this.wrapS=e.wrapS,this.wrapT=e.wrapT,this.magFilter=e.magFilter,this.minFilter=e.minFilter,this.anisotropy=e.anisotropy,this.format=e.format,this.internalFormat=e.internalFormat,this.type=e.type,this.offset.copy(e.offset),this.repeat.copy(e.repeat),this.center.copy(e.center),this.rotation=e.rotation,this.matrixAutoUpdate=e.matrixAutoUpdate,this.matrix.copy(e.matrix),this.generateMipmaps=e.generateMipmaps,this.premultiplyAlpha=e.premultiplyAlpha,this.flipY=e.flipY,this.unpackAlignment=e.unpackAlignment,this.colorSpace=e.colorSpace,this.renderTarget=e.renderTarget,this.isRenderTargetTexture=e.isRenderTargetTexture,this.userData=JSON.parse(JSON.stringify(e.userData)),this.needsUpdate=!0,this}toJSON(e){const t=e===void 0||typeof e=="string";if(!t&&e.textures[this.uuid]!==void 0)return e.textures[this.uuid];const n={metadata:{version:4.6,type:"Texture",generator:"Texture.toJSON"},uuid:this.uuid,name:this.name,image:this.source.toJSON(e).uuid,mapping:this.mapping,channel:this.channel,repeat:[this.repeat.x,this.repeat.y],offset:[this.offset.x,this.offset.y],center:[this.center.x,this.center.y],rotation:this.rotation,wrap:[this.wrapS,this.wrapT],format:this.format,internalFormat:this.internalFormat,type:this.type,colorSpace:this.colorSpace,minFilter:this.minFilter,magFilter:this.magFilter,anisotropy:this.anisotropy,flipY:this.flipY,generateMipmaps:this.generateMipmaps,premultiplyAlpha:this.premultiplyAlpha,unpackAlignment:this.unpackAlignment};return Object.keys(this.userData).length>0&&(n.userData=this.userData),t||(e.textures[this.uuid]=n),n}dispose(){this.dispatchEvent({type:"dispose"})}transformUv(e){if(this.mapping!==vl)return e;if(e.applyMatrix3(this.matrix),e.x<0||e.x>1)switch(this.wrapS){case fr:e.x=e.x-Math.floor(e.x);break;case In:e.x=e.x<0?0:1;break;case so:Math.abs(Math.floor(e.x)%2)===1?e.x=Math.ceil(e.x)-e.x:e.x=e.x-Math.floor(e.x);break}if(e.y<0||e.y>1)switch(this.wrapT){case fr:e.y=e.y-Math.floor(e.y);break;case In:e.y=e.y<0?0:1;break;case so:Math.abs(Math.floor(e.y)%2)===1?e.y=Math.ceil(e.y)-e.y:e.y=e.y-Math.floor(e.y);break}return this.flipY&&(e.y=1-e.y),e}set needsUpdate(e){e===!0&&(this.version++,this.source.needsUpdate=!0)}set needsPMREMUpdate(e){e===!0&&this.pmremVersion++}}Gt.DEFAULT_IMAGE=null;Gt.DEFAULT_MAPPING=vl;Gt.DEFAULT_ANISOTROPY=1;class St{constructor(e=0,t=0,n=0,r=1){St.prototype.isVector4=!0,this.x=e,this.y=t,this.z=n,this.w=r}get width(){return this.z}set width(e){this.z=e}get height(){return this.w}set height(e){this.w=e}set(e,t,n,r){return this.x=e,this.y=t,this.z=n,this.w=r,this}setScalar(e){return this.x=e,this.y=e,this.z=e,this.w=e,this}setX(e){return this.x=e,this}setY(e){return this.y=e,this}setZ(e){return this.z=e,this}setW(e){return this.w=e,this}setComponent(e,t){switch(e){case 0:this.x=t;break;case 1:this.y=t;break;case 2:this.z=t;break;case 3:this.w=t;break;default:throw new Error("index is out of range: "+e)}return this}getComponent(e){switch(e){case 0:return this.x;case 1:return this.y;case 2:return this.z;case 3:return this.w;default:throw new Error("index is out of range: "+e)}}clone(){return new this.constructor(this.x,this.y,this.z,this.w)}copy(e){return this.x=e.x,this.y=e.y,this.z=e.z,this.w=e.w!==void 0?e.w:1,this}add(e){return this.x+=e.x,this.y+=e.y,this.z+=e.z,this.w+=e.w,this}addScalar(e){return this.x+=e,this.y+=e,this.z+=e,this.w+=e,this}addVectors(e,t){return this.x=e.x+t.x,this.y=e.y+t.y,this.z=e.z+t.z,this.w=e.w+t.w,this}addScaledVector(e,t){return this.x+=e.x*t,this.y+=e.y*t,this.z+=e.z*t,this.w+=e.w*t,this}sub(e){return this.x-=e.x,this.y-=e.y,this.z-=e.z,this.w-=e.w,this}subScalar(e){return this.x-=e,this.y-=e,this.z-=e,this.w-=e,this}subVectors(e,t){return this.x=e.x-t.x,this.y=e.y-t.y,this.z=e.z-t.z,this.w=e.w-t.w,this}multiply(e){return this.x*=e.x,this.y*=e.y,this.z*=e.z,this.w*=e.w,this}multiplyScalar(e){return this.x*=e,this.y*=e,this.z*=e,this.w*=e,this}applyMatrix4(e){const t=this.x,n=this.y,r=this.z,s=this.w,o=e.elements;return this.x=o[0]*t+o[4]*n+o[8]*r+o[12]*s,this.y=o[1]*t+o[5]*n+o[9]*r+o[13]*s,this.z=o[2]*t+o[6]*n+o[10]*r+o[14]*s,this.w=o[3]*t+o[7]*n+o[11]*r+o[15]*s,this}divide(e){return this.x/=e.x,this.y/=e.y,this.z/=e.z,this.w/=e.w,this}divideScalar(e){return this.multiplyScalar(1/e)}setAxisAngleFromQuaternion(e){this.w=2*Math.acos(e.w);const t=Math.sqrt(1-e.w*e.w);return t<1e-4?(this.x=1,this.y=0,this.z=0):(this.x=e.x/t,this.y=e.y/t,this.z=e.z/t),this}setAxisAngleFromRotationMatrix(e){let t,n,r,s;const l=e.elements,u=l[0],c=l[4],h=l[8],d=l[1],m=l[5],_=l[9],M=l[2],p=l[6],f=l[10];if(Math.abs(c-d)<.01&&Math.abs(h-M)<.01&&Math.abs(_-p)<.01){if(Math.abs(c+d)<.1&&Math.abs(h+M)<.1&&Math.abs(_+p)<.1&&Math.abs(u+m+f-3)<.1)return this.set(1,0,0,0),this;t=Math.PI;const w=(u+1)/2,x=(m+1)/2,L=(f+1)/2,C=(c+d)/4,b=(h+M)/4,A=(_+p)/4;return w>x&&w>L?w<.01?(n=0,r=.707106781,s=.707106781):(n=Math.sqrt(w),r=C/n,s=b/n):x>L?x<.01?(n=.707106781,r=0,s=.707106781):(r=Math.sqrt(x),n=C/r,s=A/r):L<.01?(n=.707106781,r=.707106781,s=0):(s=Math.sqrt(L),n=b/s,r=A/s),this.set(n,r,s,t),this}let T=Math.sqrt((p-_)*(p-_)+(h-M)*(h-M)+(d-c)*(d-c));return Math.abs(T)<.001&&(T=1),this.x=(p-_)/T,this.y=(h-M)/T,this.z=(d-c)/T,this.w=Math.acos((u+m+f-1)/2),this}setFromMatrixPosition(e){const t=e.elements;return this.x=t[12],this.y=t[13],this.z=t[14],this.w=t[15],this}min(e){return this.x=Math.min(this.x,e.x),this.y=Math.min(this.y,e.y),this.z=Math.min(this.z,e.z),this.w=Math.min(this.w,e.w),this}max(e){return this.x=Math.max(this.x,e.x),this.y=Math.max(this.y,e.y),this.z=Math.max(this.z,e.z),this.w=Math.max(this.w,e.w),this}clamp(e,t){return this.x=Je(this.x,e.x,t.x),this.y=Je(this.y,e.y,t.y),this.z=Je(this.z,e.z,t.z),this.w=Je(this.w,e.w,t.w),this}clampScalar(e,t){return this.x=Je(this.x,e,t),this.y=Je(this.y,e,t),this.z=Je(this.z,e,t),this.w=Je(this.w,e,t),this}clampLength(e,t){const n=this.length();return this.divideScalar(n||1).multiplyScalar(Je(n,e,t))}floor(){return this.x=Math.floor(this.x),this.y=Math.floor(this.y),this.z=Math.floor(this.z),this.w=Math.floor(this.w),this}ceil(){return this.x=Math.ceil(this.x),this.y=Math.ceil(this.y),this.z=Math.ceil(this.z),this.w=Math.ceil(this.w),this}round(){return this.x=Math.round(this.x),this.y=Math.round(this.y),this.z=Math.round(this.z),this.w=Math.round(this.w),this}roundToZero(){return this.x=Math.trunc(this.x),this.y=Math.trunc(this.y),this.z=Math.trunc(this.z),this.w=Math.trunc(this.w),this}negate(){return this.x=-this.x,this.y=-this.y,this.z=-this.z,this.w=-this.w,this}dot(e){return this.x*e.x+this.y*e.y+this.z*e.z+this.w*e.w}lengthSq(){return this.x*this.x+this.y*this.y+this.z*this.z+this.w*this.w}length(){return Math.sqrt(this.x*this.x+this.y*this.y+this.z*this.z+this.w*this.w)}manhattanLength(){return Math.abs(this.x)+Math.abs(this.y)+Math.abs(this.z)+Math.abs(this.w)}normalize(){return this.divideScalar(this.length()||1)}setLength(e){return this.normalize().multiplyScalar(e)}lerp(e,t){return this.x+=(e.x-this.x)*t,this.y+=(e.y-this.y)*t,this.z+=(e.z-this.z)*t,this.w+=(e.w-this.w)*t,this}lerpVectors(e,t,n){return this.x=e.x+(t.x-e.x)*n,this.y=e.y+(t.y-e.y)*n,this.z=e.z+(t.z-e.z)*n,this.w=e.w+(t.w-e.w)*n,this}equals(e){return e.x===this.x&&e.y===this.y&&e.z===this.z&&e.w===this.w}fromArray(e,t=0){return this.x=e[t],this.y=e[t+1],this.z=e[t+2],this.w=e[t+3],this}toArray(e=[],t=0){return e[t]=this.x,e[t+1]=this.y,e[t+2]=this.z,e[t+3]=this.w,e}fromBufferAttribute(e,t){return this.x=e.getX(t),this.y=e.getY(t),this.z=e.getZ(t),this.w=e.getW(t),this}random(){return this.x=Math.random(),this.y=Math.random(),this.z=Math.random(),this.w=Math.random(),this}*[Symbol.iterator](){yield this.x,yield this.y,yield this.z,yield this.w}}class Fu extends qi{constructor(e=1,t=1,n={}){super(),this.isRenderTarget=!0,this.width=e,this.height=t,this.depth=1,this.scissor=new St(0,0,e,t),this.scissorTest=!1,this.viewport=new St(0,0,e,t);const r={width:e,height:t,depth:1};n=Object.assign({generateMipmaps:!1,internalFormat:null,minFilter:cn,depthBuffer:!0,stencilBuffer:!1,resolveDepthBuffer:!0,resolveStencilBuffer:!0,depthTexture:null,samples:0,count:1},n);const s=new Gt(r,n.mapping,n.wrapS,n.wrapT,n.magFilter,n.minFilter,n.format,n.type,n.anisotropy,n.colorSpace);s.flipY=!1,s.generateMipmaps=n.generateMipmaps,s.internalFormat=n.internalFormat,this.textures=[];const o=n.count;for(let a=0;a<o;a++)this.textures[a]=s.clone(),this.textures[a].isRenderTargetTexture=!0,this.textures[a].renderTarget=this;this.depthBuffer=n.depthBuffer,this.stencilBuffer=n.stencilBuffer,this.resolveDepthBuffer=n.resolveDepthBuffer,this.resolveStencilBuffer=n.resolveStencilBuffer,this._depthTexture=null,this.depthTexture=n.depthTexture,this.samples=n.samples}get texture(){return this.textures[0]}set texture(e){this.textures[0]=e}set depthTexture(e){this._depthTexture!==null&&(this._depthTexture.renderTarget=null),e!==null&&(e.renderTarget=this),this._depthTexture=e}get depthTexture(){return this._depthTexture}setSize(e,t,n=1){if(this.width!==e||this.height!==t||this.depth!==n){this.width=e,this.height=t,this.depth=n;for(let r=0,s=this.textures.length;r<s;r++)this.textures[r].image.width=e,this.textures[r].image.height=t,this.textures[r].image.depth=n;this.dispose()}this.viewport.set(0,0,e,t),this.scissor.set(0,0,e,t)}clone(){return new this.constructor().copy(this)}copy(e){this.width=e.width,this.height=e.height,this.depth=e.depth,this.scissor.copy(e.scissor),this.scissorTest=e.scissorTest,this.viewport.copy(e.viewport),this.textures.length=0;for(let n=0,r=e.textures.length;n<r;n++)this.textures[n]=e.textures[n].clone(),this.textures[n].isRenderTargetTexture=!0,this.textures[n].renderTarget=this;const t=Object.assign({},e.texture.image);return this.texture.source=new Cl(t),this.depthBuffer=e.depthBuffer,this.stencilBuffer=e.stencilBuffer,this.resolveDepthBuffer=e.resolveDepthBuffer,this.resolveStencilBuffer=e.resolveStencilBuffer,e.depthTexture!==null&&(this.depthTexture=e.depthTexture.clone()),this.samples=e.samples,this}dispose(){this.dispatchEvent({type:"dispose"})}}class fi extends Fu{constructor(e=1,t=1,n={}){super(e,t,n),this.isWebGLRenderTarget=!0}}class Pl extends Gt{constructor(e=null,t=1,n=1,r=1){super(null),this.isDataArrayTexture=!0,this.image={data:e,width:t,height:n,depth:r},this.magFilter=Dt,this.minFilter=Dt,this.wrapR=In,this.generateMipmaps=!1,this.flipY=!1,this.unpackAlignment=1,this.layerUpdates=new Set}addLayerUpdate(e){this.layerUpdates.add(e)}clearLayerUpdates(){this.layerUpdates.clear()}}class Nu extends Gt{constructor(e=null,t=1,n=1,r=1){super(null),this.isData3DTexture=!0,this.image={data:e,width:t,height:n,depth:r},this.magFilter=Dt,this.minFilter=Dt,this.wrapR=In,this.generateMipmaps=!1,this.flipY=!1,this.unpackAlignment=1}}class vr{constructor(e=0,t=0,n=0,r=1){this.isQuaternion=!0,this._x=e,this._y=t,this._z=n,this._w=r}static slerpFlat(e,t,n,r,s,o,a){let l=n[r+0],u=n[r+1],c=n[r+2],h=n[r+3];const d=s[o+0],m=s[o+1],_=s[o+2],M=s[o+3];if(a===0){e[t+0]=l,e[t+1]=u,e[t+2]=c,e[t+3]=h;return}if(a===1){e[t+0]=d,e[t+1]=m,e[t+2]=_,e[t+3]=M;return}if(h!==M||l!==d||u!==m||c!==_){let p=1-a;const f=l*d+u*m+c*_+h*M,T=f>=0?1:-1,w=1-f*f;if(w>Number.EPSILON){const L=Math.sqrt(w),C=Math.atan2(L,f*T);p=Math.sin(p*C)/L,a=Math.sin(a*C)/L}const x=a*T;if(l=l*p+d*x,u=u*p+m*x,c=c*p+_*x,h=h*p+M*x,p===1-a){const L=1/Math.sqrt(l*l+u*u+c*c+h*h);l*=L,u*=L,c*=L,h*=L}}e[t]=l,e[t+1]=u,e[t+2]=c,e[t+3]=h}static multiplyQuaternionsFlat(e,t,n,r,s,o){const a=n[r],l=n[r+1],u=n[r+2],c=n[r+3],h=s[o],d=s[o+1],m=s[o+2],_=s[o+3];return e[t]=a*_+c*h+l*m-u*d,e[t+1]=l*_+c*d+u*h-a*m,e[t+2]=u*_+c*m+a*d-l*h,e[t+3]=c*_-a*h-l*d-u*m,e}get x(){return this._x}set x(e){this._x=e,this._onChangeCallback()}get y(){return this._y}set y(e){this._y=e,this._onChangeCallback()}get z(){return this._z}set z(e){this._z=e,this._onChangeCallback()}get w(){return this._w}set w(e){this._w=e,this._onChangeCallback()}set(e,t,n,r){return this._x=e,this._y=t,this._z=n,this._w=r,this._onChangeCallback(),this}clone(){return new this.constructor(this._x,this._y,this._z,this._w)}copy(e){return this._x=e.x,this._y=e.y,this._z=e.z,this._w=e.w,this._onChangeCallback(),this}setFromEuler(e,t=!0){const n=e._x,r=e._y,s=e._z,o=e._order,a=Math.cos,l=Math.sin,u=a(n/2),c=a(r/2),h=a(s/2),d=l(n/2),m=l(r/2),_=l(s/2);switch(o){case"XYZ":this._x=d*c*h+u*m*_,this._y=u*m*h-d*c*_,this._z=u*c*_+d*m*h,this._w=u*c*h-d*m*_;break;case"YXZ":this._x=d*c*h+u*m*_,this._y=u*m*h-d*c*_,this._z=u*c*_-d*m*h,this._w=u*c*h+d*m*_;break;case"ZXY":this._x=d*c*h-u*m*_,this._y=u*m*h+d*c*_,this._z=u*c*_+d*m*h,this._w=u*c*h-d*m*_;break;case"ZYX":this._x=d*c*h-u*m*_,this._y=u*m*h+d*c*_,this._z=u*c*_-d*m*h,this._w=u*c*h+d*m*_;break;case"YZX":this._x=d*c*h+u*m*_,this._y=u*m*h+d*c*_,this._z=u*c*_-d*m*h,this._w=u*c*h-d*m*_;break;case"XZY":this._x=d*c*h-u*m*_,this._y=u*m*h-d*c*_,this._z=u*c*_+d*m*h,this._w=u*c*h+d*m*_;break;default:console.warn("THREE.Quaternion: .setFromEuler() encountered an unknown order: "+o)}return t===!0&&this._onChangeCallback(),this}setFromAxisAngle(e,t){const n=t/2,r=Math.sin(n);return this._x=e.x*r,this._y=e.y*r,this._z=e.z*r,this._w=Math.cos(n),this._onChangeCallback(),this}setFromRotationMatrix(e){const t=e.elements,n=t[0],r=t[4],s=t[8],o=t[1],a=t[5],l=t[9],u=t[2],c=t[6],h=t[10],d=n+a+h;if(d>0){const m=.5/Math.sqrt(d+1);this._w=.25/m,this._x=(c-l)*m,this._y=(s-u)*m,this._z=(o-r)*m}else if(n>a&&n>h){const m=2*Math.sqrt(1+n-a-h);this._w=(c-l)/m,this._x=.25*m,this._y=(r+o)/m,this._z=(s+u)/m}else if(a>h){const m=2*Math.sqrt(1+a-n-h);this._w=(s-u)/m,this._x=(r+o)/m,this._y=.25*m,this._z=(l+c)/m}else{const m=2*Math.sqrt(1+h-n-a);this._w=(o-r)/m,this._x=(s+u)/m,this._y=(l+c)/m,this._z=.25*m}return this._onChangeCallback(),this}setFromUnitVectors(e,t){let n=e.dot(t)+1;return n<Number.EPSILON?(n=0,Math.abs(e.x)>Math.abs(e.z)?(this._x=-e.y,this._y=e.x,this._z=0,this._w=n):(this._x=0,this._y=-e.z,this._z=e.y,this._w=n)):(this._x=e.y*t.z-e.z*t.y,this._y=e.z*t.x-e.x*t.z,this._z=e.x*t.y-e.y*t.x,this._w=n),this.normalize()}angleTo(e){return 2*Math.acos(Math.abs(Je(this.dot(e),-1,1)))}rotateTowards(e,t){const n=this.angleTo(e);if(n===0)return this;const r=Math.min(1,t/n);return this.slerp(e,r),this}identity(){return this.set(0,0,0,1)}invert(){return this.conjugate()}conjugate(){return this._x*=-1,this._y*=-1,this._z*=-1,this._onChangeCallback(),this}dot(e){return this._x*e._x+this._y*e._y+this._z*e._z+this._w*e._w}lengthSq(){return this._x*this._x+this._y*this._y+this._z*this._z+this._w*this._w}length(){return Math.sqrt(this._x*this._x+this._y*this._y+this._z*this._z+this._w*this._w)}normalize(){let e=this.length();return e===0?(this._x=0,this._y=0,this._z=0,this._w=1):(e=1/e,this._x=this._x*e,this._y=this._y*e,this._z=this._z*e,this._w=this._w*e),this._onChangeCallback(),this}multiply(e){return this.multiplyQuaternions(this,e)}premultiply(e){return this.multiplyQuaternions(e,this)}multiplyQuaternions(e,t){const n=e._x,r=e._y,s=e._z,o=e._w,a=t._x,l=t._y,u=t._z,c=t._w;return this._x=n*c+o*a+r*u-s*l,this._y=r*c+o*l+s*a-n*u,this._z=s*c+o*u+n*l-r*a,this._w=o*c-n*a-r*l-s*u,this._onChangeCallback(),this}slerp(e,t){if(t===0)return this;if(t===1)return this.copy(e);const n=this._x,r=this._y,s=this._z,o=this._w;let a=o*e._w+n*e._x+r*e._y+s*e._z;if(a<0?(this._w=-e._w,this._x=-e._x,this._y=-e._y,this._z=-e._z,a=-a):this.copy(e),a>=1)return this._w=o,this._x=n,this._y=r,this._z=s,this;const l=1-a*a;if(l<=Number.EPSILON){const m=1-t;return this._w=m*o+t*this._w,this._x=m*n+t*this._x,this._y=m*r+t*this._y,this._z=m*s+t*this._z,this.normalize(),this}const u=Math.sqrt(l),c=Math.atan2(u,a),h=Math.sin((1-t)*c)/u,d=Math.sin(t*c)/u;return this._w=o*h+this._w*d,this._x=n*h+this._x*d,this._y=r*h+this._y*d,this._z=s*h+this._z*d,this._onChangeCallback(),this}slerpQuaternions(e,t,n){return this.copy(e).slerp(t,n)}random(){const e=2*Math.PI*Math.random(),t=2*Math.PI*Math.random(),n=Math.random(),r=Math.sqrt(1-n),s=Math.sqrt(n);return this.set(r*Math.sin(e),r*Math.cos(e),s*Math.sin(t),s*Math.cos(t))}equals(e){return e._x===this._x&&e._y===this._y&&e._z===this._z&&e._w===this._w}fromArray(e,t=0){return this._x=e[t],this._y=e[t+1],this._z=e[t+2],this._w=e[t+3],this._onChangeCallback(),this}toArray(e=[],t=0){return e[t]=this._x,e[t+1]=this._y,e[t+2]=this._z,e[t+3]=this._w,e}fromBufferAttribute(e,t){return this._x=e.getX(t),this._y=e.getY(t),this._z=e.getZ(t),this._w=e.getW(t),this._onChangeCallback(),this}toJSON(){return this.toArray()}_onChange(e){return this._onChangeCallback=e,this}_onChangeCallback(){}*[Symbol.iterator](){yield this._x,yield this._y,yield this._z,yield this._w}}class X{constructor(e=0,t=0,n=0){X.prototype.isVector3=!0,this.x=e,this.y=t,this.z=n}set(e,t,n){return n===void 0&&(n=this.z),this.x=e,this.y=t,this.z=n,this}setScalar(e){return this.x=e,this.y=e,this.z=e,this}setX(e){return this.x=e,this}setY(e){return this.y=e,this}setZ(e){return this.z=e,this}setComponent(e,t){switch(e){case 0:this.x=t;break;case 1:this.y=t;break;case 2:this.z=t;break;default:throw new Error("index is out of range: "+e)}return this}getComponent(e){switch(e){case 0:return this.x;case 1:return this.y;case 2:return this.z;default:throw new Error("index is out of range: "+e)}}clone(){return new this.constructor(this.x,this.y,this.z)}copy(e){return this.x=e.x,this.y=e.y,this.z=e.z,this}add(e){return this.x+=e.x,this.y+=e.y,this.z+=e.z,this}addScalar(e){return this.x+=e,this.y+=e,this.z+=e,this}addVectors(e,t){return this.x=e.x+t.x,this.y=e.y+t.y,this.z=e.z+t.z,this}addScaledVector(e,t){return this.x+=e.x*t,this.y+=e.y*t,this.z+=e.z*t,this}sub(e){return this.x-=e.x,this.y-=e.y,this.z-=e.z,this}subScalar(e){return this.x-=e,this.y-=e,this.z-=e,this}subVectors(e,t){return this.x=e.x-t.x,this.y=e.y-t.y,this.z=e.z-t.z,this}multiply(e){return this.x*=e.x,this.y*=e.y,this.z*=e.z,this}multiplyScalar(e){return this.x*=e,this.y*=e,this.z*=e,this}multiplyVectors(e,t){return this.x=e.x*t.x,this.y=e.y*t.y,this.z=e.z*t.z,this}applyEuler(e){return this.applyQuaternion(fa.setFromEuler(e))}applyAxisAngle(e,t){return this.applyQuaternion(fa.setFromAxisAngle(e,t))}applyMatrix3(e){const t=this.x,n=this.y,r=this.z,s=e.elements;return this.x=s[0]*t+s[3]*n+s[6]*r,this.y=s[1]*t+s[4]*n+s[7]*r,this.z=s[2]*t+s[5]*n+s[8]*r,this}applyNormalMatrix(e){return this.applyMatrix3(e).normalize()}applyMatrix4(e){const t=this.x,n=this.y,r=this.z,s=e.elements,o=1/(s[3]*t+s[7]*n+s[11]*r+s[15]);return this.x=(s[0]*t+s[4]*n+s[8]*r+s[12])*o,this.y=(s[1]*t+s[5]*n+s[9]*r+s[13])*o,this.z=(s[2]*t+s[6]*n+s[10]*r+s[14])*o,this}applyQuaternion(e){const t=this.x,n=this.y,r=this.z,s=e.x,o=e.y,a=e.z,l=e.w,u=2*(o*r-a*n),c=2*(a*t-s*r),h=2*(s*n-o*t);return this.x=t+l*u+o*h-a*c,this.y=n+l*c+a*u-s*h,this.z=r+l*h+s*c-o*u,this}project(e){return this.applyMatrix4(e.matrixWorldInverse).applyMatrix4(e.projectionMatrix)}unproject(e){return this.applyMatrix4(e.projectionMatrixInverse).applyMatrix4(e.matrixWorld)}transformDirection(e){const t=this.x,n=this.y,r=this.z,s=e.elements;return this.x=s[0]*t+s[4]*n+s[8]*r,this.y=s[1]*t+s[5]*n+s[9]*r,this.z=s[2]*t+s[6]*n+s[10]*r,this.normalize()}divide(e){return this.x/=e.x,this.y/=e.y,this.z/=e.z,this}divideScalar(e){return this.multiplyScalar(1/e)}min(e){return this.x=Math.min(this.x,e.x),this.y=Math.min(this.y,e.y),this.z=Math.min(this.z,e.z),this}max(e){return this.x=Math.max(this.x,e.x),this.y=Math.max(this.y,e.y),this.z=Math.max(this.z,e.z),this}clamp(e,t){return this.x=Je(this.x,e.x,t.x),this.y=Je(this.y,e.y,t.y),this.z=Je(this.z,e.z,t.z),this}clampScalar(e,t){return this.x=Je(this.x,e,t),this.y=Je(this.y,e,t),this.z=Je(this.z,e,t),this}clampLength(e,t){const n=this.length();return this.divideScalar(n||1).multiplyScalar(Je(n,e,t))}floor(){return this.x=Math.floor(this.x),this.y=Math.floor(this.y),this.z=Math.floor(this.z),this}ceil(){return this.x=Math.ceil(this.x),this.y=Math.ceil(this.y),this.z=Math.ceil(this.z),this}round(){return this.x=Math.round(this.x),this.y=Math.round(this.y),this.z=Math.round(this.z),this}roundToZero(){return this.x=Math.trunc(this.x),this.y=Math.trunc(this.y),this.z=Math.trunc(this.z),this}negate(){return this.x=-this.x,this.y=-this.y,this.z=-this.z,this}dot(e){return this.x*e.x+this.y*e.y+this.z*e.z}lengthSq(){return this.x*this.x+this.y*this.y+this.z*this.z}length(){return Math.sqrt(this.x*this.x+this.y*this.y+this.z*this.z)}manhattanLength(){return Math.abs(this.x)+Math.abs(this.y)+Math.abs(this.z)}normalize(){return this.divideScalar(this.length()||1)}setLength(e){return this.normalize().multiplyScalar(e)}lerp(e,t){return this.x+=(e.x-this.x)*t,this.y+=(e.y-this.y)*t,this.z+=(e.z-this.z)*t,this}lerpVectors(e,t,n){return this.x=e.x+(t.x-e.x)*n,this.y=e.y+(t.y-e.y)*n,this.z=e.z+(t.z-e.z)*n,this}cross(e){return this.crossVectors(this,e)}crossVectors(e,t){const n=e.x,r=e.y,s=e.z,o=t.x,a=t.y,l=t.z;return this.x=r*l-s*a,this.y=s*o-n*l,this.z=n*a-r*o,this}projectOnVector(e){const t=e.lengthSq();if(t===0)return this.set(0,0,0);const n=e.dot(this)/t;return this.copy(e).multiplyScalar(n)}projectOnPlane(e){return Ss.copy(this).projectOnVector(e),this.sub(Ss)}reflect(e){return this.sub(Ss.copy(e).multiplyScalar(2*this.dot(e)))}angleTo(e){const t=Math.sqrt(this.lengthSq()*e.lengthSq());if(t===0)return Math.PI/2;const n=this.dot(e)/t;return Math.acos(Je(n,-1,1))}distanceTo(e){return Math.sqrt(this.distanceToSquared(e))}distanceToSquared(e){const t=this.x-e.x,n=this.y-e.y,r=this.z-e.z;return t*t+n*n+r*r}manhattanDistanceTo(e){return Math.abs(this.x-e.x)+Math.abs(this.y-e.y)+Math.abs(this.z-e.z)}setFromSpherical(e){return this.setFromSphericalCoords(e.radius,e.phi,e.theta)}setFromSphericalCoords(e,t,n){const r=Math.sin(t)*e;return this.x=r*Math.sin(n),this.y=Math.cos(t)*e,this.z=r*Math.cos(n),this}setFromCylindrical(e){return this.setFromCylindricalCoords(e.radius,e.theta,e.y)}setFromCylindricalCoords(e,t,n){return this.x=e*Math.sin(t),this.y=n,this.z=e*Math.cos(t),this}setFromMatrixPosition(e){const t=e.elements;return this.x=t[12],this.y=t[13],this.z=t[14],this}setFromMatrixScale(e){const t=this.setFromMatrixColumn(e,0).length(),n=this.setFromMatrixColumn(e,1).length(),r=this.setFromMatrixColumn(e,2).length();return this.x=t,this.y=n,this.z=r,this}setFromMatrixColumn(e,t){return this.fromArray(e.elements,t*4)}setFromMatrix3Column(e,t){return this.fromArray(e.elements,t*3)}setFromEuler(e){return this.x=e._x,this.y=e._y,this.z=e._z,this}setFromColor(e){return this.x=e.r,this.y=e.g,this.z=e.b,this}equals(e){return e.x===this.x&&e.y===this.y&&e.z===this.z}fromArray(e,t=0){return this.x=e[t],this.y=e[t+1],this.z=e[t+2],this}toArray(e=[],t=0){return e[t]=this.x,e[t+1]=this.y,e[t+2]=this.z,e}fromBufferAttribute(e,t){return this.x=e.getX(t),this.y=e.getY(t),this.z=e.getZ(t),this}random(){return this.x=Math.random(),this.y=Math.random(),this.z=Math.random(),this}randomDirection(){const e=Math.random()*Math.PI*2,t=Math.random()*2-1,n=Math.sqrt(1-t*t);return this.x=n*Math.cos(e),this.y=t,this.z=n*Math.sin(e),this}*[Symbol.iterator](){yield this.x,yield this.y,yield this.z}}const Ss=new X,fa=new vr;class Zn{constructor(e=new X(1/0,1/0,1/0),t=new X(-1/0,-1/0,-1/0)){this.isBox3=!0,this.min=e,this.max=t}set(e,t){return this.min.copy(e),this.max.copy(t),this}setFromArray(e){this.makeEmpty();for(let t=0,n=e.length;t<n;t+=3)this.expandByPoint(hn.fromArray(e,t));return this}setFromBufferAttribute(e){this.makeEmpty();for(let t=0,n=e.count;t<n;t++)this.expandByPoint(hn.fromBufferAttribute(e,t));return this}setFromPoints(e){this.makeEmpty();for(let t=0,n=e.length;t<n;t++)this.expandByPoint(e[t]);return this}setFromCenterAndSize(e,t){const n=hn.copy(t).multiplyScalar(.5);return this.min.copy(e).sub(n),this.max.copy(e).add(n),this}setFromObject(e,t=!1){return this.makeEmpty(),this.expandByObject(e,t)}clone(){return new this.constructor().copy(this)}copy(e){return this.min.copy(e.min),this.max.copy(e.max),this}makeEmpty(){return this.min.x=this.min.y=this.min.z=1/0,this.max.x=this.max.y=this.max.z=-1/0,this}isEmpty(){return this.max.x<this.min.x||this.max.y<this.min.y||this.max.z<this.min.z}getCenter(e){return this.isEmpty()?e.set(0,0,0):e.addVectors(this.min,this.max).multiplyScalar(.5)}getSize(e){return this.isEmpty()?e.set(0,0,0):e.subVectors(this.max,this.min)}expandByPoint(e){return this.min.min(e),this.max.max(e),this}expandByVector(e){return this.min.sub(e),this.max.add(e),this}expandByScalar(e){return this.min.addScalar(-e),this.max.addScalar(e),this}expandByObject(e,t=!1){e.updateWorldMatrix(!1,!1);const n=e.geometry;if(n!==void 0){const s=n.getAttribute("position");if(t===!0&&s!==void 0&&e.isInstancedMesh!==!0)for(let o=0,a=s.count;o<a;o++)e.isMesh===!0?e.getVertexPosition(o,hn):hn.fromBufferAttribute(s,o),hn.applyMatrix4(e.matrixWorld),this.expandByPoint(hn);else e.boundingBox!==void 0?(e.boundingBox===null&&e.computeBoundingBox(),Sr.copy(e.boundingBox)):(n.boundingBox===null&&n.computeBoundingBox(),Sr.copy(n.boundingBox)),Sr.applyMatrix4(e.matrixWorld),this.union(Sr)}const r=e.children;for(let s=0,o=r.length;s<o;s++)this.expandByObject(r[s],t);return this}containsPoint(e){return e.x>=this.min.x&&e.x<=this.max.x&&e.y>=this.min.y&&e.y<=this.max.y&&e.z>=this.min.z&&e.z<=this.max.z}containsBox(e){return this.min.x<=e.min.x&&e.max.x<=this.max.x&&this.min.y<=e.min.y&&e.max.y<=this.max.y&&this.min.z<=e.min.z&&e.max.z<=this.max.z}getParameter(e,t){return t.set((e.x-this.min.x)/(this.max.x-this.min.x),(e.y-this.min.y)/(this.max.y-this.min.y),(e.z-this.min.z)/(this.max.z-this.min.z))}intersectsBox(e){return e.max.x>=this.min.x&&e.min.x<=this.max.x&&e.max.y>=this.min.y&&e.min.y<=this.max.y&&e.max.z>=this.min.z&&e.min.z<=this.max.z}intersectsSphere(e){return this.clampPoint(e.center,hn),hn.distanceToSquared(e.center)<=e.radius*e.radius}intersectsPlane(e){let t,n;return e.normal.x>0?(t=e.normal.x*this.min.x,n=e.normal.x*this.max.x):(t=e.normal.x*this.max.x,n=e.normal.x*this.min.x),e.normal.y>0?(t+=e.normal.y*this.min.y,n+=e.normal.y*this.max.y):(t+=e.normal.y*this.max.y,n+=e.normal.y*this.min.y),e.normal.z>0?(t+=e.normal.z*this.min.z,n+=e.normal.z*this.max.z):(t+=e.normal.z*this.max.z,n+=e.normal.z*this.min.z),t<=-e.constant&&n>=-e.constant}intersectsTriangle(e){if(this.isEmpty())return!1;this.getCenter(tr),yr.subVectors(this.max,tr),_i.subVectors(e.a,tr),xi.subVectors(e.b,tr),Mi.subVectors(e.c,tr),zn.subVectors(xi,_i),Hn.subVectors(Mi,xi),Qn.subVectors(_i,Mi);let t=[0,-zn.z,zn.y,0,-Hn.z,Hn.y,0,-Qn.z,Qn.y,zn.z,0,-zn.x,Hn.z,0,-Hn.x,Qn.z,0,-Qn.x,-zn.y,zn.x,0,-Hn.y,Hn.x,0,-Qn.y,Qn.x,0];return!ys(t,_i,xi,Mi,yr)||(t=[1,0,0,0,1,0,0,0,1],!ys(t,_i,xi,Mi,yr))?!1:(Er.crossVectors(zn,Hn),t=[Er.x,Er.y,Er.z],ys(t,_i,xi,Mi,yr))}clampPoint(e,t){return t.copy(e).clamp(this.min,this.max)}distanceToPoint(e){return this.clampPoint(e,hn).distanceTo(e)}getBoundingSphere(e){return this.isEmpty()?e.makeEmpty():(this.getCenter(e.center),e.radius=this.getSize(hn).length()*.5),e}intersect(e){return this.min.max(e.min),this.max.min(e.max),this.isEmpty()&&this.makeEmpty(),this}union(e){return this.min.min(e.min),this.max.max(e.max),this}applyMatrix4(e){return this.isEmpty()?this:(bn[0].set(this.min.x,this.min.y,this.min.z).applyMatrix4(e),bn[1].set(this.min.x,this.min.y,this.max.z).applyMatrix4(e),bn[2].set(this.min.x,this.max.y,this.min.z).applyMatrix4(e),bn[3].set(this.min.x,this.max.y,this.max.z).applyMatrix4(e),bn[4].set(this.max.x,this.min.y,this.min.z).applyMatrix4(e),bn[5].set(this.max.x,this.min.y,this.max.z).applyMatrix4(e),bn[6].set(this.max.x,this.max.y,this.min.z).applyMatrix4(e),bn[7].set(this.max.x,this.max.y,this.max.z).applyMatrix4(e),this.setFromPoints(bn),this)}translate(e){return this.min.add(e),this.max.add(e),this}equals(e){return e.min.equals(this.min)&&e.max.equals(this.max)}}const bn=[new X,new X,new X,new X,new X,new X,new X,new X],hn=new X,Sr=new Zn,_i=new X,xi=new X,Mi=new X,zn=new X,Hn=new X,Qn=new X,tr=new X,yr=new X,Er=new X,ei=new X;function ys(i,e,t,n,r){for(let s=0,o=i.length-3;s<=o;s+=3){ei.fromArray(i,s);const a=r.x*Math.abs(ei.x)+r.y*Math.abs(ei.y)+r.z*Math.abs(ei.z),l=e.dot(ei),u=t.dot(ei),c=n.dot(ei);if(Math.max(-Math.max(l,u,c),Math.min(l,u,c))>a)return!1}return!0}const Ou=new Zn,nr=new X,Es=new X;class Yi{constructor(e=new X,t=-1){this.isSphere=!0,this.center=e,this.radius=t}set(e,t){return this.center.copy(e),this.radius=t,this}setFromPoints(e,t){const n=this.center;t!==void 0?n.copy(t):Ou.setFromPoints(e).getCenter(n);let r=0;for(let s=0,o=e.length;s<o;s++)r=Math.max(r,n.distanceToSquared(e[s]));return this.radius=Math.sqrt(r),this}copy(e){return this.center.copy(e.center),this.radius=e.radius,this}isEmpty(){return this.radius<0}makeEmpty(){return this.center.set(0,0,0),this.radius=-1,this}containsPoint(e){return e.distanceToSquared(this.center)<=this.radius*this.radius}distanceToPoint(e){return e.distanceTo(this.center)-this.radius}intersectsSphere(e){const t=this.radius+e.radius;return e.center.distanceToSquared(this.center)<=t*t}intersectsBox(e){return e.intersectsSphere(this)}intersectsPlane(e){return Math.abs(e.distanceToPoint(this.center))<=this.radius}clampPoint(e,t){const n=this.center.distanceToSquared(e);return t.copy(e),n>this.radius*this.radius&&(t.sub(this.center).normalize(),t.multiplyScalar(this.radius).add(this.center)),t}getBoundingBox(e){return this.isEmpty()?(e.makeEmpty(),e):(e.set(this.center,this.center),e.expandByScalar(this.radius),e)}applyMatrix4(e){return this.center.applyMatrix4(e),this.radius=this.radius*e.getMaxScaleOnAxis(),this}translate(e){return this.center.add(e),this}expandByPoint(e){if(this.isEmpty())return this.center.copy(e),this.radius=0,this;nr.subVectors(e,this.center);const t=nr.lengthSq();if(t>this.radius*this.radius){const n=Math.sqrt(t),r=(n-this.radius)*.5;this.center.addScaledVector(nr,r/n),this.radius+=r}return this}union(e){return e.isEmpty()?this:this.isEmpty()?(this.copy(e),this):(this.center.equals(e.center)===!0?this.radius=Math.max(this.radius,e.radius):(Es.subVectors(e.center,this.center).setLength(e.radius),this.expandByPoint(nr.copy(e.center).add(Es)),this.expandByPoint(nr.copy(e.center).sub(Es))),this)}equals(e){return e.center.equals(this.center)&&e.radius===this.radius}clone(){return new this.constructor().copy(this)}}const An=new X,ws=new X,wr=new X,Gn=new X,Ts=new X,Tr=new X,bs=new X;class Bu{constructor(e=new X,t=new X(0,0,-1)){this.origin=e,this.direction=t}set(e,t){return this.origin.copy(e),this.direction.copy(t),this}copy(e){return this.origin.copy(e.origin),this.direction.copy(e.direction),this}at(e,t){return t.copy(this.origin).addScaledVector(this.direction,e)}lookAt(e){return this.direction.copy(e).sub(this.origin).normalize(),this}recast(e){return this.origin.copy(this.at(e,An)),this}closestPointToPoint(e,t){t.subVectors(e,this.origin);const n=t.dot(this.direction);return n<0?t.copy(this.origin):t.copy(this.origin).addScaledVector(this.direction,n)}distanceToPoint(e){return Math.sqrt(this.distanceSqToPoint(e))}distanceSqToPoint(e){const t=An.subVectors(e,this.origin).dot(this.direction);return t<0?this.origin.distanceToSquared(e):(An.copy(this.origin).addScaledVector(this.direction,t),An.distanceToSquared(e))}distanceSqToSegment(e,t,n,r){ws.copy(e).add(t).multiplyScalar(.5),wr.copy(t).sub(e).normalize(),Gn.copy(this.origin).sub(ws);const s=e.distanceTo(t)*.5,o=-this.direction.dot(wr),a=Gn.dot(this.direction),l=-Gn.dot(wr),u=Gn.lengthSq(),c=Math.abs(1-o*o);let h,d,m,_;if(c>0)if(h=o*l-a,d=o*a-l,_=s*c,h>=0)if(d>=-_)if(d<=_){const M=1/c;h*=M,d*=M,m=h*(h+o*d+2*a)+d*(o*h+d+2*l)+u}else d=s,h=Math.max(0,-(o*d+a)),m=-h*h+d*(d+2*l)+u;else d=-s,h=Math.max(0,-(o*d+a)),m=-h*h+d*(d+2*l)+u;else d<=-_?(h=Math.max(0,-(-o*s+a)),d=h>0?-s:Math.min(Math.max(-s,-l),s),m=-h*h+d*(d+2*l)+u):d<=_?(h=0,d=Math.min(Math.max(-s,-l),s),m=d*(d+2*l)+u):(h=Math.max(0,-(o*s+a)),d=h>0?s:Math.min(Math.max(-s,-l),s),m=-h*h+d*(d+2*l)+u);else d=o>0?-s:s,h=Math.max(0,-(o*d+a)),m=-h*h+d*(d+2*l)+u;return n&&n.copy(this.origin).addScaledVector(this.direction,h),r&&r.copy(ws).addScaledVector(wr,d),m}intersectSphere(e,t){An.subVectors(e.center,this.origin);const n=An.dot(this.direction),r=An.dot(An)-n*n,s=e.radius*e.radius;if(r>s)return null;const o=Math.sqrt(s-r),a=n-o,l=n+o;return l<0?null:a<0?this.at(l,t):this.at(a,t)}intersectsSphere(e){return this.distanceSqToPoint(e.center)<=e.radius*e.radius}distanceToPlane(e){const t=e.normal.dot(this.direction);if(t===0)return e.distanceToPoint(this.origin)===0?0:null;const n=-(this.origin.dot(e.normal)+e.constant)/t;return n>=0?n:null}intersectPlane(e,t){const n=this.distanceToPlane(e);return n===null?null:this.at(n,t)}intersectsPlane(e){const t=e.distanceToPoint(this.origin);return t===0||e.normal.dot(this.direction)*t<0}intersectBox(e,t){let n,r,s,o,a,l;const u=1/this.direction.x,c=1/this.direction.y,h=1/this.direction.z,d=this.origin;return u>=0?(n=(e.min.x-d.x)*u,r=(e.max.x-d.x)*u):(n=(e.max.x-d.x)*u,r=(e.min.x-d.x)*u),c>=0?(s=(e.min.y-d.y)*c,o=(e.max.y-d.y)*c):(s=(e.max.y-d.y)*c,o=(e.min.y-d.y)*c),n>o||s>r||((s>n||isNaN(n))&&(n=s),(o<r||isNaN(r))&&(r=o),h>=0?(a=(e.min.z-d.z)*h,l=(e.max.z-d.z)*h):(a=(e.max.z-d.z)*h,l=(e.min.z-d.z)*h),n>l||a>r)||((a>n||n!==n)&&(n=a),(l<r||r!==r)&&(r=l),r<0)?null:this.at(n>=0?n:r,t)}intersectsBox(e){return this.intersectBox(e,An)!==null}intersectTriangle(e,t,n,r,s){Ts.subVectors(t,e),Tr.subVectors(n,e),bs.crossVectors(Ts,Tr);let o=this.direction.dot(bs),a;if(o>0){if(r)return null;a=1}else if(o<0)a=-1,o=-o;else return null;Gn.subVectors(this.origin,e);const l=a*this.direction.dot(Tr.crossVectors(Gn,Tr));if(l<0)return null;const u=a*this.direction.dot(Ts.cross(Gn));if(u<0||l+u>o)return null;const c=-a*Gn.dot(bs);return c<0?null:this.at(c/o,s)}applyMatrix4(e){return this.origin.applyMatrix4(e),this.direction.transformDirection(e),this}equals(e){return e.origin.equals(this.origin)&&e.direction.equals(this.direction)}clone(){return new this.constructor().copy(this)}}class je{constructor(e,t,n,r,s,o,a,l,u,c,h,d,m,_,M,p){je.prototype.isMatrix4=!0,this.elements=[1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1],e!==void 0&&this.set(e,t,n,r,s,o,a,l,u,c,h,d,m,_,M,p)}set(e,t,n,r,s,o,a,l,u,c,h,d,m,_,M,p){const f=this.elements;return f[0]=e,f[4]=t,f[8]=n,f[12]=r,f[1]=s,f[5]=o,f[9]=a,f[13]=l,f[2]=u,f[6]=c,f[10]=h,f[14]=d,f[3]=m,f[7]=_,f[11]=M,f[15]=p,this}identity(){return this.set(1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1),this}clone(){return new je().fromArray(this.elements)}copy(e){const t=this.elements,n=e.elements;return t[0]=n[0],t[1]=n[1],t[2]=n[2],t[3]=n[3],t[4]=n[4],t[5]=n[5],t[6]=n[6],t[7]=n[7],t[8]=n[8],t[9]=n[9],t[10]=n[10],t[11]=n[11],t[12]=n[12],t[13]=n[13],t[14]=n[14],t[15]=n[15],this}copyPosition(e){const t=this.elements,n=e.elements;return t[12]=n[12],t[13]=n[13],t[14]=n[14],this}setFromMatrix3(e){const t=e.elements;return this.set(t[0],t[3],t[6],0,t[1],t[4],t[7],0,t[2],t[5],t[8],0,0,0,0,1),this}extractBasis(e,t,n){return e.setFromMatrixColumn(this,0),t.setFromMatrixColumn(this,1),n.setFromMatrixColumn(this,2),this}makeBasis(e,t,n){return this.set(e.x,t.x,n.x,0,e.y,t.y,n.y,0,e.z,t.z,n.z,0,0,0,0,1),this}extractRotation(e){const t=this.elements,n=e.elements,r=1/Si.setFromMatrixColumn(e,0).length(),s=1/Si.setFromMatrixColumn(e,1).length(),o=1/Si.setFromMatrixColumn(e,2).length();return t[0]=n[0]*r,t[1]=n[1]*r,t[2]=n[2]*r,t[3]=0,t[4]=n[4]*s,t[5]=n[5]*s,t[6]=n[6]*s,t[7]=0,t[8]=n[8]*o,t[9]=n[9]*o,t[10]=n[10]*o,t[11]=0,t[12]=0,t[13]=0,t[14]=0,t[15]=1,this}makeRotationFromEuler(e){const t=this.elements,n=e.x,r=e.y,s=e.z,o=Math.cos(n),a=Math.sin(n),l=Math.cos(r),u=Math.sin(r),c=Math.cos(s),h=Math.sin(s);if(e.order==="XYZ"){const d=o*c,m=o*h,_=a*c,M=a*h;t[0]=l*c,t[4]=-l*h,t[8]=u,t[1]=m+_*u,t[5]=d-M*u,t[9]=-a*l,t[2]=M-d*u,t[6]=_+m*u,t[10]=o*l}else if(e.order==="YXZ"){const d=l*c,m=l*h,_=u*c,M=u*h;t[0]=d+M*a,t[4]=_*a-m,t[8]=o*u,t[1]=o*h,t[5]=o*c,t[9]=-a,t[2]=m*a-_,t[6]=M+d*a,t[10]=o*l}else if(e.order==="ZXY"){const d=l*c,m=l*h,_=u*c,M=u*h;t[0]=d-M*a,t[4]=-o*h,t[8]=_+m*a,t[1]=m+_*a,t[5]=o*c,t[9]=M-d*a,t[2]=-o*u,t[6]=a,t[10]=o*l}else if(e.order==="ZYX"){const d=o*c,m=o*h,_=a*c,M=a*h;t[0]=l*c,t[4]=_*u-m,t[8]=d*u+M,t[1]=l*h,t[5]=M*u+d,t[9]=m*u-_,t[2]=-u,t[6]=a*l,t[10]=o*l}else if(e.order==="YZX"){const d=o*l,m=o*u,_=a*l,M=a*u;t[0]=l*c,t[4]=M-d*h,t[8]=_*h+m,t[1]=h,t[5]=o*c,t[9]=-a*c,t[2]=-u*c,t[6]=m*h+_,t[10]=d-M*h}else if(e.order==="XZY"){const d=o*l,m=o*u,_=a*l,M=a*u;t[0]=l*c,t[4]=-h,t[8]=u*c,t[1]=d*h+M,t[5]=o*c,t[9]=m*h-_,t[2]=_*h-m,t[6]=a*c,t[10]=M*h+d}return t[3]=0,t[7]=0,t[11]=0,t[12]=0,t[13]=0,t[14]=0,t[15]=1,this}makeRotationFromQuaternion(e){return this.compose(ku,e,zu)}lookAt(e,t,n){const r=this.elements;return Qt.subVectors(e,t),Qt.lengthSq()===0&&(Qt.z=1),Qt.normalize(),Vn.crossVectors(n,Qt),Vn.lengthSq()===0&&(Math.abs(n.z)===1?Qt.x+=1e-4:Qt.z+=1e-4,Qt.normalize(),Vn.crossVectors(n,Qt)),Vn.normalize(),br.crossVectors(Qt,Vn),r[0]=Vn.x,r[4]=br.x,r[8]=Qt.x,r[1]=Vn.y,r[5]=br.y,r[9]=Qt.y,r[2]=Vn.z,r[6]=br.z,r[10]=Qt.z,this}multiply(e){return this.multiplyMatrices(this,e)}premultiply(e){return this.multiplyMatrices(e,this)}multiplyMatrices(e,t){const n=e.elements,r=t.elements,s=this.elements,o=n[0],a=n[4],l=n[8],u=n[12],c=n[1],h=n[5],d=n[9],m=n[13],_=n[2],M=n[6],p=n[10],f=n[14],T=n[3],w=n[7],x=n[11],L=n[15],C=r[0],b=r[4],A=r[8],v=r[12],g=r[1],y=r[5],P=r[9],U=r[13],B=r[2],V=r[6],W=r[10],oe=r[14],D=r[3],N=r[7],$=r[11],Z=r[15];return s[0]=o*C+a*g+l*B+u*D,s[4]=o*b+a*y+l*V+u*N,s[8]=o*A+a*P+l*W+u*$,s[12]=o*v+a*U+l*oe+u*Z,s[1]=c*C+h*g+d*B+m*D,s[5]=c*b+h*y+d*V+m*N,s[9]=c*A+h*P+d*W+m*$,s[13]=c*v+h*U+d*oe+m*Z,s[2]=_*C+M*g+p*B+f*D,s[6]=_*b+M*y+p*V+f*N,s[10]=_*A+M*P+p*W+f*$,s[14]=_*v+M*U+p*oe+f*Z,s[3]=T*C+w*g+x*B+L*D,s[7]=T*b+w*y+x*V+L*N,s[11]=T*A+w*P+x*W+L*$,s[15]=T*v+w*U+x*oe+L*Z,this}multiplyScalar(e){const t=this.elements;return t[0]*=e,t[4]*=e,t[8]*=e,t[12]*=e,t[1]*=e,t[5]*=e,t[9]*=e,t[13]*=e,t[2]*=e,t[6]*=e,t[10]*=e,t[14]*=e,t[3]*=e,t[7]*=e,t[11]*=e,t[15]*=e,this}determinant(){const e=this.elements,t=e[0],n=e[4],r=e[8],s=e[12],o=e[1],a=e[5],l=e[9],u=e[13],c=e[2],h=e[6],d=e[10],m=e[14],_=e[3],M=e[7],p=e[11],f=e[15];return _*(+s*l*h-r*u*h-s*a*d+n*u*d+r*a*m-n*l*m)+M*(+t*l*m-t*u*d+s*o*d-r*o*m+r*u*c-s*l*c)+p*(+t*u*h-t*a*m-s*o*h+n*o*m+s*a*c-n*u*c)+f*(-r*a*c-t*l*h+t*a*d+r*o*h-n*o*d+n*l*c)}transpose(){const e=this.elements;let t;return t=e[1],e[1]=e[4],e[4]=t,t=e[2],e[2]=e[8],e[8]=t,t=e[6],e[6]=e[9],e[9]=t,t=e[3],e[3]=e[12],e[12]=t,t=e[7],e[7]=e[13],e[13]=t,t=e[11],e[11]=e[14],e[14]=t,this}setPosition(e,t,n){const r=this.elements;return e.isVector3?(r[12]=e.x,r[13]=e.y,r[14]=e.z):(r[12]=e,r[13]=t,r[14]=n),this}invert(){const e=this.elements,t=e[0],n=e[1],r=e[2],s=e[3],o=e[4],a=e[5],l=e[6],u=e[7],c=e[8],h=e[9],d=e[10],m=e[11],_=e[12],M=e[13],p=e[14],f=e[15],T=h*p*u-M*d*u+M*l*m-a*p*m-h*l*f+a*d*f,w=_*d*u-c*p*u-_*l*m+o*p*m+c*l*f-o*d*f,x=c*M*u-_*h*u+_*a*m-o*M*m-c*a*f+o*h*f,L=_*h*l-c*M*l-_*a*d+o*M*d+c*a*p-o*h*p,C=t*T+n*w+r*x+s*L;if(C===0)return this.set(0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0);const b=1/C;return e[0]=T*b,e[1]=(M*d*s-h*p*s-M*r*m+n*p*m+h*r*f-n*d*f)*b,e[2]=(a*p*s-M*l*s+M*r*u-n*p*u-a*r*f+n*l*f)*b,e[3]=(h*l*s-a*d*s-h*r*u+n*d*u+a*r*m-n*l*m)*b,e[4]=w*b,e[5]=(c*p*s-_*d*s+_*r*m-t*p*m-c*r*f+t*d*f)*b,e[6]=(_*l*s-o*p*s-_*r*u+t*p*u+o*r*f-t*l*f)*b,e[7]=(o*d*s-c*l*s+c*r*u-t*d*u-o*r*m+t*l*m)*b,e[8]=x*b,e[9]=(_*h*s-c*M*s-_*n*m+t*M*m+c*n*f-t*h*f)*b,e[10]=(o*M*s-_*a*s+_*n*u-t*M*u-o*n*f+t*a*f)*b,e[11]=(c*a*s-o*h*s-c*n*u+t*h*u+o*n*m-t*a*m)*b,e[12]=L*b,e[13]=(c*M*r-_*h*r+_*n*d-t*M*d-c*n*p+t*h*p)*b,e[14]=(_*a*r-o*M*r-_*n*l+t*M*l+o*n*p-t*a*p)*b,e[15]=(o*h*r-c*a*r+c*n*l-t*h*l-o*n*d+t*a*d)*b,this}scale(e){const t=this.elements,n=e.x,r=e.y,s=e.z;return t[0]*=n,t[4]*=r,t[8]*=s,t[1]*=n,t[5]*=r,t[9]*=s,t[2]*=n,t[6]*=r,t[10]*=s,t[3]*=n,t[7]*=r,t[11]*=s,this}getMaxScaleOnAxis(){const e=this.elements,t=e[0]*e[0]+e[1]*e[1]+e[2]*e[2],n=e[4]*e[4]+e[5]*e[5]+e[6]*e[6],r=e[8]*e[8]+e[9]*e[9]+e[10]*e[10];return Math.sqrt(Math.max(t,n,r))}makeTranslation(e,t,n){return e.isVector3?this.set(1,0,0,e.x,0,1,0,e.y,0,0,1,e.z,0,0,0,1):this.set(1,0,0,e,0,1,0,t,0,0,1,n,0,0,0,1),this}makeRotationX(e){const t=Math.cos(e),n=Math.sin(e);return this.set(1,0,0,0,0,t,-n,0,0,n,t,0,0,0,0,1),this}makeRotationY(e){const t=Math.cos(e),n=Math.sin(e);return this.set(t,0,n,0,0,1,0,0,-n,0,t,0,0,0,0,1),this}makeRotationZ(e){const t=Math.cos(e),n=Math.sin(e);return this.set(t,-n,0,0,n,t,0,0,0,0,1,0,0,0,0,1),this}makeRotationAxis(e,t){const n=Math.cos(t),r=Math.sin(t),s=1-n,o=e.x,a=e.y,l=e.z,u=s*o,c=s*a;return this.set(u*o+n,u*a-r*l,u*l+r*a,0,u*a+r*l,c*a+n,c*l-r*o,0,u*l-r*a,c*l+r*o,s*l*l+n,0,0,0,0,1),this}makeScale(e,t,n){return this.set(e,0,0,0,0,t,0,0,0,0,n,0,0,0,0,1),this}makeShear(e,t,n,r,s,o){return this.set(1,n,s,0,e,1,o,0,t,r,1,0,0,0,0,1),this}compose(e,t,n){const r=this.elements,s=t._x,o=t._y,a=t._z,l=t._w,u=s+s,c=o+o,h=a+a,d=s*u,m=s*c,_=s*h,M=o*c,p=o*h,f=a*h,T=l*u,w=l*c,x=l*h,L=n.x,C=n.y,b=n.z;return r[0]=(1-(M+f))*L,r[1]=(m+x)*L,r[2]=(_-w)*L,r[3]=0,r[4]=(m-x)*C,r[5]=(1-(d+f))*C,r[6]=(p+T)*C,r[7]=0,r[8]=(_+w)*b,r[9]=(p-T)*b,r[10]=(1-(d+M))*b,r[11]=0,r[12]=e.x,r[13]=e.y,r[14]=e.z,r[15]=1,this}decompose(e,t,n){const r=this.elements;let s=Si.set(r[0],r[1],r[2]).length();const o=Si.set(r[4],r[5],r[6]).length(),a=Si.set(r[8],r[9],r[10]).length();this.determinant()<0&&(s=-s),e.x=r[12],e.y=r[13],e.z=r[14],fn.copy(this);const u=1/s,c=1/o,h=1/a;return fn.elements[0]*=u,fn.elements[1]*=u,fn.elements[2]*=u,fn.elements[4]*=c,fn.elements[5]*=c,fn.elements[6]*=c,fn.elements[8]*=h,fn.elements[9]*=h,fn.elements[10]*=h,t.setFromRotationMatrix(fn),n.x=s,n.y=o,n.z=a,this}makePerspective(e,t,n,r,s,o,a=Un){const l=this.elements,u=2*s/(t-e),c=2*s/(n-r),h=(t+e)/(t-e),d=(n+r)/(n-r);let m,_;if(a===Un)m=-(o+s)/(o-s),_=-2*o*s/(o-s);else if(a===ss)m=-o/(o-s),_=-o*s/(o-s);else throw new Error("THREE.Matrix4.makePerspective(): Invalid coordinate system: "+a);return l[0]=u,l[4]=0,l[8]=h,l[12]=0,l[1]=0,l[5]=c,l[9]=d,l[13]=0,l[2]=0,l[6]=0,l[10]=m,l[14]=_,l[3]=0,l[7]=0,l[11]=-1,l[15]=0,this}makeOrthographic(e,t,n,r,s,o,a=Un){const l=this.elements,u=1/(t-e),c=1/(n-r),h=1/(o-s),d=(t+e)*u,m=(n+r)*c;let _,M;if(a===Un)_=(o+s)*h,M=-2*h;else if(a===ss)_=s*h,M=-1*h;else throw new Error("THREE.Matrix4.makeOrthographic(): Invalid coordinate system: "+a);return l[0]=2*u,l[4]=0,l[8]=0,l[12]=-d,l[1]=0,l[5]=2*c,l[9]=0,l[13]=-m,l[2]=0,l[6]=0,l[10]=M,l[14]=-_,l[3]=0,l[7]=0,l[11]=0,l[15]=1,this}equals(e){const t=this.elements,n=e.elements;for(let r=0;r<16;r++)if(t[r]!==n[r])return!1;return!0}fromArray(e,t=0){for(let n=0;n<16;n++)this.elements[n]=e[n+t];return this}toArray(e=[],t=0){const n=this.elements;return e[t]=n[0],e[t+1]=n[1],e[t+2]=n[2],e[t+3]=n[3],e[t+4]=n[4],e[t+5]=n[5],e[t+6]=n[6],e[t+7]=n[7],e[t+8]=n[8],e[t+9]=n[9],e[t+10]=n[10],e[t+11]=n[11],e[t+12]=n[12],e[t+13]=n[13],e[t+14]=n[14],e[t+15]=n[15],e}}const Si=new X,fn=new je,ku=new X(0,0,0),zu=new X(1,1,1),Vn=new X,br=new X,Qt=new X,da=new je,pa=new vr;class yn{constructor(e=0,t=0,n=0,r=yn.DEFAULT_ORDER){this.isEuler=!0,this._x=e,this._y=t,this._z=n,this._order=r}get x(){return this._x}set x(e){this._x=e,this._onChangeCallback()}get y(){return this._y}set y(e){this._y=e,this._onChangeCallback()}get z(){return this._z}set z(e){this._z=e,this._onChangeCallback()}get order(){return this._order}set order(e){this._order=e,this._onChangeCallback()}set(e,t,n,r=this._order){return this._x=e,this._y=t,this._z=n,this._order=r,this._onChangeCallback(),this}clone(){return new this.constructor(this._x,this._y,this._z,this._order)}copy(e){return this._x=e._x,this._y=e._y,this._z=e._z,this._order=e._order,this._onChangeCallback(),this}setFromRotationMatrix(e,t=this._order,n=!0){const r=e.elements,s=r[0],o=r[4],a=r[8],l=r[1],u=r[5],c=r[9],h=r[2],d=r[6],m=r[10];switch(t){case"XYZ":this._y=Math.asin(Je(a,-1,1)),Math.abs(a)<.9999999?(this._x=Math.atan2(-c,m),this._z=Math.atan2(-o,s)):(this._x=Math.atan2(d,u),this._z=0);break;case"YXZ":this._x=Math.asin(-Je(c,-1,1)),Math.abs(c)<.9999999?(this._y=Math.atan2(a,m),this._z=Math.atan2(l,u)):(this._y=Math.atan2(-h,s),this._z=0);break;case"ZXY":this._x=Math.asin(Je(d,-1,1)),Math.abs(d)<.9999999?(this._y=Math.atan2(-h,m),this._z=Math.atan2(-o,u)):(this._y=0,this._z=Math.atan2(l,s));break;case"ZYX":this._y=Math.asin(-Je(h,-1,1)),Math.abs(h)<.9999999?(this._x=Math.atan2(d,m),this._z=Math.atan2(l,s)):(this._x=0,this._z=Math.atan2(-o,u));break;case"YZX":this._z=Math.asin(Je(l,-1,1)),Math.abs(l)<.9999999?(this._x=Math.atan2(-c,u),this._y=Math.atan2(-h,s)):(this._x=0,this._y=Math.atan2(a,m));break;case"XZY":this._z=Math.asin(-Je(o,-1,1)),Math.abs(o)<.9999999?(this._x=Math.atan2(d,u),this._y=Math.atan2(a,s)):(this._x=Math.atan2(-c,m),this._y=0);break;default:console.warn("THREE.Euler: .setFromRotationMatrix() encountered an unknown order: "+t)}return this._order=t,n===!0&&this._onChangeCallback(),this}setFromQuaternion(e,t,n){return da.makeRotationFromQuaternion(e),this.setFromRotationMatrix(da,t,n)}setFromVector3(e,t=this._order){return this.set(e.x,e.y,e.z,t)}reorder(e){return pa.setFromEuler(this),this.setFromQuaternion(pa,e)}equals(e){return e._x===this._x&&e._y===this._y&&e._z===this._z&&e._order===this._order}fromArray(e){return this._x=e[0],this._y=e[1],this._z=e[2],e[3]!==void 0&&(this._order=e[3]),this._onChangeCallback(),this}toArray(e=[],t=0){return e[t]=this._x,e[t+1]=this._y,e[t+2]=this._z,e[t+3]=this._order,e}_onChange(e){return this._onChangeCallback=e,this}_onChangeCallback(){}*[Symbol.iterator](){yield this._x,yield this._y,yield this._z,yield this._order}}yn.DEFAULT_ORDER="XYZ";class Ll{constructor(){this.mask=1}set(e){this.mask=(1<<e|0)>>>0}enable(e){this.mask|=1<<e|0}enableAll(){this.mask=-1}toggle(e){this.mask^=1<<e|0}disable(e){this.mask&=~(1<<e|0)}disableAll(){this.mask=0}test(e){return(this.mask&e.mask)!==0}isEnabled(e){return(this.mask&(1<<e|0))!==0}}let Hu=0;const ma=new X,yi=new vr,Rn=new je,Ar=new X,ir=new X,Gu=new X,Vu=new vr,ga=new X(1,0,0),va=new X(0,1,0),_a=new X(0,0,1),xa={type:"added"},Wu={type:"removed"},Ei={type:"childadded",child:null},As={type:"childremoved",child:null};class nn extends qi{constructor(){super(),this.isObject3D=!0,Object.defineProperty(this,"id",{value:Hu++}),this.uuid=gr(),this.name="",this.type="Object3D",this.parent=null,this.children=[],this.up=nn.DEFAULT_UP.clone();const e=new X,t=new yn,n=new vr,r=new X(1,1,1);function s(){n.setFromEuler(t,!1)}function o(){t.setFromQuaternion(n,void 0,!1)}t._onChange(s),n._onChange(o),Object.defineProperties(this,{position:{configurable:!0,enumerable:!0,value:e},rotation:{configurable:!0,enumerable:!0,value:t},quaternion:{configurable:!0,enumerable:!0,value:n},scale:{configurable:!0,enumerable:!0,value:r},modelViewMatrix:{value:new je},normalMatrix:{value:new qe}}),this.matrix=new je,this.matrixWorld=new je,this.matrixAutoUpdate=nn.DEFAULT_MATRIX_AUTO_UPDATE,this.matrixWorldAutoUpdate=nn.DEFAULT_MATRIX_WORLD_AUTO_UPDATE,this.matrixWorldNeedsUpdate=!1,this.layers=new Ll,this.visible=!0,this.castShadow=!1,this.receiveShadow=!1,this.frustumCulled=!0,this.renderOrder=0,this.animations=[],this.userData={}}onBeforeShadow(){}onAfterShadow(){}onBeforeRender(){}onAfterRender(){}applyMatrix4(e){this.matrixAutoUpdate&&this.updateMatrix(),this.matrix.premultiply(e),this.matrix.decompose(this.position,this.quaternion,this.scale)}applyQuaternion(e){return this.quaternion.premultiply(e),this}setRotationFromAxisAngle(e,t){this.quaternion.setFromAxisAngle(e,t)}setRotationFromEuler(e){this.quaternion.setFromEuler(e,!0)}setRotationFromMatrix(e){this.quaternion.setFromRotationMatrix(e)}setRotationFromQuaternion(e){this.quaternion.copy(e)}rotateOnAxis(e,t){return yi.setFromAxisAngle(e,t),this.quaternion.multiply(yi),this}rotateOnWorldAxis(e,t){return yi.setFromAxisAngle(e,t),this.quaternion.premultiply(yi),this}rotateX(e){return this.rotateOnAxis(ga,e)}rotateY(e){return this.rotateOnAxis(va,e)}rotateZ(e){return this.rotateOnAxis(_a,e)}translateOnAxis(e,t){return ma.copy(e).applyQuaternion(this.quaternion),this.position.add(ma.multiplyScalar(t)),this}translateX(e){return this.translateOnAxis(ga,e)}translateY(e){return this.translateOnAxis(va,e)}translateZ(e){return this.translateOnAxis(_a,e)}localToWorld(e){return this.updateWorldMatrix(!0,!1),e.applyMatrix4(this.matrixWorld)}worldToLocal(e){return this.updateWorldMatrix(!0,!1),e.applyMatrix4(Rn.copy(this.matrixWorld).invert())}lookAt(e,t,n){e.isVector3?Ar.copy(e):Ar.set(e,t,n);const r=this.parent;this.updateWorldMatrix(!0,!1),ir.setFromMatrixPosition(this.matrixWorld),this.isCamera||this.isLight?Rn.lookAt(ir,Ar,this.up):Rn.lookAt(Ar,ir,this.up),this.quaternion.setFromRotationMatrix(Rn),r&&(Rn.extractRotation(r.matrixWorld),yi.setFromRotationMatrix(Rn),this.quaternion.premultiply(yi.invert()))}add(e){if(arguments.length>1){for(let t=0;t<arguments.length;t++)this.add(arguments[t]);return this}return e===this?(console.error("THREE.Object3D.add: object can't be added as a child of itself.",e),this):(e&&e.isObject3D?(e.removeFromParent(),e.parent=this,this.children.push(e),e.dispatchEvent(xa),Ei.child=e,this.dispatchEvent(Ei),Ei.child=null):console.error("THREE.Object3D.add: object not an instance of THREE.Object3D.",e),this)}remove(e){if(arguments.length>1){for(let n=0;n<arguments.length;n++)this.remove(arguments[n]);return this}const t=this.children.indexOf(e);return t!==-1&&(e.parent=null,this.children.splice(t,1),e.dispatchEvent(Wu),As.child=e,this.dispatchEvent(As),As.child=null),this}removeFromParent(){const e=this.parent;return e!==null&&e.remove(this),this}clear(){return this.remove(...this.children)}attach(e){return this.updateWorldMatrix(!0,!1),Rn.copy(this.matrixWorld).invert(),e.parent!==null&&(e.parent.updateWorldMatrix(!0,!1),Rn.multiply(e.parent.matrixWorld)),e.applyMatrix4(Rn),e.removeFromParent(),e.parent=this,this.children.push(e),e.updateWorldMatrix(!1,!0),e.dispatchEvent(xa),Ei.child=e,this.dispatchEvent(Ei),Ei.child=null,this}getObjectById(e){return this.getObjectByProperty("id",e)}getObjectByName(e){return this.getObjectByProperty("name",e)}getObjectByProperty(e,t){if(this[e]===t)return this;for(let n=0,r=this.children.length;n<r;n++){const o=this.children[n].getObjectByProperty(e,t);if(o!==void 0)return o}}getObjectsByProperty(e,t,n=[]){this[e]===t&&n.push(this);const r=this.children;for(let s=0,o=r.length;s<o;s++)r[s].getObjectsByProperty(e,t,n);return n}getWorldPosition(e){return this.updateWorldMatrix(!0,!1),e.setFromMatrixPosition(this.matrixWorld)}getWorldQuaternion(e){return this.updateWorldMatrix(!0,!1),this.matrixWorld.decompose(ir,e,Gu),e}getWorldScale(e){return this.updateWorldMatrix(!0,!1),this.matrixWorld.decompose(ir,Vu,e),e}getWorldDirection(e){this.updateWorldMatrix(!0,!1);const t=this.matrixWorld.elements;return e.set(t[8],t[9],t[10]).normalize()}raycast(){}traverse(e){e(this);const t=this.children;for(let n=0,r=t.length;n<r;n++)t[n].traverse(e)}traverseVisible(e){if(this.visible===!1)return;e(this);const t=this.children;for(let n=0,r=t.length;n<r;n++)t[n].traverseVisible(e)}traverseAncestors(e){const t=this.parent;t!==null&&(e(t),t.traverseAncestors(e))}updateMatrix(){this.matrix.compose(this.position,this.quaternion,this.scale),this.matrixWorldNeedsUpdate=!0}updateMatrixWorld(e){this.matrixAutoUpdate&&this.updateMatrix(),(this.matrixWorldNeedsUpdate||e)&&(this.matrixWorldAutoUpdate===!0&&(this.parent===null?this.matrixWorld.copy(this.matrix):this.matrixWorld.multiplyMatrices(this.parent.matrixWorld,this.matrix)),this.matrixWorldNeedsUpdate=!1,e=!0);const t=this.children;for(let n=0,r=t.length;n<r;n++)t[n].updateMatrixWorld(e)}updateWorldMatrix(e,t){const n=this.parent;if(e===!0&&n!==null&&n.updateWorldMatrix(!0,!1),this.matrixAutoUpdate&&this.updateMatrix(),this.matrixWorldAutoUpdate===!0&&(this.parent===null?this.matrixWorld.copy(this.matrix):this.matrixWorld.multiplyMatrices(this.parent.matrixWorld,this.matrix)),t===!0){const r=this.children;for(let s=0,o=r.length;s<o;s++)r[s].updateWorldMatrix(!1,!0)}}toJSON(e){const t=e===void 0||typeof e=="string",n={};t&&(e={geometries:{},materials:{},textures:{},images:{},shapes:{},skeletons:{},animations:{},nodes:{}},n.metadata={version:4.6,type:"Object",generator:"Object3D.toJSON"});const r={};r.uuid=this.uuid,r.type=this.type,this.name!==""&&(r.name=this.name),this.castShadow===!0&&(r.castShadow=!0),this.receiveShadow===!0&&(r.receiveShadow=!0),this.visible===!1&&(r.visible=!1),this.frustumCulled===!1&&(r.frustumCulled=!1),this.renderOrder!==0&&(r.renderOrder=this.renderOrder),Object.keys(this.userData).length>0&&(r.userData=this.userData),r.layers=this.layers.mask,r.matrix=this.matrix.toArray(),r.up=this.up.toArray(),this.matrixAutoUpdate===!1&&(r.matrixAutoUpdate=!1),this.isInstancedMesh&&(r.type="InstancedMesh",r.count=this.count,r.instanceMatrix=this.instanceMatrix.toJSON(),this.instanceColor!==null&&(r.instanceColor=this.instanceColor.toJSON())),this.isBatchedMesh&&(r.type="BatchedMesh",r.perObjectFrustumCulled=this.perObjectFrustumCulled,r.sortObjects=this.sortObjects,r.drawRanges=this._drawRanges,r.reservedRanges=this._reservedRanges,r.visibility=this._visibility,r.active=this._active,r.bounds=this._bounds.map(a=>({boxInitialized:a.boxInitialized,boxMin:a.box.min.toArray(),boxMax:a.box.max.toArray(),sphereInitialized:a.sphereInitialized,sphereRadius:a.sphere.radius,sphereCenter:a.sphere.center.toArray()})),r.maxInstanceCount=this._maxInstanceCount,r.maxVertexCount=this._maxVertexCount,r.maxIndexCount=this._maxIndexCount,r.geometryInitialized=this._geometryInitialized,r.geometryCount=this._geometryCount,r.matricesTexture=this._matricesTexture.toJSON(e),this._colorsTexture!==null&&(r.colorsTexture=this._colorsTexture.toJSON(e)),this.boundingSphere!==null&&(r.boundingSphere={center:r.boundingSphere.center.toArray(),radius:r.boundingSphere.radius}),this.boundingBox!==null&&(r.boundingBox={min:r.boundingBox.min.toArray(),max:r.boundingBox.max.toArray()}));function s(a,l){return a[l.uuid]===void 0&&(a[l.uuid]=l.toJSON(e)),l.uuid}if(this.isScene)this.background&&(this.background.isColor?r.background=this.background.toJSON():this.background.isTexture&&(r.background=this.background.toJSON(e).uuid)),this.environment&&this.environment.isTexture&&this.environment.isRenderTargetTexture!==!0&&(r.environment=this.environment.toJSON(e).uuid);else if(this.isMesh||this.isLine||this.isPoints){r.geometry=s(e.geometries,this.geometry);const a=this.geometry.parameters;if(a!==void 0&&a.shapes!==void 0){const l=a.shapes;if(Array.isArray(l))for(let u=0,c=l.length;u<c;u++){const h=l[u];s(e.shapes,h)}else s(e.shapes,l)}}if(this.isSkinnedMesh&&(r.bindMode=this.bindMode,r.bindMatrix=this.bindMatrix.toArray(),this.skeleton!==void 0&&(s(e.skeletons,this.skeleton),r.skeleton=this.skeleton.uuid)),this.material!==void 0)if(Array.isArray(this.material)){const a=[];for(let l=0,u=this.material.length;l<u;l++)a.push(s(e.materials,this.material[l]));r.material=a}else r.material=s(e.materials,this.material);if(this.children.length>0){r.children=[];for(let a=0;a<this.children.length;a++)r.children.push(this.children[a].toJSON(e).object)}if(this.animations.length>0){r.animations=[];for(let a=0;a<this.animations.length;a++){const l=this.animations[a];r.animations.push(s(e.animations,l))}}if(t){const a=o(e.geometries),l=o(e.materials),u=o(e.textures),c=o(e.images),h=o(e.shapes),d=o(e.skeletons),m=o(e.animations),_=o(e.nodes);a.length>0&&(n.geometries=a),l.length>0&&(n.materials=l),u.length>0&&(n.textures=u),c.length>0&&(n.images=c),h.length>0&&(n.shapes=h),d.length>0&&(n.skeletons=d),m.length>0&&(n.animations=m),_.length>0&&(n.nodes=_)}return n.object=r,n;function o(a){const l=[];for(const u in a){const c=a[u];delete c.metadata,l.push(c)}return l}}clone(e){return new this.constructor().copy(this,e)}copy(e,t=!0){if(this.name=e.name,this.up.copy(e.up),this.position.copy(e.position),this.rotation.order=e.rotation.order,this.quaternion.copy(e.quaternion),this.scale.copy(e.scale),this.matrix.copy(e.matrix),this.matrixWorld.copy(e.matrixWorld),this.matrixAutoUpdate=e.matrixAutoUpdate,this.matrixWorldAutoUpdate=e.matrixWorldAutoUpdate,this.matrixWorldNeedsUpdate=e.matrixWorldNeedsUpdate,this.layers.mask=e.layers.mask,this.visible=e.visible,this.castShadow=e.castShadow,this.receiveShadow=e.receiveShadow,this.frustumCulled=e.frustumCulled,this.renderOrder=e.renderOrder,this.animations=e.animations.slice(),this.userData=JSON.parse(JSON.stringify(e.userData)),t===!0)for(let n=0;n<e.children.length;n++){const r=e.children[n];this.add(r.clone())}return this}}nn.DEFAULT_UP=new X(0,1,0);nn.DEFAULT_MATRIX_AUTO_UPDATE=!0;nn.DEFAULT_MATRIX_WORLD_AUTO_UPDATE=!0;const dn=new X,Cn=new X,Rs=new X,Pn=new X,wi=new X,Ti=new X,Ma=new X,Cs=new X,Ps=new X,Ls=new X,Ds=new St,Is=new St,Us=new St;class mn{constructor(e=new X,t=new X,n=new X){this.a=e,this.b=t,this.c=n}static getNormal(e,t,n,r){r.subVectors(n,t),dn.subVectors(e,t),r.cross(dn);const s=r.lengthSq();return s>0?r.multiplyScalar(1/Math.sqrt(s)):r.set(0,0,0)}static getBarycoord(e,t,n,r,s){dn.subVectors(r,t),Cn.subVectors(n,t),Rs.subVectors(e,t);const o=dn.dot(dn),a=dn.dot(Cn),l=dn.dot(Rs),u=Cn.dot(Cn),c=Cn.dot(Rs),h=o*u-a*a;if(h===0)return s.set(0,0,0),null;const d=1/h,m=(u*l-a*c)*d,_=(o*c-a*l)*d;return s.set(1-m-_,_,m)}static containsPoint(e,t,n,r){return this.getBarycoord(e,t,n,r,Pn)===null?!1:Pn.x>=0&&Pn.y>=0&&Pn.x+Pn.y<=1}static getInterpolation(e,t,n,r,s,o,a,l){return this.getBarycoord(e,t,n,r,Pn)===null?(l.x=0,l.y=0,"z"in l&&(l.z=0),"w"in l&&(l.w=0),null):(l.setScalar(0),l.addScaledVector(s,Pn.x),l.addScaledVector(o,Pn.y),l.addScaledVector(a,Pn.z),l)}static getInterpolatedAttribute(e,t,n,r,s,o){return Ds.setScalar(0),Is.setScalar(0),Us.setScalar(0),Ds.fromBufferAttribute(e,t),Is.fromBufferAttribute(e,n),Us.fromBufferAttribute(e,r),o.setScalar(0),o.addScaledVector(Ds,s.x),o.addScaledVector(Is,s.y),o.addScaledVector(Us,s.z),o}static isFrontFacing(e,t,n,r){return dn.subVectors(n,t),Cn.subVectors(e,t),dn.cross(Cn).dot(r)<0}set(e,t,n){return this.a.copy(e),this.b.copy(t),this.c.copy(n),this}setFromPointsAndIndices(e,t,n,r){return this.a.copy(e[t]),this.b.copy(e[n]),this.c.copy(e[r]),this}setFromAttributeAndIndices(e,t,n,r){return this.a.fromBufferAttribute(e,t),this.b.fromBufferAttribute(e,n),this.c.fromBufferAttribute(e,r),this}clone(){return new this.constructor().copy(this)}copy(e){return this.a.copy(e.a),this.b.copy(e.b),this.c.copy(e.c),this}getArea(){return dn.subVectors(this.c,this.b),Cn.subVectors(this.a,this.b),dn.cross(Cn).length()*.5}getMidpoint(e){return e.addVectors(this.a,this.b).add(this.c).multiplyScalar(1/3)}getNormal(e){return mn.getNormal(this.a,this.b,this.c,e)}getPlane(e){return e.setFromCoplanarPoints(this.a,this.b,this.c)}getBarycoord(e,t){return mn.getBarycoord(e,this.a,this.b,this.c,t)}getInterpolation(e,t,n,r,s){return mn.getInterpolation(e,this.a,this.b,this.c,t,n,r,s)}containsPoint(e){return mn.containsPoint(e,this.a,this.b,this.c)}isFrontFacing(e){return mn.isFrontFacing(this.a,this.b,this.c,e)}intersectsBox(e){return e.intersectsTriangle(this)}closestPointToPoint(e,t){const n=this.a,r=this.b,s=this.c;let o,a;wi.subVectors(r,n),Ti.subVectors(s,n),Cs.subVectors(e,n);const l=wi.dot(Cs),u=Ti.dot(Cs);if(l<=0&&u<=0)return t.copy(n);Ps.subVectors(e,r);const c=wi.dot(Ps),h=Ti.dot(Ps);if(c>=0&&h<=c)return t.copy(r);const d=l*h-c*u;if(d<=0&&l>=0&&c<=0)return o=l/(l-c),t.copy(n).addScaledVector(wi,o);Ls.subVectors(e,s);const m=wi.dot(Ls),_=Ti.dot(Ls);if(_>=0&&m<=_)return t.copy(s);const M=m*u-l*_;if(M<=0&&u>=0&&_<=0)return a=u/(u-_),t.copy(n).addScaledVector(Ti,a);const p=c*_-m*h;if(p<=0&&h-c>=0&&m-_>=0)return Ma.subVectors(s,r),a=(h-c)/(h-c+(m-_)),t.copy(r).addScaledVector(Ma,a);const f=1/(p+M+d);return o=M*f,a=d*f,t.copy(n).addScaledVector(wi,o).addScaledVector(Ti,a)}equals(e){return e.a.equals(this.a)&&e.b.equals(this.b)&&e.c.equals(this.c)}}const Dl={aliceblue:15792383,antiquewhite:16444375,aqua:65535,aquamarine:8388564,azure:15794175,beige:16119260,bisque:16770244,black:0,blanchedalmond:16772045,blue:255,blueviolet:9055202,brown:10824234,burlywood:14596231,cadetblue:6266528,chartreuse:8388352,chocolate:13789470,coral:16744272,cornflowerblue:6591981,cornsilk:16775388,crimson:14423100,cyan:65535,darkblue:139,darkcyan:35723,darkgoldenrod:12092939,darkgray:11119017,darkgreen:25600,darkgrey:11119017,darkkhaki:12433259,darkmagenta:9109643,darkolivegreen:5597999,darkorange:16747520,darkorchid:10040012,darkred:9109504,darksalmon:15308410,darkseagreen:9419919,darkslateblue:4734347,darkslategray:3100495,darkslategrey:3100495,darkturquoise:52945,darkviolet:9699539,deeppink:16716947,deepskyblue:49151,dimgray:6908265,dimgrey:6908265,dodgerblue:2003199,firebrick:11674146,floralwhite:16775920,forestgreen:2263842,fuchsia:16711935,gainsboro:14474460,ghostwhite:16316671,gold:16766720,goldenrod:14329120,gray:8421504,green:32768,greenyellow:11403055,grey:8421504,honeydew:15794160,hotpink:16738740,indianred:13458524,indigo:4915330,ivory:16777200,khaki:15787660,lavender:15132410,lavenderblush:16773365,lawngreen:8190976,lemonchiffon:16775885,lightblue:11393254,lightcoral:15761536,lightcyan:14745599,lightgoldenrodyellow:16448210,lightgray:13882323,lightgreen:9498256,lightgrey:13882323,lightpink:16758465,lightsalmon:16752762,lightseagreen:2142890,lightskyblue:8900346,lightslategray:7833753,lightslategrey:7833753,lightsteelblue:11584734,lightyellow:16777184,lime:65280,limegreen:3329330,linen:16445670,magenta:16711935,maroon:8388608,mediumaquamarine:6737322,mediumblue:205,mediumorchid:12211667,mediumpurple:9662683,mediumseagreen:3978097,mediumslateblue:8087790,mediumspringgreen:64154,mediumturquoise:4772300,mediumvioletred:13047173,midnightblue:1644912,mintcream:16121850,mistyrose:16770273,moccasin:16770229,navajowhite:16768685,navy:128,oldlace:16643558,olive:8421376,olivedrab:7048739,orange:16753920,orangered:16729344,orchid:14315734,palegoldenrod:15657130,palegreen:10025880,paleturquoise:11529966,palevioletred:14381203,papayawhip:16773077,peachpuff:16767673,peru:13468991,pink:16761035,plum:14524637,powderblue:11591910,purple:8388736,rebeccapurple:6697881,red:16711680,rosybrown:12357519,royalblue:4286945,saddlebrown:9127187,salmon:16416882,sandybrown:16032864,seagreen:3050327,seashell:16774638,sienna:10506797,silver:12632256,skyblue:8900331,slateblue:6970061,slategray:7372944,slategrey:7372944,snow:16775930,springgreen:65407,steelblue:4620980,tan:13808780,teal:32896,thistle:14204888,tomato:16737095,turquoise:4251856,violet:15631086,wheat:16113331,white:16777215,whitesmoke:16119285,yellow:16776960,yellowgreen:10145074},Wn={h:0,s:0,l:0},Rr={h:0,s:0,l:0};function Fs(i,e,t){return t<0&&(t+=1),t>1&&(t-=1),t<1/6?i+(e-i)*6*t:t<1/2?e:t<2/3?i+(e-i)*6*(2/3-t):i}class ut{constructor(e,t,n){return this.isColor=!0,this.r=1,this.g=1,this.b=1,this.set(e,t,n)}set(e,t,n){if(t===void 0&&n===void 0){const r=e;r&&r.isColor?this.copy(r):typeof r=="number"?this.setHex(r):typeof r=="string"&&this.setStyle(r)}else this.setRGB(e,t,n);return this}setScalar(e){return this.r=e,this.g=e,this.b=e,this}setHex(e,t=Kt){return e=Math.floor(e),this.r=(e>>16&255)/255,this.g=(e>>8&255)/255,this.b=(e&255)/255,nt.toWorkingColorSpace(this,t),this}setRGB(e,t,n,r=nt.workingColorSpace){return this.r=e,this.g=t,this.b=n,nt.toWorkingColorSpace(this,r),this}setHSL(e,t,n,r=nt.workingColorSpace){if(e=bu(e,1),t=Je(t,0,1),n=Je(n,0,1),t===0)this.r=this.g=this.b=n;else{const s=n<=.5?n*(1+t):n+t-n*t,o=2*n-s;this.r=Fs(o,s,e+1/3),this.g=Fs(o,s,e),this.b=Fs(o,s,e-1/3)}return nt.toWorkingColorSpace(this,r),this}setStyle(e,t=Kt){function n(s){s!==void 0&&parseFloat(s)<1&&console.warn("THREE.Color: Alpha component of "+e+" will be ignored.")}let r;if(r=/^(\w+)\(([^\)]*)\)/.exec(e)){let s;const o=r[1],a=r[2];switch(o){case"rgb":case"rgba":if(s=/^\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*(?:,\s*(\d*\.?\d+)\s*)?$/.exec(a))return n(s[4]),this.setRGB(Math.min(255,parseInt(s[1],10))/255,Math.min(255,parseInt(s[2],10))/255,Math.min(255,parseInt(s[3],10))/255,t);if(s=/^\s*(\d+)\%\s*,\s*(\d+)\%\s*,\s*(\d+)\%\s*(?:,\s*(\d*\.?\d+)\s*)?$/.exec(a))return n(s[4]),this.setRGB(Math.min(100,parseInt(s[1],10))/100,Math.min(100,parseInt(s[2],10))/100,Math.min(100,parseInt(s[3],10))/100,t);break;case"hsl":case"hsla":if(s=/^\s*(\d*\.?\d+)\s*,\s*(\d*\.?\d+)\%\s*,\s*(\d*\.?\d+)\%\s*(?:,\s*(\d*\.?\d+)\s*)?$/.exec(a))return n(s[4]),this.setHSL(parseFloat(s[1])/360,parseFloat(s[2])/100,parseFloat(s[3])/100,t);break;default:console.warn("THREE.Color: Unknown color model "+e)}}else if(r=/^\#([A-Fa-f\d]+)$/.exec(e)){const s=r[1],o=s.length;if(o===3)return this.setRGB(parseInt(s.charAt(0),16)/15,parseInt(s.charAt(1),16)/15,parseInt(s.charAt(2),16)/15,t);if(o===6)return this.setHex(parseInt(s,16),t);console.warn("THREE.Color: Invalid hex color "+e)}else if(e&&e.length>0)return this.setColorName(e,t);return this}setColorName(e,t=Kt){const n=Dl[e.toLowerCase()];return n!==void 0?this.setHex(n,t):console.warn("THREE.Color: Unknown color "+e),this}clone(){return new this.constructor(this.r,this.g,this.b)}copy(e){return this.r=e.r,this.g=e.g,this.b=e.b,this}copySRGBToLinear(e){return this.r=Nn(e.r),this.g=Nn(e.g),this.b=Nn(e.b),this}copyLinearToSRGB(e){return this.r=Oi(e.r),this.g=Oi(e.g),this.b=Oi(e.b),this}convertSRGBToLinear(){return this.copySRGBToLinear(this),this}convertLinearToSRGB(){return this.copyLinearToSRGB(this),this}getHex(e=Kt){return nt.fromWorkingColorSpace(Nt.copy(this),e),Math.round(Je(Nt.r*255,0,255))*65536+Math.round(Je(Nt.g*255,0,255))*256+Math.round(Je(Nt.b*255,0,255))}getHexString(e=Kt){return("000000"+this.getHex(e).toString(16)).slice(-6)}getHSL(e,t=nt.workingColorSpace){nt.fromWorkingColorSpace(Nt.copy(this),t);const n=Nt.r,r=Nt.g,s=Nt.b,o=Math.max(n,r,s),a=Math.min(n,r,s);let l,u;const c=(a+o)/2;if(a===o)l=0,u=0;else{const h=o-a;switch(u=c<=.5?h/(o+a):h/(2-o-a),o){case n:l=(r-s)/h+(r<s?6:0);break;case r:l=(s-n)/h+2;break;case s:l=(n-r)/h+4;break}l/=6}return e.h=l,e.s=u,e.l=c,e}getRGB(e,t=nt.workingColorSpace){return nt.fromWorkingColorSpace(Nt.copy(this),t),e.r=Nt.r,e.g=Nt.g,e.b=Nt.b,e}getStyle(e=Kt){nt.fromWorkingColorSpace(Nt.copy(this),e);const t=Nt.r,n=Nt.g,r=Nt.b;return e!==Kt?`color(${e} ${t.toFixed(3)} ${n.toFixed(3)} ${r.toFixed(3)})`:`rgb(${Math.round(t*255)},${Math.round(n*255)},${Math.round(r*255)})`}offsetHSL(e,t,n){return this.getHSL(Wn),this.setHSL(Wn.h+e,Wn.s+t,Wn.l+n)}add(e){return this.r+=e.r,this.g+=e.g,this.b+=e.b,this}addColors(e,t){return this.r=e.r+t.r,this.g=e.g+t.g,this.b=e.b+t.b,this}addScalar(e){return this.r+=e,this.g+=e,this.b+=e,this}sub(e){return this.r=Math.max(0,this.r-e.r),this.g=Math.max(0,this.g-e.g),this.b=Math.max(0,this.b-e.b),this}multiply(e){return this.r*=e.r,this.g*=e.g,this.b*=e.b,this}multiplyScalar(e){return this.r*=e,this.g*=e,this.b*=e,this}lerp(e,t){return this.r+=(e.r-this.r)*t,this.g+=(e.g-this.g)*t,this.b+=(e.b-this.b)*t,this}lerpColors(e,t,n){return this.r=e.r+(t.r-e.r)*n,this.g=e.g+(t.g-e.g)*n,this.b=e.b+(t.b-e.b)*n,this}lerpHSL(e,t){this.getHSL(Wn),e.getHSL(Rr);const n=_s(Wn.h,Rr.h,t),r=_s(Wn.s,Rr.s,t),s=_s(Wn.l,Rr.l,t);return this.setHSL(n,r,s),this}setFromVector3(e){return this.r=e.x,this.g=e.y,this.b=e.z,this}applyMatrix3(e){const t=this.r,n=this.g,r=this.b,s=e.elements;return this.r=s[0]*t+s[3]*n+s[6]*r,this.g=s[1]*t+s[4]*n+s[7]*r,this.b=s[2]*t+s[5]*n+s[8]*r,this}equals(e){return e.r===this.r&&e.g===this.g&&e.b===this.b}fromArray(e,t=0){return this.r=e[t],this.g=e[t+1],this.b=e[t+2],this}toArray(e=[],t=0){return e[t]=this.r,e[t+1]=this.g,e[t+2]=this.b,e}fromBufferAttribute(e,t){return this.r=e.getX(t),this.g=e.getY(t),this.b=e.getZ(t),this}toJSON(){return this.getHex()}*[Symbol.iterator](){yield this.r,yield this.g,yield this.b}}const Nt=new ut;ut.NAMES=Dl;let Xu=0;class cs extends qi{constructor(){super(),this.isMaterial=!0,Object.defineProperty(this,"id",{value:Xu++}),this.uuid=gr(),this.name="",this.type="Material",this.blending=Fi,this.side=On,this.vertexColors=!1,this.opacity=1,this.transparent=!1,this.alphaHash=!1,this.blendSrc=Ks,this.blendDst=$s,this.blendEquation=ci,this.blendSrcAlpha=null,this.blendDstAlpha=null,this.blendEquationAlpha=null,this.blendColor=new ut(0,0,0),this.blendAlpha=0,this.depthFunc=Bi,this.depthTest=!0,this.depthWrite=!0,this.stencilWriteMask=255,this.stencilFunc=oa,this.stencilRef=0,this.stencilFuncMask=255,this.stencilFail=gi,this.stencilZFail=gi,this.stencilZPass=gi,this.stencilWrite=!1,this.clippingPlanes=null,this.clipIntersection=!1,this.clipShadows=!1,this.shadowSide=null,this.colorWrite=!0,this.precision=null,this.polygonOffset=!1,this.polygonOffsetFactor=0,this.polygonOffsetUnits=0,this.dithering=!1,this.alphaToCoverage=!1,this.premultipliedAlpha=!1,this.forceSinglePass=!1,this.visible=!0,this.toneMapped=!0,this.userData={},this.version=0,this._alphaTest=0}get alphaTest(){return this._alphaTest}set alphaTest(e){this._alphaTest>0!=e>0&&this.version++,this._alphaTest=e}onBeforeRender(){}onBeforeCompile(){}customProgramCacheKey(){return this.onBeforeCompile.toString()}setValues(e){if(e!==void 0)for(const t in e){const n=e[t];if(n===void 0){console.warn(`THREE.Material: parameter '${t}' has value of undefined.`);continue}const r=this[t];if(r===void 0){console.warn(`THREE.Material: '${t}' is not a property of THREE.${this.type}.`);continue}r&&r.isColor?r.set(n):r&&r.isVector3&&n&&n.isVector3?r.copy(n):this[t]=n}}toJSON(e){const t=e===void 0||typeof e=="string";t&&(e={textures:{},images:{}});const n={metadata:{version:4.6,type:"Material",generator:"Material.toJSON"}};n.uuid=this.uuid,n.type=this.type,this.name!==""&&(n.name=this.name),this.color&&this.color.isColor&&(n.color=this.color.getHex()),this.roughness!==void 0&&(n.roughness=this.roughness),this.metalness!==void 0&&(n.metalness=this.metalness),this.sheen!==void 0&&(n.sheen=this.sheen),this.sheenColor&&this.sheenColor.isColor&&(n.sheenColor=this.sheenColor.getHex()),this.sheenRoughness!==void 0&&(n.sheenRoughness=this.sheenRoughness),this.emissive&&this.emissive.isColor&&(n.emissive=this.emissive.getHex()),this.emissiveIntensity!==void 0&&this.emissiveIntensity!==1&&(n.emissiveIntensity=this.emissiveIntensity),this.specular&&this.specular.isColor&&(n.specular=this.specular.getHex()),this.specularIntensity!==void 0&&(n.specularIntensity=this.specularIntensity),this.specularColor&&this.specularColor.isColor&&(n.specularColor=this.specularColor.getHex()),this.shininess!==void 0&&(n.shininess=this.shininess),this.clearcoat!==void 0&&(n.clearcoat=this.clearcoat),this.clearcoatRoughness!==void 0&&(n.clearcoatRoughness=this.clearcoatRoughness),this.clearcoatMap&&this.clearcoatMap.isTexture&&(n.clearcoatMap=this.clearcoatMap.toJSON(e).uuid),this.clearcoatRoughnessMap&&this.clearcoatRoughnessMap.isTexture&&(n.clearcoatRoughnessMap=this.clearcoatRoughnessMap.toJSON(e).uuid),this.clearcoatNormalMap&&this.clearcoatNormalMap.isTexture&&(n.clearcoatNormalMap=this.clearcoatNormalMap.toJSON(e).uuid,n.clearcoatNormalScale=this.clearcoatNormalScale.toArray()),this.dispersion!==void 0&&(n.dispersion=this.dispersion),this.iridescence!==void 0&&(n.iridescence=this.iridescence),this.iridescenceIOR!==void 0&&(n.iridescenceIOR=this.iridescenceIOR),this.iridescenceThicknessRange!==void 0&&(n.iridescenceThicknessRange=this.iridescenceThicknessRange),this.iridescenceMap&&this.iridescenceMap.isTexture&&(n.iridescenceMap=this.iridescenceMap.toJSON(e).uuid),this.iridescenceThicknessMap&&this.iridescenceThicknessMap.isTexture&&(n.iridescenceThicknessMap=this.iridescenceThicknessMap.toJSON(e).uuid),this.anisotropy!==void 0&&(n.anisotropy=this.anisotropy),this.anisotropyRotation!==void 0&&(n.anisotropyRotation=this.anisotropyRotation),this.anisotropyMap&&this.anisotropyMap.isTexture&&(n.anisotropyMap=this.anisotropyMap.toJSON(e).uuid),this.map&&this.map.isTexture&&(n.map=this.map.toJSON(e).uuid),this.matcap&&this.matcap.isTexture&&(n.matcap=this.matcap.toJSON(e).uuid),this.alphaMap&&this.alphaMap.isTexture&&(n.alphaMap=this.alphaMap.toJSON(e).uuid),this.lightMap&&this.lightMap.isTexture&&(n.lightMap=this.lightMap.toJSON(e).uuid,n.lightMapIntensity=this.lightMapIntensity),this.aoMap&&this.aoMap.isTexture&&(n.aoMap=this.aoMap.toJSON(e).uuid,n.aoMapIntensity=this.aoMapIntensity),this.bumpMap&&this.bumpMap.isTexture&&(n.bumpMap=this.bumpMap.toJSON(e).uuid,n.bumpScale=this.bumpScale),this.normalMap&&this.normalMap.isTexture&&(n.normalMap=this.normalMap.toJSON(e).uuid,n.normalMapType=this.normalMapType,n.normalScale=this.normalScale.toArray()),this.displacementMap&&this.displacementMap.isTexture&&(n.displacementMap=this.displacementMap.toJSON(e).uuid,n.displacementScale=this.displacementScale,n.displacementBias=this.displacementBias),this.roughnessMap&&this.roughnessMap.isTexture&&(n.roughnessMap=this.roughnessMap.toJSON(e).uuid),this.metalnessMap&&this.metalnessMap.isTexture&&(n.metalnessMap=this.metalnessMap.toJSON(e).uuid),this.emissiveMap&&this.emissiveMap.isTexture&&(n.emissiveMap=this.emissiveMap.toJSON(e).uuid),this.specularMap&&this.specularMap.isTexture&&(n.specularMap=this.specularMap.toJSON(e).uuid),this.specularIntensityMap&&this.specularIntensityMap.isTexture&&(n.specularIntensityMap=this.specularIntensityMap.toJSON(e).uuid),this.specularColorMap&&this.specularColorMap.isTexture&&(n.specularColorMap=this.specularColorMap.toJSON(e).uuid),this.envMap&&this.envMap.isTexture&&(n.envMap=this.envMap.toJSON(e).uuid,this.combine!==void 0&&(n.combine=this.combine)),this.envMapRotation!==void 0&&(n.envMapRotation=this.envMapRotation.toArray()),this.envMapIntensity!==void 0&&(n.envMapIntensity=this.envMapIntensity),this.reflectivity!==void 0&&(n.reflectivity=this.reflectivity),this.refractionRatio!==void 0&&(n.refractionRatio=this.refractionRatio),this.gradientMap&&this.gradientMap.isTexture&&(n.gradientMap=this.gradientMap.toJSON(e).uuid),this.transmission!==void 0&&(n.transmission=this.transmission),this.transmissionMap&&this.transmissionMap.isTexture&&(n.transmissionMap=this.transmissionMap.toJSON(e).uuid),this.thickness!==void 0&&(n.thickness=this.thickness),this.thicknessMap&&this.thicknessMap.isTexture&&(n.thicknessMap=this.thicknessMap.toJSON(e).uuid),this.attenuationDistance!==void 0&&this.attenuationDistance!==1/0&&(n.attenuationDistance=this.attenuationDistance),this.attenuationColor!==void 0&&(n.attenuationColor=this.attenuationColor.getHex()),this.size!==void 0&&(n.size=this.size),this.shadowSide!==null&&(n.shadowSide=this.shadowSide),this.sizeAttenuation!==void 0&&(n.sizeAttenuation=this.sizeAttenuation),this.blending!==Fi&&(n.blending=this.blending),this.side!==On&&(n.side=this.side),this.vertexColors===!0&&(n.vertexColors=!0),this.opacity<1&&(n.opacity=this.opacity),this.transparent===!0&&(n.transparent=!0),this.blendSrc!==Ks&&(n.blendSrc=this.blendSrc),this.blendDst!==$s&&(n.blendDst=this.blendDst),this.blendEquation!==ci&&(n.blendEquation=this.blendEquation),this.blendSrcAlpha!==null&&(n.blendSrcAlpha=this.blendSrcAlpha),this.blendDstAlpha!==null&&(n.blendDstAlpha=this.blendDstAlpha),this.blendEquationAlpha!==null&&(n.blendEquationAlpha=this.blendEquationAlpha),this.blendColor&&this.blendColor.isColor&&(n.blendColor=this.blendColor.getHex()),this.blendAlpha!==0&&(n.blendAlpha=this.blendAlpha),this.depthFunc!==Bi&&(n.depthFunc=this.depthFunc),this.depthTest===!1&&(n.depthTest=this.depthTest),this.depthWrite===!1&&(n.depthWrite=this.depthWrite),this.colorWrite===!1&&(n.colorWrite=this.colorWrite),this.stencilWriteMask!==255&&(n.stencilWriteMask=this.stencilWriteMask),this.stencilFunc!==oa&&(n.stencilFunc=this.stencilFunc),this.stencilRef!==0&&(n.stencilRef=this.stencilRef),this.stencilFuncMask!==255&&(n.stencilFuncMask=this.stencilFuncMask),this.stencilFail!==gi&&(n.stencilFail=this.stencilFail),this.stencilZFail!==gi&&(n.stencilZFail=this.stencilZFail),this.stencilZPass!==gi&&(n.stencilZPass=this.stencilZPass),this.stencilWrite===!0&&(n.stencilWrite=this.stencilWrite),this.rotation!==void 0&&this.rotation!==0&&(n.rotation=this.rotation),this.polygonOffset===!0&&(n.polygonOffset=!0),this.polygonOffsetFactor!==0&&(n.polygonOffsetFactor=this.polygonOffsetFactor),this.polygonOffsetUnits!==0&&(n.polygonOffsetUnits=this.polygonOffsetUnits),this.linewidth!==void 0&&this.linewidth!==1&&(n.linewidth=this.linewidth),this.dashSize!==void 0&&(n.dashSize=this.dashSize),this.gapSize!==void 0&&(n.gapSize=this.gapSize),this.scale!==void 0&&(n.scale=this.scale),this.dithering===!0&&(n.dithering=!0),this.alphaTest>0&&(n.alphaTest=this.alphaTest),this.alphaHash===!0&&(n.alphaHash=!0),this.alphaToCoverage===!0&&(n.alphaToCoverage=!0),this.premultipliedAlpha===!0&&(n.premultipliedAlpha=!0),this.forceSinglePass===!0&&(n.forceSinglePass=!0),this.wireframe===!0&&(n.wireframe=!0),this.wireframeLinewidth>1&&(n.wireframeLinewidth=this.wireframeLinewidth),this.wireframeLinecap!=="round"&&(n.wireframeLinecap=this.wireframeLinecap),this.wireframeLinejoin!=="round"&&(n.wireframeLinejoin=this.wireframeLinejoin),this.flatShading===!0&&(n.flatShading=!0),this.visible===!1&&(n.visible=!1),this.toneMapped===!1&&(n.toneMapped=!1),this.fog===!1&&(n.fog=!1),Object.keys(this.userData).length>0&&(n.userData=this.userData);function r(s){const o=[];for(const a in s){const l=s[a];delete l.metadata,o.push(l)}return o}if(t){const s=r(e.textures),o=r(e.images);s.length>0&&(n.textures=s),o.length>0&&(n.images=o)}return n}clone(){return new this.constructor().copy(this)}copy(e){this.name=e.name,this.blending=e.blending,this.side=e.side,this.vertexColors=e.vertexColors,this.opacity=e.opacity,this.transparent=e.transparent,this.blendSrc=e.blendSrc,this.blendDst=e.blendDst,this.blendEquation=e.blendEquation,this.blendSrcAlpha=e.blendSrcAlpha,this.blendDstAlpha=e.blendDstAlpha,this.blendEquationAlpha=e.blendEquationAlpha,this.blendColor.copy(e.blendColor),this.blendAlpha=e.blendAlpha,this.depthFunc=e.depthFunc,this.depthTest=e.depthTest,this.depthWrite=e.depthWrite,this.stencilWriteMask=e.stencilWriteMask,this.stencilFunc=e.stencilFunc,this.stencilRef=e.stencilRef,this.stencilFuncMask=e.stencilFuncMask,this.stencilFail=e.stencilFail,this.stencilZFail=e.stencilZFail,this.stencilZPass=e.stencilZPass,this.stencilWrite=e.stencilWrite;const t=e.clippingPlanes;let n=null;if(t!==null){const r=t.length;n=new Array(r);for(let s=0;s!==r;++s)n[s]=t[s].clone()}return this.clippingPlanes=n,this.clipIntersection=e.clipIntersection,this.clipShadows=e.clipShadows,this.shadowSide=e.shadowSide,this.colorWrite=e.colorWrite,this.precision=e.precision,this.polygonOffset=e.polygonOffset,this.polygonOffsetFactor=e.polygonOffsetFactor,this.polygonOffsetUnits=e.polygonOffsetUnits,this.dithering=e.dithering,this.alphaTest=e.alphaTest,this.alphaHash=e.alphaHash,this.alphaToCoverage=e.alphaToCoverage,this.premultipliedAlpha=e.premultipliedAlpha,this.forceSinglePass=e.forceSinglePass,this.visible=e.visible,this.toneMapped=e.toneMapped,this.userData=JSON.parse(JSON.stringify(e.userData)),this}dispose(){this.dispatchEvent({type:"dispose"})}set needsUpdate(e){e===!0&&this.version++}onBuild(){console.warn("Material: onBuild() has been removed.")}}class Il extends cs{constructor(e){super(),this.isMeshBasicMaterial=!0,this.type="MeshBasicMaterial",this.color=new ut(16777215),this.map=null,this.lightMap=null,this.lightMapIntensity=1,this.aoMap=null,this.aoMapIntensity=1,this.specularMap=null,this.alphaMap=null,this.envMap=null,this.envMapRotation=new yn,this.combine=gl,this.reflectivity=1,this.refractionRatio=.98,this.wireframe=!1,this.wireframeLinewidth=1,this.wireframeLinecap="round",this.wireframeLinejoin="round",this.fog=!0,this.setValues(e)}copy(e){return super.copy(e),this.color.copy(e.color),this.map=e.map,this.lightMap=e.lightMap,this.lightMapIntensity=e.lightMapIntensity,this.aoMap=e.aoMap,this.aoMapIntensity=e.aoMapIntensity,this.specularMap=e.specularMap,this.alphaMap=e.alphaMap,this.envMap=e.envMap,this.envMapRotation.copy(e.envMapRotation),this.combine=e.combine,this.reflectivity=e.reflectivity,this.refractionRatio=e.refractionRatio,this.wireframe=e.wireframe,this.wireframeLinewidth=e.wireframeLinewidth,this.wireframeLinecap=e.wireframeLinecap,this.wireframeLinejoin=e.wireframeLinejoin,this.fog=e.fog,this}}const Et=new X,Cr=new it;class wt{constructor(e,t,n=!1){if(Array.isArray(e))throw new TypeError("THREE.BufferAttribute: array should be a Typed Array.");this.isBufferAttribute=!0,this.name="",this.array=e,this.itemSize=t,this.count=e!==void 0?e.length/t:0,this.normalized=n,this.usage=aa,this.updateRanges=[],this.gpuType=gn,this.version=0}onUploadCallback(){}set needsUpdate(e){e===!0&&this.version++}setUsage(e){return this.usage=e,this}addUpdateRange(e,t){this.updateRanges.push({start:e,count:t})}clearUpdateRanges(){this.updateRanges.length=0}copy(e){return this.name=e.name,this.array=new e.array.constructor(e.array),this.itemSize=e.itemSize,this.count=e.count,this.normalized=e.normalized,this.usage=e.usage,this.gpuType=e.gpuType,this}copyAt(e,t,n){e*=this.itemSize,n*=t.itemSize;for(let r=0,s=this.itemSize;r<s;r++)this.array[e+r]=t.array[n+r];return this}copyArray(e){return this.array.set(e),this}applyMatrix3(e){if(this.itemSize===2)for(let t=0,n=this.count;t<n;t++)Cr.fromBufferAttribute(this,t),Cr.applyMatrix3(e),this.setXY(t,Cr.x,Cr.y);else if(this.itemSize===3)for(let t=0,n=this.count;t<n;t++)Et.fromBufferAttribute(this,t),Et.applyMatrix3(e),this.setXYZ(t,Et.x,Et.y,Et.z);return this}applyMatrix4(e){for(let t=0,n=this.count;t<n;t++)Et.fromBufferAttribute(this,t),Et.applyMatrix4(e),this.setXYZ(t,Et.x,Et.y,Et.z);return this}applyNormalMatrix(e){for(let t=0,n=this.count;t<n;t++)Et.fromBufferAttribute(this,t),Et.applyNormalMatrix(e),this.setXYZ(t,Et.x,Et.y,Et.z);return this}transformDirection(e){for(let t=0,n=this.count;t<n;t++)Et.fromBufferAttribute(this,t),Et.transformDirection(e),this.setXYZ(t,Et.x,Et.y,Et.z);return this}set(e,t=0){return this.array.set(e,t),this}getComponent(e,t){let n=this.array[e*this.itemSize+t];return this.normalized&&(n=er(n,this.array)),n}setComponent(e,t,n){return this.normalized&&(n=Xt(n,this.array)),this.array[e*this.itemSize+t]=n,this}getX(e){let t=this.array[e*this.itemSize];return this.normalized&&(t=er(t,this.array)),t}setX(e,t){return this.normalized&&(t=Xt(t,this.array)),this.array[e*this.itemSize]=t,this}getY(e){let t=this.array[e*this.itemSize+1];return this.normalized&&(t=er(t,this.array)),t}setY(e,t){return this.normalized&&(t=Xt(t,this.array)),this.array[e*this.itemSize+1]=t,this}getZ(e){let t=this.array[e*this.itemSize+2];return this.normalized&&(t=er(t,this.array)),t}setZ(e,t){return this.normalized&&(t=Xt(t,this.array)),this.array[e*this.itemSize+2]=t,this}getW(e){let t=this.array[e*this.itemSize+3];return this.normalized&&(t=er(t,this.array)),t}setW(e,t){return this.normalized&&(t=Xt(t,this.array)),this.array[e*this.itemSize+3]=t,this}setXY(e,t,n){return e*=this.itemSize,this.normalized&&(t=Xt(t,this.array),n=Xt(n,this.array)),this.array[e+0]=t,this.array[e+1]=n,this}setXYZ(e,t,n,r){return e*=this.itemSize,this.normalized&&(t=Xt(t,this.array),n=Xt(n,this.array),r=Xt(r,this.array)),this.array[e+0]=t,this.array[e+1]=n,this.array[e+2]=r,this}setXYZW(e,t,n,r,s){return e*=this.itemSize,this.normalized&&(t=Xt(t,this.array),n=Xt(n,this.array),r=Xt(r,this.array),s=Xt(s,this.array)),this.array[e+0]=t,this.array[e+1]=n,this.array[e+2]=r,this.array[e+3]=s,this}onUpload(e){return this.onUploadCallback=e,this}clone(){return new this.constructor(this.array,this.itemSize).copy(this)}toJSON(){const e={itemSize:this.itemSize,type:this.array.constructor.name,array:Array.from(this.array),normalized:this.normalized};return this.name!==""&&(e.name=this.name),this.usage!==aa&&(e.usage=this.usage),e}}class Ul extends wt{constructor(e,t,n){super(new Uint16Array(e),t,n)}}class Fl extends wt{constructor(e,t,n){super(new Uint32Array(e),t,n)}}class Ye extends wt{constructor(e,t,n){super(new Float32Array(e),t,n)}}let qu=0;const an=new je,Ns=new nn,bi=new X,en=new Zn,rr=new Zn,Pt=new X;class Tt extends qi{constructor(){super(),this.isBufferGeometry=!0,Object.defineProperty(this,"id",{value:qu++}),this.uuid=gr(),this.name="",this.type="BufferGeometry",this.index=null,this.indirect=null,this.attributes={},this.morphAttributes={},this.morphTargetsRelative=!1,this.groups=[],this.boundingBox=null,this.boundingSphere=null,this.drawRange={start:0,count:1/0},this.userData={}}getIndex(){return this.index}setIndex(e){return Array.isArray(e)?this.index=new(Rl(e)?Fl:Ul)(e,1):this.index=e,this}setIndirect(e){return this.indirect=e,this}getIndirect(){return this.indirect}getAttribute(e){return this.attributes[e]}setAttribute(e,t){return this.attributes[e]=t,this}deleteAttribute(e){return delete this.attributes[e],this}hasAttribute(e){return this.attributes[e]!==void 0}addGroup(e,t,n=0){this.groups.push({start:e,count:t,materialIndex:n})}clearGroups(){this.groups=[]}setDrawRange(e,t){this.drawRange.start=e,this.drawRange.count=t}applyMatrix4(e){const t=this.attributes.position;t!==void 0&&(t.applyMatrix4(e),t.needsUpdate=!0);const n=this.attributes.normal;if(n!==void 0){const s=new qe().getNormalMatrix(e);n.applyNormalMatrix(s),n.needsUpdate=!0}const r=this.attributes.tangent;return r!==void 0&&(r.transformDirection(e),r.needsUpdate=!0),this.boundingBox!==null&&this.computeBoundingBox(),this.boundingSphere!==null&&this.computeBoundingSphere(),this}applyQuaternion(e){return an.makeRotationFromQuaternion(e),this.applyMatrix4(an),this}rotateX(e){return an.makeRotationX(e),this.applyMatrix4(an),this}rotateY(e){return an.makeRotationY(e),this.applyMatrix4(an),this}rotateZ(e){return an.makeRotationZ(e),this.applyMatrix4(an),this}translate(e,t,n){return an.makeTranslation(e,t,n),this.applyMatrix4(an),this}scale(e,t,n){return an.makeScale(e,t,n),this.applyMatrix4(an),this}lookAt(e){return Ns.lookAt(e),Ns.updateMatrix(),this.applyMatrix4(Ns.matrix),this}center(){return this.computeBoundingBox(),this.boundingBox.getCenter(bi).negate(),this.translate(bi.x,bi.y,bi.z),this}setFromPoints(e){const t=this.getAttribute("position");if(t===void 0){const n=[];for(let r=0,s=e.length;r<s;r++){const o=e[r];n.push(o.x,o.y,o.z||0)}this.setAttribute("position",new Ye(n,3))}else{const n=Math.min(e.length,t.count);for(let r=0;r<n;r++){const s=e[r];t.setXYZ(r,s.x,s.y,s.z||0)}e.length>t.count&&console.warn("THREE.BufferGeometry: Buffer size too small for points data. Use .dispose() and create a new geometry."),t.needsUpdate=!0}return this}computeBoundingBox(){this.boundingBox===null&&(this.boundingBox=new Zn);const e=this.attributes.position,t=this.morphAttributes.position;if(e&&e.isGLBufferAttribute){console.error("THREE.BufferGeometry.computeBoundingBox(): GLBufferAttribute requires a manual bounding box.",this),this.boundingBox.set(new X(-1/0,-1/0,-1/0),new X(1/0,1/0,1/0));return}if(e!==void 0){if(this.boundingBox.setFromBufferAttribute(e),t)for(let n=0,r=t.length;n<r;n++){const s=t[n];en.setFromBufferAttribute(s),this.morphTargetsRelative?(Pt.addVectors(this.boundingBox.min,en.min),this.boundingBox.expandByPoint(Pt),Pt.addVectors(this.boundingBox.max,en.max),this.boundingBox.expandByPoint(Pt)):(this.boundingBox.expandByPoint(en.min),this.boundingBox.expandByPoint(en.max))}}else this.boundingBox.makeEmpty();(isNaN(this.boundingBox.min.x)||isNaN(this.boundingBox.min.y)||isNaN(this.boundingBox.min.z))&&console.error('THREE.BufferGeometry.computeBoundingBox(): Computed min/max have NaN values. The "position" attribute is likely to have NaN values.',this)}computeBoundingSphere(){this.boundingSphere===null&&(this.boundingSphere=new Yi);const e=this.attributes.position,t=this.morphAttributes.position;if(e&&e.isGLBufferAttribute){console.error("THREE.BufferGeometry.computeBoundingSphere(): GLBufferAttribute requires a manual bounding sphere.",this),this.boundingSphere.set(new X,1/0);return}if(e){const n=this.boundingSphere.center;if(en.setFromBufferAttribute(e),t)for(let s=0,o=t.length;s<o;s++){const a=t[s];rr.setFromBufferAttribute(a),this.morphTargetsRelative?(Pt.addVectors(en.min,rr.min),en.expandByPoint(Pt),Pt.addVectors(en.max,rr.max),en.expandByPoint(Pt)):(en.expandByPoint(rr.min),en.expandByPoint(rr.max))}en.getCenter(n);let r=0;for(let s=0,o=e.count;s<o;s++)Pt.fromBufferAttribute(e,s),r=Math.max(r,n.distanceToSquared(Pt));if(t)for(let s=0,o=t.length;s<o;s++){const a=t[s],l=this.morphTargetsRelative;for(let u=0,c=a.count;u<c;u++)Pt.fromBufferAttribute(a,u),l&&(bi.fromBufferAttribute(e,u),Pt.add(bi)),r=Math.max(r,n.distanceToSquared(Pt))}this.boundingSphere.radius=Math.sqrt(r),isNaN(this.boundingSphere.radius)&&console.error('THREE.BufferGeometry.computeBoundingSphere(): Computed radius is NaN. The "position" attribute is likely to have NaN values.',this)}}computeTangents(){const e=this.index,t=this.attributes;if(e===null||t.position===void 0||t.normal===void 0||t.uv===void 0){console.error("THREE.BufferGeometry: .computeTangents() failed. Missing required attributes (index, position, normal or uv)");return}const n=t.position,r=t.normal,s=t.uv;this.hasAttribute("tangent")===!1&&this.setAttribute("tangent",new wt(new Float32Array(4*n.count),4));const o=this.getAttribute("tangent"),a=[],l=[];for(let A=0;A<n.count;A++)a[A]=new X,l[A]=new X;const u=new X,c=new X,h=new X,d=new it,m=new it,_=new it,M=new X,p=new X;function f(A,v,g){u.fromBufferAttribute(n,A),c.fromBufferAttribute(n,v),h.fromBufferAttribute(n,g),d.fromBufferAttribute(s,A),m.fromBufferAttribute(s,v),_.fromBufferAttribute(s,g),c.sub(u),h.sub(u),m.sub(d),_.sub(d);const y=1/(m.x*_.y-_.x*m.y);isFinite(y)&&(M.copy(c).multiplyScalar(_.y).addScaledVector(h,-m.y).multiplyScalar(y),p.copy(h).multiplyScalar(m.x).addScaledVector(c,-_.x).multiplyScalar(y),a[A].add(M),a[v].add(M),a[g].add(M),l[A].add(p),l[v].add(p),l[g].add(p))}let T=this.groups;T.length===0&&(T=[{start:0,count:e.count}]);for(let A=0,v=T.length;A<v;++A){const g=T[A],y=g.start,P=g.count;for(let U=y,B=y+P;U<B;U+=3)f(e.getX(U+0),e.getX(U+1),e.getX(U+2))}const w=new X,x=new X,L=new X,C=new X;function b(A){L.fromBufferAttribute(r,A),C.copy(L);const v=a[A];w.copy(v),w.sub(L.multiplyScalar(L.dot(v))).normalize(),x.crossVectors(C,v);const y=x.dot(l[A])<0?-1:1;o.setXYZW(A,w.x,w.y,w.z,y)}for(let A=0,v=T.length;A<v;++A){const g=T[A],y=g.start,P=g.count;for(let U=y,B=y+P;U<B;U+=3)b(e.getX(U+0)),b(e.getX(U+1)),b(e.getX(U+2))}}computeVertexNormals(){const e=this.index,t=this.getAttribute("position");if(t!==void 0){let n=this.getAttribute("normal");if(n===void 0)n=new wt(new Float32Array(t.count*3),3),this.setAttribute("normal",n);else for(let d=0,m=n.count;d<m;d++)n.setXYZ(d,0,0,0);const r=new X,s=new X,o=new X,a=new X,l=new X,u=new X,c=new X,h=new X;if(e)for(let d=0,m=e.count;d<m;d+=3){const _=e.getX(d+0),M=e.getX(d+1),p=e.getX(d+2);r.fromBufferAttribute(t,_),s.fromBufferAttribute(t,M),o.fromBufferAttribute(t,p),c.subVectors(o,s),h.subVectors(r,s),c.cross(h),a.fromBufferAttribute(n,_),l.fromBufferAttribute(n,M),u.fromBufferAttribute(n,p),a.add(c),l.add(c),u.add(c),n.setXYZ(_,a.x,a.y,a.z),n.setXYZ(M,l.x,l.y,l.z),n.setXYZ(p,u.x,u.y,u.z)}else for(let d=0,m=t.count;d<m;d+=3)r.fromBufferAttribute(t,d+0),s.fromBufferAttribute(t,d+1),o.fromBufferAttribute(t,d+2),c.subVectors(o,s),h.subVectors(r,s),c.cross(h),n.setXYZ(d+0,c.x,c.y,c.z),n.setXYZ(d+1,c.x,c.y,c.z),n.setXYZ(d+2,c.x,c.y,c.z);this.normalizeNormals(),n.needsUpdate=!0}}normalizeNormals(){const e=this.attributes.normal;for(let t=0,n=e.count;t<n;t++)Pt.fromBufferAttribute(e,t),Pt.normalize(),e.setXYZ(t,Pt.x,Pt.y,Pt.z)}toNonIndexed(){function e(a,l){const u=a.array,c=a.itemSize,h=a.normalized,d=new u.constructor(l.length*c);let m=0,_=0;for(let M=0,p=l.length;M<p;M++){a.isInterleavedBufferAttribute?m=l[M]*a.data.stride+a.offset:m=l[M]*c;for(let f=0;f<c;f++)d[_++]=u[m++]}return new wt(d,c,h)}if(this.index===null)return console.warn("THREE.BufferGeometry.toNonIndexed(): BufferGeometry is already non-indexed."),this;const t=new Tt,n=this.index.array,r=this.attributes;for(const a in r){const l=r[a],u=e(l,n);t.setAttribute(a,u)}const s=this.morphAttributes;for(const a in s){const l=[],u=s[a];for(let c=0,h=u.length;c<h;c++){const d=u[c],m=e(d,n);l.push(m)}t.morphAttributes[a]=l}t.morphTargetsRelative=this.morphTargetsRelative;const o=this.groups;for(let a=0,l=o.length;a<l;a++){const u=o[a];t.addGroup(u.start,u.count,u.materialIndex)}return t}toJSON(){const e={metadata:{version:4.6,type:"BufferGeometry",generator:"BufferGeometry.toJSON"}};if(e.uuid=this.uuid,e.type=this.type,this.name!==""&&(e.name=this.name),Object.keys(this.userData).length>0&&(e.userData=this.userData),this.parameters!==void 0){const l=this.parameters;for(const u in l)l[u]!==void 0&&(e[u]=l[u]);return e}e.data={attributes:{}};const t=this.index;t!==null&&(e.data.index={type:t.array.constructor.name,array:Array.prototype.slice.call(t.array)});const n=this.attributes;for(const l in n){const u=n[l];e.data.attributes[l]=u.toJSON(e.data)}const r={};let s=!1;for(const l in this.morphAttributes){const u=this.morphAttributes[l],c=[];for(let h=0,d=u.length;h<d;h++){const m=u[h];c.push(m.toJSON(e.data))}c.length>0&&(r[l]=c,s=!0)}s&&(e.data.morphAttributes=r,e.data.morphTargetsRelative=this.morphTargetsRelative);const o=this.groups;o.length>0&&(e.data.groups=JSON.parse(JSON.stringify(o)));const a=this.boundingSphere;return a!==null&&(e.data.boundingSphere={center:a.center.toArray(),radius:a.radius}),e}clone(){return new this.constructor().copy(this)}copy(e){this.index=null,this.attributes={},this.morphAttributes={},this.groups=[],this.boundingBox=null,this.boundingSphere=null;const t={};this.name=e.name;const n=e.index;n!==null&&this.setIndex(n.clone(t));const r=e.attributes;for(const u in r){const c=r[u];this.setAttribute(u,c.clone(t))}const s=e.morphAttributes;for(const u in s){const c=[],h=s[u];for(let d=0,m=h.length;d<m;d++)c.push(h[d].clone(t));this.morphAttributes[u]=c}this.morphTargetsRelative=e.morphTargetsRelative;const o=e.groups;for(let u=0,c=o.length;u<c;u++){const h=o[u];this.addGroup(h.start,h.count,h.materialIndex)}const a=e.boundingBox;a!==null&&(this.boundingBox=a.clone());const l=e.boundingSphere;return l!==null&&(this.boundingSphere=l.clone()),this.drawRange.start=e.drawRange.start,this.drawRange.count=e.drawRange.count,this.userData=e.userData,this}dispose(){this.dispatchEvent({type:"dispose"})}}const Sa=new je,ti=new Bu,Pr=new Yi,ya=new X,Lr=new X,Dr=new X,Ir=new X,Os=new X,Ur=new X,Ea=new X,Fr=new X;class zt extends nn{constructor(e=new Tt,t=new Il){super(),this.isMesh=!0,this.type="Mesh",this.geometry=e,this.material=t,this.updateMorphTargets()}copy(e,t){return super.copy(e,t),e.morphTargetInfluences!==void 0&&(this.morphTargetInfluences=e.morphTargetInfluences.slice()),e.morphTargetDictionary!==void 0&&(this.morphTargetDictionary=Object.assign({},e.morphTargetDictionary)),this.material=Array.isArray(e.material)?e.material.slice():e.material,this.geometry=e.geometry,this}updateMorphTargets(){const t=this.geometry.morphAttributes,n=Object.keys(t);if(n.length>0){const r=t[n[0]];if(r!==void 0){this.morphTargetInfluences=[],this.morphTargetDictionary={};for(let s=0,o=r.length;s<o;s++){const a=r[s].name||String(s);this.morphTargetInfluences.push(0),this.morphTargetDictionary[a]=s}}}}getVertexPosition(e,t){const n=this.geometry,r=n.attributes.position,s=n.morphAttributes.position,o=n.morphTargetsRelative;t.fromBufferAttribute(r,e);const a=this.morphTargetInfluences;if(s&&a){Ur.set(0,0,0);for(let l=0,u=s.length;l<u;l++){const c=a[l],h=s[l];c!==0&&(Os.fromBufferAttribute(h,e),o?Ur.addScaledVector(Os,c):Ur.addScaledVector(Os.sub(t),c))}t.add(Ur)}return t}raycast(e,t){const n=this.geometry,r=this.material,s=this.matrixWorld;r!==void 0&&(n.boundingSphere===null&&n.computeBoundingSphere(),Pr.copy(n.boundingSphere),Pr.applyMatrix4(s),ti.copy(e.ray).recast(e.near),!(Pr.containsPoint(ti.origin)===!1&&(ti.intersectSphere(Pr,ya)===null||ti.origin.distanceToSquared(ya)>(e.far-e.near)**2))&&(Sa.copy(s).invert(),ti.copy(e.ray).applyMatrix4(Sa),!(n.boundingBox!==null&&ti.intersectsBox(n.boundingBox)===!1)&&this._computeIntersections(e,t,ti)))}_computeIntersections(e,t,n){let r;const s=this.geometry,o=this.material,a=s.index,l=s.attributes.position,u=s.attributes.uv,c=s.attributes.uv1,h=s.attributes.normal,d=s.groups,m=s.drawRange;if(a!==null)if(Array.isArray(o))for(let _=0,M=d.length;_<M;_++){const p=d[_],f=o[p.materialIndex],T=Math.max(p.start,m.start),w=Math.min(a.count,Math.min(p.start+p.count,m.start+m.count));for(let x=T,L=w;x<L;x+=3){const C=a.getX(x),b=a.getX(x+1),A=a.getX(x+2);r=Nr(this,f,e,n,u,c,h,C,b,A),r&&(r.faceIndex=Math.floor(x/3),r.face.materialIndex=p.materialIndex,t.push(r))}}else{const _=Math.max(0,m.start),M=Math.min(a.count,m.start+m.count);for(let p=_,f=M;p<f;p+=3){const T=a.getX(p),w=a.getX(p+1),x=a.getX(p+2);r=Nr(this,o,e,n,u,c,h,T,w,x),r&&(r.faceIndex=Math.floor(p/3),t.push(r))}}else if(l!==void 0)if(Array.isArray(o))for(let _=0,M=d.length;_<M;_++){const p=d[_],f=o[p.materialIndex],T=Math.max(p.start,m.start),w=Math.min(l.count,Math.min(p.start+p.count,m.start+m.count));for(let x=T,L=w;x<L;x+=3){const C=x,b=x+1,A=x+2;r=Nr(this,f,e,n,u,c,h,C,b,A),r&&(r.faceIndex=Math.floor(x/3),r.face.materialIndex=p.materialIndex,t.push(r))}}else{const _=Math.max(0,m.start),M=Math.min(l.count,m.start+m.count);for(let p=_,f=M;p<f;p+=3){const T=p,w=p+1,x=p+2;r=Nr(this,o,e,n,u,c,h,T,w,x),r&&(r.faceIndex=Math.floor(p/3),t.push(r))}}}}function Yu(i,e,t,n,r,s,o,a){let l;if(e.side===$t?l=n.intersectTriangle(o,s,r,!0,a):l=n.intersectTriangle(r,s,o,e.side===On,a),l===null)return null;Fr.copy(a),Fr.applyMatrix4(i.matrixWorld);const u=t.ray.origin.distanceTo(Fr);return u<t.near||u>t.far?null:{distance:u,point:Fr.clone(),object:i}}function Nr(i,e,t,n,r,s,o,a,l,u){i.getVertexPosition(a,Lr),i.getVertexPosition(l,Dr),i.getVertexPosition(u,Ir);const c=Yu(i,e,t,n,Lr,Dr,Ir,Ea);if(c){const h=new X;mn.getBarycoord(Ea,Lr,Dr,Ir,h),r&&(c.uv=mn.getInterpolatedAttribute(r,a,l,u,h,new it)),s&&(c.uv1=mn.getInterpolatedAttribute(s,a,l,u,h,new it)),o&&(c.normal=mn.getInterpolatedAttribute(o,a,l,u,h,new X),c.normal.dot(n.direction)>0&&c.normal.multiplyScalar(-1));const d={a,b:l,c:u,normal:new X,materialIndex:0};mn.getNormal(Lr,Dr,Ir,d.normal),c.face=d,c.barycoord=h}return c}class ft extends Tt{constructor(e=1,t=1,n=1,r=1,s=1,o=1){super(),this.type="BoxGeometry",this.parameters={width:e,height:t,depth:n,widthSegments:r,heightSegments:s,depthSegments:o};const a=this;r=Math.floor(r),s=Math.floor(s),o=Math.floor(o);const l=[],u=[],c=[],h=[];let d=0,m=0;_("z","y","x",-1,-1,n,t,e,o,s,0),_("z","y","x",1,-1,n,t,-e,o,s,1),_("x","z","y",1,1,e,n,t,r,o,2),_("x","z","y",1,-1,e,n,-t,r,o,3),_("x","y","z",1,-1,e,t,n,r,s,4),_("x","y","z",-1,-1,e,t,-n,r,s,5),this.setIndex(l),this.setAttribute("position",new Ye(u,3)),this.setAttribute("normal",new Ye(c,3)),this.setAttribute("uv",new Ye(h,2));function _(M,p,f,T,w,x,L,C,b,A,v){const g=x/b,y=L/A,P=x/2,U=L/2,B=C/2,V=b+1,W=A+1;let oe=0,D=0;const N=new X;for(let $=0;$<W;$++){const Z=$*y-U;for(let G=0;G<V;G++){const ne=G*g-P;N[M]=ne*T,N[p]=Z*w,N[f]=B,u.push(N.x,N.y,N.z),N[M]=0,N[p]=0,N[f]=C>0?1:-1,c.push(N.x,N.y,N.z),h.push(G/b),h.push(1-$/A),oe+=1}}for(let $=0;$<A;$++)for(let Z=0;Z<b;Z++){const G=d+Z+V*$,ne=d+Z+V*($+1),F=d+(Z+1)+V*($+1),j=d+(Z+1)+V*$;l.push(G,ne,j),l.push(ne,F,j),D+=6}a.addGroup(m,D,v),m+=D,d+=oe}}copy(e){return super.copy(e),this.parameters=Object.assign({},e.parameters),this}static fromJSON(e){return new ft(e.width,e.height,e.depth,e.widthSegments,e.heightSegments,e.depthSegments)}}function Wi(i){const e={};for(const t in i){e[t]={};for(const n in i[t]){const r=i[t][n];r&&(r.isColor||r.isMatrix3||r.isMatrix4||r.isVector2||r.isVector3||r.isVector4||r.isTexture||r.isQuaternion)?r.isRenderTargetTexture?(console.warn("UniformsUtils: Textures of render targets cannot be cloned via cloneUniforms() or mergeUniforms()."),e[t][n]=null):e[t][n]=r.clone():Array.isArray(r)?e[t][n]=r.slice():e[t][n]=r}}return e}function kt(i){const e={};for(let t=0;t<i.length;t++){const n=Wi(i[t]);for(const r in n)e[r]=n[r]}return e}function Ku(i){const e=[];for(let t=0;t<i.length;t++)e.push(i[t].clone());return e}function Nl(i){const e=i.getRenderTarget();return e===null?i.outputColorSpace:e.isXRRenderTarget===!0?e.texture.colorSpace:nt.workingColorSpace}const $u={clone:Wi,merge:kt};var ju=`void main() {
	gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 );
}`,Zu=`void main() {
	gl_FragColor = vec4( 1.0, 0.0, 0.0, 1.0 );
}`;class At extends cs{constructor(e){super(),this.isShaderMaterial=!0,this.type="ShaderMaterial",this.defines={},this.uniforms={},this.uniformsGroups=[],this.vertexShader=ju,this.fragmentShader=Zu,this.linewidth=1,this.wireframe=!1,this.wireframeLinewidth=1,this.fog=!1,this.lights=!1,this.clipping=!1,this.forceSinglePass=!0,this.extensions={clipCullDistance:!1,multiDraw:!1},this.defaultAttributeValues={color:[1,1,1],uv:[0,0],uv1:[0,0]},this.index0AttributeName=void 0,this.uniformsNeedUpdate=!1,this.glslVersion=null,e!==void 0&&this.setValues(e)}copy(e){return super.copy(e),this.fragmentShader=e.fragmentShader,this.vertexShader=e.vertexShader,this.uniforms=Wi(e.uniforms),this.uniformsGroups=Ku(e.uniformsGroups),this.defines=Object.assign({},e.defines),this.wireframe=e.wireframe,this.wireframeLinewidth=e.wireframeLinewidth,this.fog=e.fog,this.lights=e.lights,this.clipping=e.clipping,this.extensions=Object.assign({},e.extensions),this.glslVersion=e.glslVersion,this}toJSON(e){const t=super.toJSON(e);t.glslVersion=this.glslVersion,t.uniforms={};for(const r in this.uniforms){const o=this.uniforms[r].value;o&&o.isTexture?t.uniforms[r]={type:"t",value:o.toJSON(e).uuid}:o&&o.isColor?t.uniforms[r]={type:"c",value:o.getHex()}:o&&o.isVector2?t.uniforms[r]={type:"v2",value:o.toArray()}:o&&o.isVector3?t.uniforms[r]={type:"v3",value:o.toArray()}:o&&o.isVector4?t.uniforms[r]={type:"v4",value:o.toArray()}:o&&o.isMatrix3?t.uniforms[r]={type:"m3",value:o.toArray()}:o&&o.isMatrix4?t.uniforms[r]={type:"m4",value:o.toArray()}:t.uniforms[r]={value:o}}Object.keys(this.defines).length>0&&(t.defines=this.defines),t.vertexShader=this.vertexShader,t.fragmentShader=this.fragmentShader,t.lights=this.lights,t.clipping=this.clipping;const n={};for(const r in this.extensions)this.extensions[r]===!0&&(n[r]=!0);return Object.keys(n).length>0&&(t.extensions=n),t}}class Ol extends nn{constructor(){super(),this.isCamera=!0,this.type="Camera",this.matrixWorldInverse=new je,this.projectionMatrix=new je,this.projectionMatrixInverse=new je,this.coordinateSystem=Un}copy(e,t){return super.copy(e,t),this.matrixWorldInverse.copy(e.matrixWorldInverse),this.projectionMatrix.copy(e.projectionMatrix),this.projectionMatrixInverse.copy(e.projectionMatrixInverse),this.coordinateSystem=e.coordinateSystem,this}getWorldDirection(e){return super.getWorldDirection(e).negate()}updateMatrixWorld(e){super.updateMatrixWorld(e),this.matrixWorldInverse.copy(this.matrixWorld).invert()}updateWorldMatrix(e,t){super.updateWorldMatrix(e,t),this.matrixWorldInverse.copy(this.matrixWorld).invert()}clone(){return new this.constructor().copy(this)}}const Xn=new X,wa=new it,Ta=new it;class ln extends Ol{constructor(e=50,t=1,n=.1,r=2e3){super(),this.isPerspectiveCamera=!0,this.type="PerspectiveCamera",this.fov=e,this.zoom=1,this.near=n,this.far=r,this.focus=10,this.aspect=t,this.view=null,this.filmGauge=35,this.filmOffset=0,this.updateProjectionMatrix()}copy(e,t){return super.copy(e,t),this.fov=e.fov,this.zoom=e.zoom,this.near=e.near,this.far=e.far,this.focus=e.focus,this.aspect=e.aspect,this.view=e.view===null?null:Object.assign({},e.view),this.filmGauge=e.filmGauge,this.filmOffset=e.filmOffset,this}setFocalLength(e){const t=.5*this.getFilmHeight()/e;this.fov=Io*2*Math.atan(t),this.updateProjectionMatrix()}getFocalLength(){const e=Math.tan(vs*.5*this.fov);return .5*this.getFilmHeight()/e}getEffectiveFOV(){return Io*2*Math.atan(Math.tan(vs*.5*this.fov)/this.zoom)}getFilmWidth(){return this.filmGauge*Math.min(this.aspect,1)}getFilmHeight(){return this.filmGauge/Math.max(this.aspect,1)}getViewBounds(e,t,n){Xn.set(-1,-1,.5).applyMatrix4(this.projectionMatrixInverse),t.set(Xn.x,Xn.y).multiplyScalar(-e/Xn.z),Xn.set(1,1,.5).applyMatrix4(this.projectionMatrixInverse),n.set(Xn.x,Xn.y).multiplyScalar(-e/Xn.z)}getViewSize(e,t){return this.getViewBounds(e,wa,Ta),t.subVectors(Ta,wa)}setViewOffset(e,t,n,r,s,o){this.aspect=e/t,this.view===null&&(this.view={enabled:!0,fullWidth:1,fullHeight:1,offsetX:0,offsetY:0,width:1,height:1}),this.view.enabled=!0,this.view.fullWidth=e,this.view.fullHeight=t,this.view.offsetX=n,this.view.offsetY=r,this.view.width=s,this.view.height=o,this.updateProjectionMatrix()}clearViewOffset(){this.view!==null&&(this.view.enabled=!1),this.updateProjectionMatrix()}updateProjectionMatrix(){const e=this.near;let t=e*Math.tan(vs*.5*this.fov)/this.zoom,n=2*t,r=this.aspect*n,s=-.5*r;const o=this.view;if(this.view!==null&&this.view.enabled){const l=o.fullWidth,u=o.fullHeight;s+=o.offsetX*r/l,t-=o.offsetY*n/u,r*=o.width/l,n*=o.height/u}const a=this.filmOffset;a!==0&&(s+=e*a/this.getFilmWidth()),this.projectionMatrix.makePerspective(s,s+r,t,t-n,e,this.far,this.coordinateSystem),this.projectionMatrixInverse.copy(this.projectionMatrix).invert()}toJSON(e){const t=super.toJSON(e);return t.object.fov=this.fov,t.object.zoom=this.zoom,t.object.near=this.near,t.object.far=this.far,t.object.focus=this.focus,t.object.aspect=this.aspect,this.view!==null&&(t.object.view=Object.assign({},this.view)),t.object.filmGauge=this.filmGauge,t.object.filmOffset=this.filmOffset,t}}const Ai=-90,Ri=1;class Ju extends nn{constructor(e,t,n){super(),this.type="CubeCamera",this.renderTarget=n,this.coordinateSystem=null,this.activeMipmapLevel=0;const r=new ln(Ai,Ri,e,t);r.layers=this.layers,this.add(r);const s=new ln(Ai,Ri,e,t);s.layers=this.layers,this.add(s);const o=new ln(Ai,Ri,e,t);o.layers=this.layers,this.add(o);const a=new ln(Ai,Ri,e,t);a.layers=this.layers,this.add(a);const l=new ln(Ai,Ri,e,t);l.layers=this.layers,this.add(l);const u=new ln(Ai,Ri,e,t);u.layers=this.layers,this.add(u)}updateCoordinateSystem(){const e=this.coordinateSystem,t=this.children.concat(),[n,r,s,o,a,l]=t;for(const u of t)this.remove(u);if(e===Un)n.up.set(0,1,0),n.lookAt(1,0,0),r.up.set(0,1,0),r.lookAt(-1,0,0),s.up.set(0,0,-1),s.lookAt(0,1,0),o.up.set(0,0,1),o.lookAt(0,-1,0),a.up.set(0,1,0),a.lookAt(0,0,1),l.up.set(0,1,0),l.lookAt(0,0,-1);else if(e===ss)n.up.set(0,-1,0),n.lookAt(-1,0,0),r.up.set(0,-1,0),r.lookAt(1,0,0),s.up.set(0,0,1),s.lookAt(0,1,0),o.up.set(0,0,-1),o.lookAt(0,-1,0),a.up.set(0,-1,0),a.lookAt(0,0,1),l.up.set(0,-1,0),l.lookAt(0,0,-1);else throw new Error("THREE.CubeCamera.updateCoordinateSystem(): Invalid coordinate system: "+e);for(const u of t)this.add(u),u.updateMatrixWorld()}update(e,t){this.parent===null&&this.updateMatrixWorld();const{renderTarget:n,activeMipmapLevel:r}=this;this.coordinateSystem!==e.coordinateSystem&&(this.coordinateSystem=e.coordinateSystem,this.updateCoordinateSystem());const[s,o,a,l,u,c]=this.children,h=e.getRenderTarget(),d=e.getActiveCubeFace(),m=e.getActiveMipmapLevel(),_=e.xr.enabled;e.xr.enabled=!1;const M=n.texture.generateMipmaps;n.texture.generateMipmaps=!1,e.setRenderTarget(n,0,r),e.render(t,s),e.setRenderTarget(n,1,r),e.render(t,o),e.setRenderTarget(n,2,r),e.render(t,a),e.setRenderTarget(n,3,r),e.render(t,l),e.setRenderTarget(n,4,r),e.render(t,u),n.texture.generateMipmaps=M,e.setRenderTarget(n,5,r),e.render(t,c),e.setRenderTarget(h,d,m),e.xr.enabled=_,n.texture.needsPMREMUpdate=!0}}class Bl extends Gt{constructor(e,t,n,r,s,o,a,l,u,c){e=e!==void 0?e:[],t=t!==void 0?t:ki,super(e,t,n,r,s,o,a,l,u,c),this.isCubeTexture=!0,this.flipY=!1}get images(){return this.image}set images(e){this.image=e}}class Qu extends fi{constructor(e=1,t={}){super(e,e,t),this.isWebGLCubeRenderTarget=!0;const n={width:e,height:e,depth:1},r=[n,n,n,n,n,n];this.texture=new Bl(r,t.mapping,t.wrapS,t.wrapT,t.magFilter,t.minFilter,t.format,t.type,t.anisotropy,t.colorSpace),this.texture.isRenderTargetTexture=!0,this.texture.generateMipmaps=t.generateMipmaps!==void 0?t.generateMipmaps:!1,this.texture.minFilter=t.minFilter!==void 0?t.minFilter:cn}fromEquirectangularTexture(e,t){this.texture.type=t.type,this.texture.colorSpace=t.colorSpace,this.texture.generateMipmaps=t.generateMipmaps,this.texture.minFilter=t.minFilter,this.texture.magFilter=t.magFilter;const n={uniforms:{tEquirect:{value:null}},vertexShader:`

				varying vec3 vWorldDirection;

				vec3 transformDirection( in vec3 dir, in mat4 matrix ) {

					return normalize( ( matrix * vec4( dir, 0.0 ) ).xyz );

				}

				void main() {

					vWorldDirection = transformDirection( position, modelMatrix );

					#include <begin_vertex>
					#include <project_vertex>

				}
			`,fragmentShader:`

				uniform sampler2D tEquirect;

				varying vec3 vWorldDirection;

				#include <common>

				void main() {

					vec3 direction = normalize( vWorldDirection );

					vec2 sampleUV = equirectUv( direction );

					gl_FragColor = texture2D( tEquirect, sampleUV );

				}
			`},r=new ft(5,5,5),s=new At({name:"CubemapFromEquirect",uniforms:Wi(n.uniforms),vertexShader:n.vertexShader,fragmentShader:n.fragmentShader,side:$t,blending:jn});s.uniforms.tEquirect.value=t;const o=new zt(r,s),a=t.minFilter;return t.minFilter===Kn&&(t.minFilter=cn),new Ju(1,10,this).update(e,o),t.minFilter=a,o.geometry.dispose(),o.material.dispose(),this}clear(e,t,n,r){const s=e.getRenderTarget();for(let o=0;o<6;o++)e.setRenderTarget(this,o),e.clear(t,n,r);e.setRenderTarget(s)}}class eh extends nn{constructor(){super(),this.isScene=!0,this.type="Scene",this.background=null,this.environment=null,this.fog=null,this.backgroundBlurriness=0,this.backgroundIntensity=1,this.backgroundRotation=new yn,this.environmentIntensity=1,this.environmentRotation=new yn,this.overrideMaterial=null,typeof __THREE_DEVTOOLS__<"u"&&__THREE_DEVTOOLS__.dispatchEvent(new CustomEvent("observe",{detail:this}))}copy(e,t){return super.copy(e,t),e.background!==null&&(this.background=e.background.clone()),e.environment!==null&&(this.environment=e.environment.clone()),e.fog!==null&&(this.fog=e.fog.clone()),this.backgroundBlurriness=e.backgroundBlurriness,this.backgroundIntensity=e.backgroundIntensity,this.backgroundRotation.copy(e.backgroundRotation),this.environmentIntensity=e.environmentIntensity,this.environmentRotation.copy(e.environmentRotation),e.overrideMaterial!==null&&(this.overrideMaterial=e.overrideMaterial.clone()),this.matrixAutoUpdate=e.matrixAutoUpdate,this}toJSON(e){const t=super.toJSON(e);return this.fog!==null&&(t.object.fog=this.fog.toJSON()),this.backgroundBlurriness>0&&(t.object.backgroundBlurriness=this.backgroundBlurriness),this.backgroundIntensity!==1&&(t.object.backgroundIntensity=this.backgroundIntensity),t.object.backgroundRotation=this.backgroundRotation.toArray(),this.environmentIntensity!==1&&(t.object.environmentIntensity=this.environmentIntensity),t.object.environmentRotation=this.environmentRotation.toArray(),t}}class $o extends Gt{constructor(e=null,t=1,n=1,r,s,o,a,l,u=Dt,c=Dt,h,d){super(null,o,a,l,u,c,r,s,h,d),this.isDataTexture=!0,this.image={data:e,width:t,height:n},this.generateMipmaps=!1,this.flipY=!1,this.unpackAlignment=1}}class pr extends wt{constructor(e,t,n,r=1){super(e,t,n),this.isInstancedBufferAttribute=!0,this.meshPerAttribute=r}copy(e){return super.copy(e),this.meshPerAttribute=e.meshPerAttribute,this}toJSON(){const e=super.toJSON();return e.meshPerAttribute=this.meshPerAttribute,e.isInstancedBufferAttribute=!0,e}}const Ci=new je,ba=new je,Or=[],Aa=new Zn,th=new je,sr=new zt,or=new Yi;class Uo extends zt{constructor(e,t,n){super(e,t),this.isInstancedMesh=!0,this.instanceMatrix=new pr(new Float32Array(n*16),16),this.instanceColor=null,this.morphTexture=null,this.count=n,this.boundingBox=null,this.boundingSphere=null;for(let r=0;r<n;r++)this.setMatrixAt(r,th)}computeBoundingBox(){const e=this.geometry,t=this.count;this.boundingBox===null&&(this.boundingBox=new Zn),e.boundingBox===null&&e.computeBoundingBox(),this.boundingBox.makeEmpty();for(let n=0;n<t;n++)this.getMatrixAt(n,Ci),Aa.copy(e.boundingBox).applyMatrix4(Ci),this.boundingBox.union(Aa)}computeBoundingSphere(){const e=this.geometry,t=this.count;this.boundingSphere===null&&(this.boundingSphere=new Yi),e.boundingSphere===null&&e.computeBoundingSphere(),this.boundingSphere.makeEmpty();for(let n=0;n<t;n++)this.getMatrixAt(n,Ci),or.copy(e.boundingSphere).applyMatrix4(Ci),this.boundingSphere.union(or)}copy(e,t){return super.copy(e,t),this.instanceMatrix.copy(e.instanceMatrix),e.morphTexture!==null&&(this.morphTexture=e.morphTexture.clone()),e.instanceColor!==null&&(this.instanceColor=e.instanceColor.clone()),this.count=e.count,e.boundingBox!==null&&(this.boundingBox=e.boundingBox.clone()),e.boundingSphere!==null&&(this.boundingSphere=e.boundingSphere.clone()),this}getColorAt(e,t){t.fromArray(this.instanceColor.array,e*3)}getMatrixAt(e,t){t.fromArray(this.instanceMatrix.array,e*16)}getMorphAt(e,t){const n=t.morphTargetInfluences,r=this.morphTexture.source.data.data,s=n.length+1,o=e*s+1;for(let a=0;a<n.length;a++)n[a]=r[o+a]}raycast(e,t){const n=this.matrixWorld,r=this.count;if(sr.geometry=this.geometry,sr.material=this.material,sr.material!==void 0&&(this.boundingSphere===null&&this.computeBoundingSphere(),or.copy(this.boundingSphere),or.applyMatrix4(n),e.ray.intersectsSphere(or)!==!1))for(let s=0;s<r;s++){this.getMatrixAt(s,Ci),ba.multiplyMatrices(n,Ci),sr.matrixWorld=ba,sr.raycast(e,Or);for(let o=0,a=Or.length;o<a;o++){const l=Or[o];l.instanceId=s,l.object=this,t.push(l)}Or.length=0}}setColorAt(e,t){this.instanceColor===null&&(this.instanceColor=new pr(new Float32Array(this.instanceMatrix.count*3).fill(1),3)),t.toArray(this.instanceColor.array,e*3)}setMatrixAt(e,t){t.toArray(this.instanceMatrix.array,e*16)}setMorphAt(e,t){const n=t.morphTargetInfluences,r=n.length+1;this.morphTexture===null&&(this.morphTexture=new $o(new Float32Array(r*this.count),r,this.count,Xo,gn));const s=this.morphTexture.source.data.data;let o=0;for(let u=0;u<n.length;u++)o+=n[u];const a=this.geometry.morphTargetsRelative?1:1-o,l=r*e;s[l]=a,s.set(n,l+1)}updateMorphTargets(){}dispose(){return this.dispatchEvent({type:"dispose"}),this.morphTexture!==null&&(this.morphTexture.dispose(),this.morphTexture=null),this}}const Bs=new X,nh=new X,ih=new qe;class oi{constructor(e=new X(1,0,0),t=0){this.isPlane=!0,this.normal=e,this.constant=t}set(e,t){return this.normal.copy(e),this.constant=t,this}setComponents(e,t,n,r){return this.normal.set(e,t,n),this.constant=r,this}setFromNormalAndCoplanarPoint(e,t){return this.normal.copy(e),this.constant=-t.dot(this.normal),this}setFromCoplanarPoints(e,t,n){const r=Bs.subVectors(n,t).cross(nh.subVectors(e,t)).normalize();return this.setFromNormalAndCoplanarPoint(r,e),this}copy(e){return this.normal.copy(e.normal),this.constant=e.constant,this}normalize(){const e=1/this.normal.length();return this.normal.multiplyScalar(e),this.constant*=e,this}negate(){return this.constant*=-1,this.normal.negate(),this}distanceToPoint(e){return this.normal.dot(e)+this.constant}distanceToSphere(e){return this.distanceToPoint(e.center)-e.radius}projectPoint(e,t){return t.copy(e).addScaledVector(this.normal,-this.distanceToPoint(e))}intersectLine(e,t){const n=e.delta(Bs),r=this.normal.dot(n);if(r===0)return this.distanceToPoint(e.start)===0?t.copy(e.start):null;const s=-(e.start.dot(this.normal)+this.constant)/r;return s<0||s>1?null:t.copy(e.start).addScaledVector(n,s)}intersectsLine(e){const t=this.distanceToPoint(e.start),n=this.distanceToPoint(e.end);return t<0&&n>0||n<0&&t>0}intersectsBox(e){return e.intersectsPlane(this)}intersectsSphere(e){return e.intersectsPlane(this)}coplanarPoint(e){return e.copy(this.normal).multiplyScalar(-this.constant)}applyMatrix4(e,t){const n=t||ih.getNormalMatrix(e),r=this.coplanarPoint(Bs).applyMatrix4(e),s=this.normal.applyMatrix3(n).normalize();return this.constant=-r.dot(s),this}translate(e){return this.constant-=e.dot(this.normal),this}equals(e){return e.normal.equals(this.normal)&&e.constant===this.constant}clone(){return new this.constructor().copy(this)}}const ni=new Yi,Br=new X;class kl{constructor(e=new oi,t=new oi,n=new oi,r=new oi,s=new oi,o=new oi){this.planes=[e,t,n,r,s,o]}set(e,t,n,r,s,o){const a=this.planes;return a[0].copy(e),a[1].copy(t),a[2].copy(n),a[3].copy(r),a[4].copy(s),a[5].copy(o),this}copy(e){const t=this.planes;for(let n=0;n<6;n++)t[n].copy(e.planes[n]);return this}setFromProjectionMatrix(e,t=Un){const n=this.planes,r=e.elements,s=r[0],o=r[1],a=r[2],l=r[3],u=r[4],c=r[5],h=r[6],d=r[7],m=r[8],_=r[9],M=r[10],p=r[11],f=r[12],T=r[13],w=r[14],x=r[15];if(n[0].setComponents(l-s,d-u,p-m,x-f).normalize(),n[1].setComponents(l+s,d+u,p+m,x+f).normalize(),n[2].setComponents(l+o,d+c,p+_,x+T).normalize(),n[3].setComponents(l-o,d-c,p-_,x-T).normalize(),n[4].setComponents(l-a,d-h,p-M,x-w).normalize(),t===Un)n[5].setComponents(l+a,d+h,p+M,x+w).normalize();else if(t===ss)n[5].setComponents(a,h,M,w).normalize();else throw new Error("THREE.Frustum.setFromProjectionMatrix(): Invalid coordinate system: "+t);return this}intersectsObject(e){if(e.boundingSphere!==void 0)e.boundingSphere===null&&e.computeBoundingSphere(),ni.copy(e.boundingSphere).applyMatrix4(e.matrixWorld);else{const t=e.geometry;t.boundingSphere===null&&t.computeBoundingSphere(),ni.copy(t.boundingSphere).applyMatrix4(e.matrixWorld)}return this.intersectsSphere(ni)}intersectsSprite(e){return ni.center.set(0,0,0),ni.radius=.7071067811865476,ni.applyMatrix4(e.matrixWorld),this.intersectsSphere(ni)}intersectsSphere(e){const t=this.planes,n=e.center,r=-e.radius;for(let s=0;s<6;s++)if(t[s].distanceToPoint(n)<r)return!1;return!0}intersectsBox(e){const t=this.planes;for(let n=0;n<6;n++){const r=t[n];if(Br.x=r.normal.x>0?e.max.x:e.min.x,Br.y=r.normal.y>0?e.max.y:e.min.y,Br.z=r.normal.z>0?e.max.z:e.min.z,r.distanceToPoint(Br)<0)return!1}return!0}containsPoint(e){const t=this.planes;for(let n=0;n<6;n++)if(t[n].distanceToPoint(e)<0)return!1;return!0}clone(){return new this.constructor().copy(this)}}class Ot extends nn{constructor(){super(),this.isGroup=!0,this.type="Group"}}class zl extends Gt{constructor(e,t,n,r,s,o,a,l,u,c=Ni){if(c!==Ni&&c!==Gi)throw new Error("DepthTexture format must be either THREE.DepthFormat or THREE.DepthStencilFormat");n===void 0&&c===Ni&&(n=hi),n===void 0&&c===Gi&&(n=Hi),super(null,r,s,o,a,l,c,n,u),this.isDepthTexture=!0,this.image={width:e,height:t},this.magFilter=a!==void 0?a:Dt,this.minFilter=l!==void 0?l:Dt,this.flipY=!1,this.generateMipmaps=!1,this.compareFunction=null}copy(e){return super.copy(e),this.compareFunction=e.compareFunction,this}toJSON(e){const t=super.toJSON(e);return this.compareFunction!==null&&(t.compareFunction=this.compareFunction),t}}class xn extends Tt{constructor(e=1,t=1,n=1,r=32,s=1,o=!1,a=0,l=Math.PI*2){super(),this.type="CylinderGeometry",this.parameters={radiusTop:e,radiusBottom:t,height:n,radialSegments:r,heightSegments:s,openEnded:o,thetaStart:a,thetaLength:l};const u=this;r=Math.floor(r),s=Math.floor(s);const c=[],h=[],d=[],m=[];let _=0;const M=[],p=n/2;let f=0;T(),o===!1&&(e>0&&w(!0),t>0&&w(!1)),this.setIndex(c),this.setAttribute("position",new Ye(h,3)),this.setAttribute("normal",new Ye(d,3)),this.setAttribute("uv",new Ye(m,2));function T(){const x=new X,L=new X;let C=0;const b=(t-e)/n;for(let A=0;A<=s;A++){const v=[],g=A/s,y=g*(t-e)+e;for(let P=0;P<=r;P++){const U=P/r,B=U*l+a,V=Math.sin(B),W=Math.cos(B);L.x=y*V,L.y=-g*n+p,L.z=y*W,h.push(L.x,L.y,L.z),x.set(V,b,W).normalize(),d.push(x.x,x.y,x.z),m.push(U,1-g),v.push(_++)}M.push(v)}for(let A=0;A<r;A++)for(let v=0;v<s;v++){const g=M[v][A],y=M[v+1][A],P=M[v+1][A+1],U=M[v][A+1];(e>0||v!==0)&&(c.push(g,y,U),C+=3),(t>0||v!==s-1)&&(c.push(y,P,U),C+=3)}u.addGroup(f,C,0),f+=C}function w(x){const L=_,C=new it,b=new X;let A=0;const v=x===!0?e:t,g=x===!0?1:-1;for(let P=1;P<=r;P++)h.push(0,p*g,0),d.push(0,g,0),m.push(.5,.5),_++;const y=_;for(let P=0;P<=r;P++){const B=P/r*l+a,V=Math.cos(B),W=Math.sin(B);b.x=v*W,b.y=p*g,b.z=v*V,h.push(b.x,b.y,b.z),d.push(0,g,0),C.x=V*.5+.5,C.y=W*.5*g+.5,m.push(C.x,C.y),_++}for(let P=0;P<r;P++){const U=L+P,B=y+P;x===!0?c.push(B,B+1,U):c.push(B+1,B,U),A+=3}u.addGroup(f,A,x===!0?1:2),f+=A}}copy(e){return super.copy(e),this.parameters=Object.assign({},e.parameters),this}static fromJSON(e){return new xn(e.radiusTop,e.radiusBottom,e.height,e.radialSegments,e.heightSegments,e.openEnded,e.thetaStart,e.thetaLength)}}class $n extends xn{constructor(e=1,t=1,n=32,r=1,s=!1,o=0,a=Math.PI*2){super(0,e,t,n,r,s,o,a),this.type="ConeGeometry",this.parameters={radius:e,height:t,radialSegments:n,heightSegments:r,openEnded:s,thetaStart:o,thetaLength:a}}static fromJSON(e){return new $n(e.radius,e.height,e.radialSegments,e.heightSegments,e.openEnded,e.thetaStart,e.thetaLength)}}class us extends Tt{constructor(e=[],t=[],n=1,r=0){super(),this.type="PolyhedronGeometry",this.parameters={vertices:e,indices:t,radius:n,detail:r};const s=[],o=[];a(r),u(n),c(),this.setAttribute("position",new Ye(s,3)),this.setAttribute("normal",new Ye(s.slice(),3)),this.setAttribute("uv",new Ye(o,2)),r===0?this.computeVertexNormals():this.normalizeNormals();function a(T){const w=new X,x=new X,L=new X;for(let C=0;C<t.length;C+=3)m(t[C+0],w),m(t[C+1],x),m(t[C+2],L),l(w,x,L,T)}function l(T,w,x,L){const C=L+1,b=[];for(let A=0;A<=C;A++){b[A]=[];const v=T.clone().lerp(x,A/C),g=w.clone().lerp(x,A/C),y=C-A;for(let P=0;P<=y;P++)P===0&&A===C?b[A][P]=v:b[A][P]=v.clone().lerp(g,P/y)}for(let A=0;A<C;A++)for(let v=0;v<2*(C-A)-1;v++){const g=Math.floor(v/2);v%2===0?(d(b[A][g+1]),d(b[A+1][g]),d(b[A][g])):(d(b[A][g+1]),d(b[A+1][g+1]),d(b[A+1][g]))}}function u(T){const w=new X;for(let x=0;x<s.length;x+=3)w.x=s[x+0],w.y=s[x+1],w.z=s[x+2],w.normalize().multiplyScalar(T),s[x+0]=w.x,s[x+1]=w.y,s[x+2]=w.z}function c(){const T=new X;for(let w=0;w<s.length;w+=3){T.x=s[w+0],T.y=s[w+1],T.z=s[w+2];const x=p(T)/2/Math.PI+.5,L=f(T)/Math.PI+.5;o.push(x,1-L)}_(),h()}function h(){for(let T=0;T<o.length;T+=6){const w=o[T+0],x=o[T+2],L=o[T+4],C=Math.max(w,x,L),b=Math.min(w,x,L);C>.9&&b<.1&&(w<.2&&(o[T+0]+=1),x<.2&&(o[T+2]+=1),L<.2&&(o[T+4]+=1))}}function d(T){s.push(T.x,T.y,T.z)}function m(T,w){const x=T*3;w.x=e[x+0],w.y=e[x+1],w.z=e[x+2]}function _(){const T=new X,w=new X,x=new X,L=new X,C=new it,b=new it,A=new it;for(let v=0,g=0;v<s.length;v+=9,g+=6){T.set(s[v+0],s[v+1],s[v+2]),w.set(s[v+3],s[v+4],s[v+5]),x.set(s[v+6],s[v+7],s[v+8]),C.set(o[g+0],o[g+1]),b.set(o[g+2],o[g+3]),A.set(o[g+4],o[g+5]),L.copy(T).add(w).add(x).divideScalar(3);const y=p(L);M(C,g+0,T,y),M(b,g+2,w,y),M(A,g+4,x,y)}}function M(T,w,x,L){L<0&&T.x===1&&(o[w]=T.x-1),x.x===0&&x.z===0&&(o[w]=L/2/Math.PI+.5)}function p(T){return Math.atan2(T.z,-T.x)}function f(T){return Math.atan2(-T.y,Math.sqrt(T.x*T.x+T.z*T.z))}}copy(e){return super.copy(e),this.parameters=Object.assign({},e.parameters),this}static fromJSON(e){return new us(e.vertices,e.indices,e.radius,e.details)}}class Mn extends us{constructor(e=1,t=0){const n=(1+Math.sqrt(5))/2,r=[-1,n,0,1,n,0,-1,-n,0,1,-n,0,0,-1,n,0,1,n,0,-1,-n,0,1,-n,n,0,-1,n,0,1,-n,0,-1,-n,0,1],s=[0,11,5,0,5,1,0,1,7,0,7,10,0,10,11,1,5,9,5,11,4,11,10,2,10,7,6,7,1,8,3,9,4,3,4,2,3,2,6,3,6,8,3,8,9,4,9,5,2,4,11,6,2,10,8,6,7,9,8,1];super(r,s,e,t),this.type="IcosahedronGeometry",this.parameters={radius:e,detail:t}}static fromJSON(e){return new Mn(e.radius,e.detail)}}class di extends us{constructor(e=1,t=0){const n=[1,0,0,-1,0,0,0,1,0,0,-1,0,0,0,1,0,0,-1],r=[0,2,4,0,4,3,0,3,5,0,5,2,1,2,5,1,5,3,1,3,4,1,4,2];super(n,r,e,t),this.type="OctahedronGeometry",this.parameters={radius:e,detail:t}}static fromJSON(e){return new di(e.radius,e.detail)}}class Ki extends Tt{constructor(e=1,t=1,n=1,r=1){super(),this.type="PlaneGeometry",this.parameters={width:e,height:t,widthSegments:n,heightSegments:r};const s=e/2,o=t/2,a=Math.floor(n),l=Math.floor(r),u=a+1,c=l+1,h=e/a,d=t/l,m=[],_=[],M=[],p=[];for(let f=0;f<c;f++){const T=f*d-o;for(let w=0;w<u;w++){const x=w*h-s;_.push(x,-T,0),M.push(0,0,1),p.push(w/a),p.push(1-f/l)}}for(let f=0;f<l;f++)for(let T=0;T<a;T++){const w=T+u*f,x=T+u*(f+1),L=T+1+u*(f+1),C=T+1+u*f;m.push(w,x,C),m.push(x,L,C)}this.setIndex(m),this.setAttribute("position",new Ye(_,3)),this.setAttribute("normal",new Ye(M,3)),this.setAttribute("uv",new Ye(p,2))}copy(e){return super.copy(e),this.parameters=Object.assign({},e.parameters),this}static fromJSON(e){return new Ki(e.width,e.height,e.widthSegments,e.heightSegments)}}class Xi extends Tt{constructor(e=.5,t=1,n=32,r=1,s=0,o=Math.PI*2){super(),this.type="RingGeometry",this.parameters={innerRadius:e,outerRadius:t,thetaSegments:n,phiSegments:r,thetaStart:s,thetaLength:o},n=Math.max(3,n),r=Math.max(1,r);const a=[],l=[],u=[],c=[];let h=e;const d=(t-e)/r,m=new X,_=new it;for(let M=0;M<=r;M++){for(let p=0;p<=n;p++){const f=s+p/n*o;m.x=h*Math.cos(f),m.y=h*Math.sin(f),l.push(m.x,m.y,m.z),u.push(0,0,1),_.x=(m.x/t+1)/2,_.y=(m.y/t+1)/2,c.push(_.x,_.y)}h+=d}for(let M=0;M<r;M++){const p=M*(n+1);for(let f=0;f<n;f++){const T=f+p,w=T,x=T+n+1,L=T+n+2,C=T+1;a.push(w,x,C),a.push(x,L,C)}}this.setIndex(a),this.setAttribute("position",new Ye(l,3)),this.setAttribute("normal",new Ye(u,3)),this.setAttribute("uv",new Ye(c,2))}copy(e){return super.copy(e),this.parameters=Object.assign({},e.parameters),this}static fromJSON(e){return new Xi(e.innerRadius,e.outerRadius,e.thetaSegments,e.phiSegments,e.thetaStart,e.thetaLength)}}class jo extends Tt{constructor(e=1,t=.4,n=12,r=48,s=Math.PI*2){super(),this.type="TorusGeometry",this.parameters={radius:e,tube:t,radialSegments:n,tubularSegments:r,arc:s},n=Math.floor(n),r=Math.floor(r);const o=[],a=[],l=[],u=[],c=new X,h=new X,d=new X;for(let m=0;m<=n;m++)for(let _=0;_<=r;_++){const M=_/r*s,p=m/n*Math.PI*2;h.x=(e+t*Math.cos(p))*Math.cos(M),h.y=(e+t*Math.cos(p))*Math.sin(M),h.z=t*Math.sin(p),a.push(h.x,h.y,h.z),c.x=e*Math.cos(M),c.y=e*Math.sin(M),d.subVectors(h,c).normalize(),l.push(d.x,d.y,d.z),u.push(_/r),u.push(m/n)}for(let m=1;m<=n;m++)for(let _=1;_<=r;_++){const M=(r+1)*m+_-1,p=(r+1)*(m-1)+_-1,f=(r+1)*(m-1)+_,T=(r+1)*m+_;o.push(M,p,T),o.push(p,f,T)}this.setIndex(o),this.setAttribute("position",new Ye(a,3)),this.setAttribute("normal",new Ye(l,3)),this.setAttribute("uv",new Ye(u,2))}copy(e){return super.copy(e),this.parameters=Object.assign({},e.parameters),this}static fromJSON(e){return new jo(e.radius,e.tube,e.radialSegments,e.tubularSegments,e.arc)}}class rh extends cs{constructor(e){super(),this.isMeshDepthMaterial=!0,this.type="MeshDepthMaterial",this.depthPacking=mu,this.map=null,this.alphaMap=null,this.displacementMap=null,this.displacementScale=1,this.displacementBias=0,this.wireframe=!1,this.wireframeLinewidth=1,this.setValues(e)}copy(e){return super.copy(e),this.depthPacking=e.depthPacking,this.map=e.map,this.alphaMap=e.alphaMap,this.displacementMap=e.displacementMap,this.displacementScale=e.displacementScale,this.displacementBias=e.displacementBias,this.wireframe=e.wireframe,this.wireframeLinewidth=e.wireframeLinewidth,this}}class sh extends cs{constructor(e){super(),this.isMeshDistanceMaterial=!0,this.type="MeshDistanceMaterial",this.map=null,this.alphaMap=null,this.displacementMap=null,this.displacementScale=1,this.displacementBias=0,this.setValues(e)}copy(e){return super.copy(e),this.map=e.map,this.alphaMap=e.alphaMap,this.displacementMap=e.displacementMap,this.displacementScale=e.displacementScale,this.displacementBias=e.displacementBias,this}}class oh extends Ol{constructor(e=-1,t=1,n=1,r=-1,s=.1,o=2e3){super(),this.isOrthographicCamera=!0,this.type="OrthographicCamera",this.zoom=1,this.view=null,this.left=e,this.right=t,this.top=n,this.bottom=r,this.near=s,this.far=o,this.updateProjectionMatrix()}copy(e,t){return super.copy(e,t),this.left=e.left,this.right=e.right,this.top=e.top,this.bottom=e.bottom,this.near=e.near,this.far=e.far,this.zoom=e.zoom,this.view=e.view===null?null:Object.assign({},e.view),this}setViewOffset(e,t,n,r,s,o){this.view===null&&(this.view={enabled:!0,fullWidth:1,fullHeight:1,offsetX:0,offsetY:0,width:1,height:1}),this.view.enabled=!0,this.view.fullWidth=e,this.view.fullHeight=t,this.view.offsetX=n,this.view.offsetY=r,this.view.width=s,this.view.height=o,this.updateProjectionMatrix()}clearViewOffset(){this.view!==null&&(this.view.enabled=!1),this.updateProjectionMatrix()}updateProjectionMatrix(){const e=(this.right-this.left)/(2*this.zoom),t=(this.top-this.bottom)/(2*this.zoom),n=(this.right+this.left)/2,r=(this.top+this.bottom)/2;let s=n-e,o=n+e,a=r+t,l=r-t;if(this.view!==null&&this.view.enabled){const u=(this.right-this.left)/this.view.fullWidth/this.zoom,c=(this.top-this.bottom)/this.view.fullHeight/this.zoom;s+=u*this.view.offsetX,o=s+u*this.view.width,a-=c*this.view.offsetY,l=a-c*this.view.height}this.projectionMatrix.makeOrthographic(s,o,a,l,this.near,this.far,this.coordinateSystem),this.projectionMatrixInverse.copy(this.projectionMatrix).invert()}toJSON(e){const t=super.toJSON(e);return t.object.zoom=this.zoom,t.object.left=this.left,t.object.right=this.right,t.object.top=this.top,t.object.bottom=this.bottom,t.object.near=this.near,t.object.far=this.far,this.view!==null&&(t.object.view=Object.assign({},this.view)),t}}class ah extends ln{constructor(e=[]){super(),this.isArrayCamera=!0,this.cameras=e}}function Ra(i,e,t,n){const r=lh(n);switch(t){case Sl:return i*e;case El:return i*e;case wl:return i*e*2;case Xo:return i*e/r.components*r.byteLength;case qo:return i*e/r.components*r.byteLength;case Tl:return i*e*2/r.components*r.byteLength;case Yo:return i*e*2/r.components*r.byteLength;case yl:return i*e*3/r.components*r.byteLength;case tn:return i*e*4/r.components*r.byteLength;case Ko:return i*e*4/r.components*r.byteLength;case $r:case jr:return Math.floor((i+3)/4)*Math.floor((e+3)/4)*8;case Zr:case Jr:return Math.floor((i+3)/4)*Math.floor((e+3)/4)*16;case ao:case co:return Math.max(i,16)*Math.max(e,8)/4;case oo:case lo:return Math.max(i,8)*Math.max(e,8)/2;case uo:case ho:return Math.floor((i+3)/4)*Math.floor((e+3)/4)*8;case fo:return Math.floor((i+3)/4)*Math.floor((e+3)/4)*16;case po:return Math.floor((i+3)/4)*Math.floor((e+3)/4)*16;case mo:return Math.floor((i+4)/5)*Math.floor((e+3)/4)*16;case go:return Math.floor((i+4)/5)*Math.floor((e+4)/5)*16;case vo:return Math.floor((i+5)/6)*Math.floor((e+4)/5)*16;case _o:return Math.floor((i+5)/6)*Math.floor((e+5)/6)*16;case xo:return Math.floor((i+7)/8)*Math.floor((e+4)/5)*16;case Mo:return Math.floor((i+7)/8)*Math.floor((e+5)/6)*16;case So:return Math.floor((i+7)/8)*Math.floor((e+7)/8)*16;case yo:return Math.floor((i+9)/10)*Math.floor((e+4)/5)*16;case Eo:return Math.floor((i+9)/10)*Math.floor((e+5)/6)*16;case wo:return Math.floor((i+9)/10)*Math.floor((e+7)/8)*16;case To:return Math.floor((i+9)/10)*Math.floor((e+9)/10)*16;case bo:return Math.floor((i+11)/12)*Math.floor((e+9)/10)*16;case Ao:return Math.floor((i+11)/12)*Math.floor((e+11)/12)*16;case Qr:case Ro:case Co:return Math.ceil(i/4)*Math.ceil(e/4)*16;case bl:case Po:return Math.ceil(i/4)*Math.ceil(e/4)*8;case Lo:case Do:return Math.ceil(i/4)*Math.ceil(e/4)*16}throw new Error(`Unable to determine texture byte length for ${t} format.`)}function lh(i){switch(i){case Sn:case _l:return{byteLength:1,components:1};case dr:case xl:case mr:return{byteLength:2,components:1};case Vo:case Wo:return{byteLength:2,components:4};case hi:case Go:case gn:return{byteLength:4,components:1};case Ml:return{byteLength:4,components:3}}throw new Error(`Unknown texture type ${i}.`)}typeof __THREE_DEVTOOLS__<"u"&&__THREE_DEVTOOLS__.dispatchEvent(new CustomEvent("register",{detail:{revision:Ho}}));typeof window<"u"&&(window.__THREE__?console.warn("WARNING: Multiple instances of Three.js being imported."):window.__THREE__=Ho);/**
 * @license
 * Copyright 2010-2024 Three.js Authors
 * SPDX-License-Identifier: MIT
 */function Hl(){let i=null,e=!1,t=null,n=null;function r(s,o){t(s,o),n=i.requestAnimationFrame(r)}return{start:function(){e!==!0&&t!==null&&(n=i.requestAnimationFrame(r),e=!0)},stop:function(){i.cancelAnimationFrame(n),e=!1},setAnimationLoop:function(s){t=s},setContext:function(s){i=s}}}function ch(i){const e=new WeakMap;function t(a,l){const u=a.array,c=a.usage,h=u.byteLength,d=i.createBuffer();i.bindBuffer(l,d),i.bufferData(l,u,c),a.onUploadCallback();let m;if(u instanceof Float32Array)m=i.FLOAT;else if(u instanceof Uint16Array)a.isFloat16BufferAttribute?m=i.HALF_FLOAT:m=i.UNSIGNED_SHORT;else if(u instanceof Int16Array)m=i.SHORT;else if(u instanceof Uint32Array)m=i.UNSIGNED_INT;else if(u instanceof Int32Array)m=i.INT;else if(u instanceof Int8Array)m=i.BYTE;else if(u instanceof Uint8Array)m=i.UNSIGNED_BYTE;else if(u instanceof Uint8ClampedArray)m=i.UNSIGNED_BYTE;else throw new Error("THREE.WebGLAttributes: Unsupported buffer data format: "+u);return{buffer:d,type:m,bytesPerElement:u.BYTES_PER_ELEMENT,version:a.version,size:h}}function n(a,l,u){const c=l.array,h=l.updateRanges;if(i.bindBuffer(u,a),h.length===0)i.bufferSubData(u,0,c);else{h.sort((m,_)=>m.start-_.start);let d=0;for(let m=1;m<h.length;m++){const _=h[d],M=h[m];M.start<=_.start+_.count+1?_.count=Math.max(_.count,M.start+M.count-_.start):(++d,h[d]=M)}h.length=d+1;for(let m=0,_=h.length;m<_;m++){const M=h[m];i.bufferSubData(u,M.start*c.BYTES_PER_ELEMENT,c,M.start,M.count)}l.clearUpdateRanges()}l.onUploadCallback()}function r(a){return a.isInterleavedBufferAttribute&&(a=a.data),e.get(a)}function s(a){a.isInterleavedBufferAttribute&&(a=a.data);const l=e.get(a);l&&(i.deleteBuffer(l.buffer),e.delete(a))}function o(a,l){if(a.isInterleavedBufferAttribute&&(a=a.data),a.isGLBufferAttribute){const c=e.get(a);(!c||c.version<a.version)&&e.set(a,{buffer:a.buffer,type:a.type,bytesPerElement:a.elementSize,version:a.version});return}const u=e.get(a);if(u===void 0)e.set(a,t(a,l));else if(u.version<a.version){if(u.size!==a.array.byteLength)throw new Error("THREE.WebGLAttributes: The size of the buffer attribute's array buffer does not match the original size. Resizing buffer attributes is not supported.");n(u.buffer,a,l),u.version=a.version}}return{get:r,remove:s,update:o}}var uh=`#ifdef USE_ALPHAHASH
	if ( diffuseColor.a < getAlphaHashThreshold( vPosition ) ) discard;
#endif`,hh=`#ifdef USE_ALPHAHASH
	const float ALPHA_HASH_SCALE = 0.05;
	float hash2D( vec2 value ) {
		return fract( 1.0e4 * sin( 17.0 * value.x + 0.1 * value.y ) * ( 0.1 + abs( sin( 13.0 * value.y + value.x ) ) ) );
	}
	float hash3D( vec3 value ) {
		return hash2D( vec2( hash2D( value.xy ), value.z ) );
	}
	float getAlphaHashThreshold( vec3 position ) {
		float maxDeriv = max(
			length( dFdx( position.xyz ) ),
			length( dFdy( position.xyz ) )
		);
		float pixScale = 1.0 / ( ALPHA_HASH_SCALE * maxDeriv );
		vec2 pixScales = vec2(
			exp2( floor( log2( pixScale ) ) ),
			exp2( ceil( log2( pixScale ) ) )
		);
		vec2 alpha = vec2(
			hash3D( floor( pixScales.x * position.xyz ) ),
			hash3D( floor( pixScales.y * position.xyz ) )
		);
		float lerpFactor = fract( log2( pixScale ) );
		float x = ( 1.0 - lerpFactor ) * alpha.x + lerpFactor * alpha.y;
		float a = min( lerpFactor, 1.0 - lerpFactor );
		vec3 cases = vec3(
			x * x / ( 2.0 * a * ( 1.0 - a ) ),
			( x - 0.5 * a ) / ( 1.0 - a ),
			1.0 - ( ( 1.0 - x ) * ( 1.0 - x ) / ( 2.0 * a * ( 1.0 - a ) ) )
		);
		float threshold = ( x < ( 1.0 - a ) )
			? ( ( x < a ) ? cases.x : cases.y )
			: cases.z;
		return clamp( threshold , 1.0e-6, 1.0 );
	}
#endif`,fh=`#ifdef USE_ALPHAMAP
	diffuseColor.a *= texture2D( alphaMap, vAlphaMapUv ).g;
#endif`,dh=`#ifdef USE_ALPHAMAP
	uniform sampler2D alphaMap;
#endif`,ph=`#ifdef USE_ALPHATEST
	#ifdef ALPHA_TO_COVERAGE
	diffuseColor.a = smoothstep( alphaTest, alphaTest + fwidth( diffuseColor.a ), diffuseColor.a );
	if ( diffuseColor.a == 0.0 ) discard;
	#else
	if ( diffuseColor.a < alphaTest ) discard;
	#endif
#endif`,mh=`#ifdef USE_ALPHATEST
	uniform float alphaTest;
#endif`,gh=`#ifdef USE_AOMAP
	float ambientOcclusion = ( texture2D( aoMap, vAoMapUv ).r - 1.0 ) * aoMapIntensity + 1.0;
	reflectedLight.indirectDiffuse *= ambientOcclusion;
	#if defined( USE_CLEARCOAT ) 
		clearcoatSpecularIndirect *= ambientOcclusion;
	#endif
	#if defined( USE_SHEEN ) 
		sheenSpecularIndirect *= ambientOcclusion;
	#endif
	#if defined( USE_ENVMAP ) && defined( STANDARD )
		float dotNV = saturate( dot( geometryNormal, geometryViewDir ) );
		reflectedLight.indirectSpecular *= computeSpecularOcclusion( dotNV, ambientOcclusion, material.roughness );
	#endif
#endif`,vh=`#ifdef USE_AOMAP
	uniform sampler2D aoMap;
	uniform float aoMapIntensity;
#endif`,_h=`#ifdef USE_BATCHING
	#if ! defined( GL_ANGLE_multi_draw )
	#define gl_DrawID _gl_DrawID
	uniform int _gl_DrawID;
	#endif
	uniform highp sampler2D batchingTexture;
	uniform highp usampler2D batchingIdTexture;
	mat4 getBatchingMatrix( const in float i ) {
		int size = textureSize( batchingTexture, 0 ).x;
		int j = int( i ) * 4;
		int x = j % size;
		int y = j / size;
		vec4 v1 = texelFetch( batchingTexture, ivec2( x, y ), 0 );
		vec4 v2 = texelFetch( batchingTexture, ivec2( x + 1, y ), 0 );
		vec4 v3 = texelFetch( batchingTexture, ivec2( x + 2, y ), 0 );
		vec4 v4 = texelFetch( batchingTexture, ivec2( x + 3, y ), 0 );
		return mat4( v1, v2, v3, v4 );
	}
	float getIndirectIndex( const in int i ) {
		int size = textureSize( batchingIdTexture, 0 ).x;
		int x = i % size;
		int y = i / size;
		return float( texelFetch( batchingIdTexture, ivec2( x, y ), 0 ).r );
	}
#endif
#ifdef USE_BATCHING_COLOR
	uniform sampler2D batchingColorTexture;
	vec3 getBatchingColor( const in float i ) {
		int size = textureSize( batchingColorTexture, 0 ).x;
		int j = int( i );
		int x = j % size;
		int y = j / size;
		return texelFetch( batchingColorTexture, ivec2( x, y ), 0 ).rgb;
	}
#endif`,xh=`#ifdef USE_BATCHING
	mat4 batchingMatrix = getBatchingMatrix( getIndirectIndex( gl_DrawID ) );
#endif`,Mh=`vec3 transformed = vec3( position );
#ifdef USE_ALPHAHASH
	vPosition = vec3( position );
#endif`,Sh=`vec3 objectNormal = vec3( normal );
#ifdef USE_TANGENT
	vec3 objectTangent = vec3( tangent.xyz );
#endif`,yh=`float G_BlinnPhong_Implicit( ) {
	return 0.25;
}
float D_BlinnPhong( const in float shininess, const in float dotNH ) {
	return RECIPROCAL_PI * ( shininess * 0.5 + 1.0 ) * pow( dotNH, shininess );
}
vec3 BRDF_BlinnPhong( const in vec3 lightDir, const in vec3 viewDir, const in vec3 normal, const in vec3 specularColor, const in float shininess ) {
	vec3 halfDir = normalize( lightDir + viewDir );
	float dotNH = saturate( dot( normal, halfDir ) );
	float dotVH = saturate( dot( viewDir, halfDir ) );
	vec3 F = F_Schlick( specularColor, 1.0, dotVH );
	float G = G_BlinnPhong_Implicit( );
	float D = D_BlinnPhong( shininess, dotNH );
	return F * ( G * D );
} // validated`,Eh=`#ifdef USE_IRIDESCENCE
	const mat3 XYZ_TO_REC709 = mat3(
		 3.2404542, -0.9692660,  0.0556434,
		-1.5371385,  1.8760108, -0.2040259,
		-0.4985314,  0.0415560,  1.0572252
	);
	vec3 Fresnel0ToIor( vec3 fresnel0 ) {
		vec3 sqrtF0 = sqrt( fresnel0 );
		return ( vec3( 1.0 ) + sqrtF0 ) / ( vec3( 1.0 ) - sqrtF0 );
	}
	vec3 IorToFresnel0( vec3 transmittedIor, float incidentIor ) {
		return pow2( ( transmittedIor - vec3( incidentIor ) ) / ( transmittedIor + vec3( incidentIor ) ) );
	}
	float IorToFresnel0( float transmittedIor, float incidentIor ) {
		return pow2( ( transmittedIor - incidentIor ) / ( transmittedIor + incidentIor ));
	}
	vec3 evalSensitivity( float OPD, vec3 shift ) {
		float phase = 2.0 * PI * OPD * 1.0e-9;
		vec3 val = vec3( 5.4856e-13, 4.4201e-13, 5.2481e-13 );
		vec3 pos = vec3( 1.6810e+06, 1.7953e+06, 2.2084e+06 );
		vec3 var = vec3( 4.3278e+09, 9.3046e+09, 6.6121e+09 );
		vec3 xyz = val * sqrt( 2.0 * PI * var ) * cos( pos * phase + shift ) * exp( - pow2( phase ) * var );
		xyz.x += 9.7470e-14 * sqrt( 2.0 * PI * 4.5282e+09 ) * cos( 2.2399e+06 * phase + shift[ 0 ] ) * exp( - 4.5282e+09 * pow2( phase ) );
		xyz /= 1.0685e-7;
		vec3 rgb = XYZ_TO_REC709 * xyz;
		return rgb;
	}
	vec3 evalIridescence( float outsideIOR, float eta2, float cosTheta1, float thinFilmThickness, vec3 baseF0 ) {
		vec3 I;
		float iridescenceIOR = mix( outsideIOR, eta2, smoothstep( 0.0, 0.03, thinFilmThickness ) );
		float sinTheta2Sq = pow2( outsideIOR / iridescenceIOR ) * ( 1.0 - pow2( cosTheta1 ) );
		float cosTheta2Sq = 1.0 - sinTheta2Sq;
		if ( cosTheta2Sq < 0.0 ) {
			return vec3( 1.0 );
		}
		float cosTheta2 = sqrt( cosTheta2Sq );
		float R0 = IorToFresnel0( iridescenceIOR, outsideIOR );
		float R12 = F_Schlick( R0, 1.0, cosTheta1 );
		float T121 = 1.0 - R12;
		float phi12 = 0.0;
		if ( iridescenceIOR < outsideIOR ) phi12 = PI;
		float phi21 = PI - phi12;
		vec3 baseIOR = Fresnel0ToIor( clamp( baseF0, 0.0, 0.9999 ) );		vec3 R1 = IorToFresnel0( baseIOR, iridescenceIOR );
		vec3 R23 = F_Schlick( R1, 1.0, cosTheta2 );
		vec3 phi23 = vec3( 0.0 );
		if ( baseIOR[ 0 ] < iridescenceIOR ) phi23[ 0 ] = PI;
		if ( baseIOR[ 1 ] < iridescenceIOR ) phi23[ 1 ] = PI;
		if ( baseIOR[ 2 ] < iridescenceIOR ) phi23[ 2 ] = PI;
		float OPD = 2.0 * iridescenceIOR * thinFilmThickness * cosTheta2;
		vec3 phi = vec3( phi21 ) + phi23;
		vec3 R123 = clamp( R12 * R23, 1e-5, 0.9999 );
		vec3 r123 = sqrt( R123 );
		vec3 Rs = pow2( T121 ) * R23 / ( vec3( 1.0 ) - R123 );
		vec3 C0 = R12 + Rs;
		I = C0;
		vec3 Cm = Rs - T121;
		for ( int m = 1; m <= 2; ++ m ) {
			Cm *= r123;
			vec3 Sm = 2.0 * evalSensitivity( float( m ) * OPD, float( m ) * phi );
			I += Cm * Sm;
		}
		return max( I, vec3( 0.0 ) );
	}
#endif`,wh=`#ifdef USE_BUMPMAP
	uniform sampler2D bumpMap;
	uniform float bumpScale;
	vec2 dHdxy_fwd() {
		vec2 dSTdx = dFdx( vBumpMapUv );
		vec2 dSTdy = dFdy( vBumpMapUv );
		float Hll = bumpScale * texture2D( bumpMap, vBumpMapUv ).x;
		float dBx = bumpScale * texture2D( bumpMap, vBumpMapUv + dSTdx ).x - Hll;
		float dBy = bumpScale * texture2D( bumpMap, vBumpMapUv + dSTdy ).x - Hll;
		return vec2( dBx, dBy );
	}
	vec3 perturbNormalArb( vec3 surf_pos, vec3 surf_norm, vec2 dHdxy, float faceDirection ) {
		vec3 vSigmaX = normalize( dFdx( surf_pos.xyz ) );
		vec3 vSigmaY = normalize( dFdy( surf_pos.xyz ) );
		vec3 vN = surf_norm;
		vec3 R1 = cross( vSigmaY, vN );
		vec3 R2 = cross( vN, vSigmaX );
		float fDet = dot( vSigmaX, R1 ) * faceDirection;
		vec3 vGrad = sign( fDet ) * ( dHdxy.x * R1 + dHdxy.y * R2 );
		return normalize( abs( fDet ) * surf_norm - vGrad );
	}
#endif`,Th=`#if NUM_CLIPPING_PLANES > 0
	vec4 plane;
	#ifdef ALPHA_TO_COVERAGE
		float distanceToPlane, distanceGradient;
		float clipOpacity = 1.0;
		#pragma unroll_loop_start
		for ( int i = 0; i < UNION_CLIPPING_PLANES; i ++ ) {
			plane = clippingPlanes[ i ];
			distanceToPlane = - dot( vClipPosition, plane.xyz ) + plane.w;
			distanceGradient = fwidth( distanceToPlane ) / 2.0;
			clipOpacity *= smoothstep( - distanceGradient, distanceGradient, distanceToPlane );
			if ( clipOpacity == 0.0 ) discard;
		}
		#pragma unroll_loop_end
		#if UNION_CLIPPING_PLANES < NUM_CLIPPING_PLANES
			float unionClipOpacity = 1.0;
			#pragma unroll_loop_start
			for ( int i = UNION_CLIPPING_PLANES; i < NUM_CLIPPING_PLANES; i ++ ) {
				plane = clippingPlanes[ i ];
				distanceToPlane = - dot( vClipPosition, plane.xyz ) + plane.w;
				distanceGradient = fwidth( distanceToPlane ) / 2.0;
				unionClipOpacity *= 1.0 - smoothstep( - distanceGradient, distanceGradient, distanceToPlane );
			}
			#pragma unroll_loop_end
			clipOpacity *= 1.0 - unionClipOpacity;
		#endif
		diffuseColor.a *= clipOpacity;
		if ( diffuseColor.a == 0.0 ) discard;
	#else
		#pragma unroll_loop_start
		for ( int i = 0; i < UNION_CLIPPING_PLANES; i ++ ) {
			plane = clippingPlanes[ i ];
			if ( dot( vClipPosition, plane.xyz ) > plane.w ) discard;
		}
		#pragma unroll_loop_end
		#if UNION_CLIPPING_PLANES < NUM_CLIPPING_PLANES
			bool clipped = true;
			#pragma unroll_loop_start
			for ( int i = UNION_CLIPPING_PLANES; i < NUM_CLIPPING_PLANES; i ++ ) {
				plane = clippingPlanes[ i ];
				clipped = ( dot( vClipPosition, plane.xyz ) > plane.w ) && clipped;
			}
			#pragma unroll_loop_end
			if ( clipped ) discard;
		#endif
	#endif
#endif`,bh=`#if NUM_CLIPPING_PLANES > 0
	varying vec3 vClipPosition;
	uniform vec4 clippingPlanes[ NUM_CLIPPING_PLANES ];
#endif`,Ah=`#if NUM_CLIPPING_PLANES > 0
	varying vec3 vClipPosition;
#endif`,Rh=`#if NUM_CLIPPING_PLANES > 0
	vClipPosition = - mvPosition.xyz;
#endif`,Ch=`#if defined( USE_COLOR_ALPHA )
	diffuseColor *= vColor;
#elif defined( USE_COLOR )
	diffuseColor.rgb *= vColor;
#endif`,Ph=`#if defined( USE_COLOR_ALPHA )
	varying vec4 vColor;
#elif defined( USE_COLOR )
	varying vec3 vColor;
#endif`,Lh=`#if defined( USE_COLOR_ALPHA )
	varying vec4 vColor;
#elif defined( USE_COLOR ) || defined( USE_INSTANCING_COLOR ) || defined( USE_BATCHING_COLOR )
	varying vec3 vColor;
#endif`,Dh=`#if defined( USE_COLOR_ALPHA )
	vColor = vec4( 1.0 );
#elif defined( USE_COLOR ) || defined( USE_INSTANCING_COLOR ) || defined( USE_BATCHING_COLOR )
	vColor = vec3( 1.0 );
#endif
#ifdef USE_COLOR
	vColor *= color;
#endif
#ifdef USE_INSTANCING_COLOR
	vColor.xyz *= instanceColor.xyz;
#endif
#ifdef USE_BATCHING_COLOR
	vec3 batchingColor = getBatchingColor( getIndirectIndex( gl_DrawID ) );
	vColor.xyz *= batchingColor.xyz;
#endif`,Ih=`#define PI 3.141592653589793
#define PI2 6.283185307179586
#define PI_HALF 1.5707963267948966
#define RECIPROCAL_PI 0.3183098861837907
#define RECIPROCAL_PI2 0.15915494309189535
#define EPSILON 1e-6
#ifndef saturate
#define saturate( a ) clamp( a, 0.0, 1.0 )
#endif
#define whiteComplement( a ) ( 1.0 - saturate( a ) )
float pow2( const in float x ) { return x*x; }
vec3 pow2( const in vec3 x ) { return x*x; }
float pow3( const in float x ) { return x*x*x; }
float pow4( const in float x ) { float x2 = x*x; return x2*x2; }
float max3( const in vec3 v ) { return max( max( v.x, v.y ), v.z ); }
float average( const in vec3 v ) { return dot( v, vec3( 0.3333333 ) ); }
highp float rand( const in vec2 uv ) {
	const highp float a = 12.9898, b = 78.233, c = 43758.5453;
	highp float dt = dot( uv.xy, vec2( a,b ) ), sn = mod( dt, PI );
	return fract( sin( sn ) * c );
}
#ifdef HIGH_PRECISION
	float precisionSafeLength( vec3 v ) { return length( v ); }
#else
	float precisionSafeLength( vec3 v ) {
		float maxComponent = max3( abs( v ) );
		return length( v / maxComponent ) * maxComponent;
	}
#endif
struct IncidentLight {
	vec3 color;
	vec3 direction;
	bool visible;
};
struct ReflectedLight {
	vec3 directDiffuse;
	vec3 directSpecular;
	vec3 indirectDiffuse;
	vec3 indirectSpecular;
};
#ifdef USE_ALPHAHASH
	varying vec3 vPosition;
#endif
vec3 transformDirection( in vec3 dir, in mat4 matrix ) {
	return normalize( ( matrix * vec4( dir, 0.0 ) ).xyz );
}
vec3 inverseTransformDirection( in vec3 dir, in mat4 matrix ) {
	return normalize( ( vec4( dir, 0.0 ) * matrix ).xyz );
}
mat3 transposeMat3( const in mat3 m ) {
	mat3 tmp;
	tmp[ 0 ] = vec3( m[ 0 ].x, m[ 1 ].x, m[ 2 ].x );
	tmp[ 1 ] = vec3( m[ 0 ].y, m[ 1 ].y, m[ 2 ].y );
	tmp[ 2 ] = vec3( m[ 0 ].z, m[ 1 ].z, m[ 2 ].z );
	return tmp;
}
bool isPerspectiveMatrix( mat4 m ) {
	return m[ 2 ][ 3 ] == - 1.0;
}
vec2 equirectUv( in vec3 dir ) {
	float u = atan( dir.z, dir.x ) * RECIPROCAL_PI2 + 0.5;
	float v = asin( clamp( dir.y, - 1.0, 1.0 ) ) * RECIPROCAL_PI + 0.5;
	return vec2( u, v );
}
vec3 BRDF_Lambert( const in vec3 diffuseColor ) {
	return RECIPROCAL_PI * diffuseColor;
}
vec3 F_Schlick( const in vec3 f0, const in float f90, const in float dotVH ) {
	float fresnel = exp2( ( - 5.55473 * dotVH - 6.98316 ) * dotVH );
	return f0 * ( 1.0 - fresnel ) + ( f90 * fresnel );
}
float F_Schlick( const in float f0, const in float f90, const in float dotVH ) {
	float fresnel = exp2( ( - 5.55473 * dotVH - 6.98316 ) * dotVH );
	return f0 * ( 1.0 - fresnel ) + ( f90 * fresnel );
} // validated`,Uh=`#ifdef ENVMAP_TYPE_CUBE_UV
	#define cubeUV_minMipLevel 4.0
	#define cubeUV_minTileSize 16.0
	float getFace( vec3 direction ) {
		vec3 absDirection = abs( direction );
		float face = - 1.0;
		if ( absDirection.x > absDirection.z ) {
			if ( absDirection.x > absDirection.y )
				face = direction.x > 0.0 ? 0.0 : 3.0;
			else
				face = direction.y > 0.0 ? 1.0 : 4.0;
		} else {
			if ( absDirection.z > absDirection.y )
				face = direction.z > 0.0 ? 2.0 : 5.0;
			else
				face = direction.y > 0.0 ? 1.0 : 4.0;
		}
		return face;
	}
	vec2 getUV( vec3 direction, float face ) {
		vec2 uv;
		if ( face == 0.0 ) {
			uv = vec2( direction.z, direction.y ) / abs( direction.x );
		} else if ( face == 1.0 ) {
			uv = vec2( - direction.x, - direction.z ) / abs( direction.y );
		} else if ( face == 2.0 ) {
			uv = vec2( - direction.x, direction.y ) / abs( direction.z );
		} else if ( face == 3.0 ) {
			uv = vec2( - direction.z, direction.y ) / abs( direction.x );
		} else if ( face == 4.0 ) {
			uv = vec2( - direction.x, direction.z ) / abs( direction.y );
		} else {
			uv = vec2( direction.x, direction.y ) / abs( direction.z );
		}
		return 0.5 * ( uv + 1.0 );
	}
	vec3 bilinearCubeUV( sampler2D envMap, vec3 direction, float mipInt ) {
		float face = getFace( direction );
		float filterInt = max( cubeUV_minMipLevel - mipInt, 0.0 );
		mipInt = max( mipInt, cubeUV_minMipLevel );
		float faceSize = exp2( mipInt );
		highp vec2 uv = getUV( direction, face ) * ( faceSize - 2.0 ) + 1.0;
		if ( face > 2.0 ) {
			uv.y += faceSize;
			face -= 3.0;
		}
		uv.x += face * faceSize;
		uv.x += filterInt * 3.0 * cubeUV_minTileSize;
		uv.y += 4.0 * ( exp2( CUBEUV_MAX_MIP ) - faceSize );
		uv.x *= CUBEUV_TEXEL_WIDTH;
		uv.y *= CUBEUV_TEXEL_HEIGHT;
		#ifdef texture2DGradEXT
			return texture2DGradEXT( envMap, uv, vec2( 0.0 ), vec2( 0.0 ) ).rgb;
		#else
			return texture2D( envMap, uv ).rgb;
		#endif
	}
	#define cubeUV_r0 1.0
	#define cubeUV_m0 - 2.0
	#define cubeUV_r1 0.8
	#define cubeUV_m1 - 1.0
	#define cubeUV_r4 0.4
	#define cubeUV_m4 2.0
	#define cubeUV_r5 0.305
	#define cubeUV_m5 3.0
	#define cubeUV_r6 0.21
	#define cubeUV_m6 4.0
	float roughnessToMip( float roughness ) {
		float mip = 0.0;
		if ( roughness >= cubeUV_r1 ) {
			mip = ( cubeUV_r0 - roughness ) * ( cubeUV_m1 - cubeUV_m0 ) / ( cubeUV_r0 - cubeUV_r1 ) + cubeUV_m0;
		} else if ( roughness >= cubeUV_r4 ) {
			mip = ( cubeUV_r1 - roughness ) * ( cubeUV_m4 - cubeUV_m1 ) / ( cubeUV_r1 - cubeUV_r4 ) + cubeUV_m1;
		} else if ( roughness >= cubeUV_r5 ) {
			mip = ( cubeUV_r4 - roughness ) * ( cubeUV_m5 - cubeUV_m4 ) / ( cubeUV_r4 - cubeUV_r5 ) + cubeUV_m4;
		} else if ( roughness >= cubeUV_r6 ) {
			mip = ( cubeUV_r5 - roughness ) * ( cubeUV_m6 - cubeUV_m5 ) / ( cubeUV_r5 - cubeUV_r6 ) + cubeUV_m5;
		} else {
			mip = - 2.0 * log2( 1.16 * roughness );		}
		return mip;
	}
	vec4 textureCubeUV( sampler2D envMap, vec3 sampleDir, float roughness ) {
		float mip = clamp( roughnessToMip( roughness ), cubeUV_m0, CUBEUV_MAX_MIP );
		float mipF = fract( mip );
		float mipInt = floor( mip );
		vec3 color0 = bilinearCubeUV( envMap, sampleDir, mipInt );
		if ( mipF == 0.0 ) {
			return vec4( color0, 1.0 );
		} else {
			vec3 color1 = bilinearCubeUV( envMap, sampleDir, mipInt + 1.0 );
			return vec4( mix( color0, color1, mipF ), 1.0 );
		}
	}
#endif`,Fh=`vec3 transformedNormal = objectNormal;
#ifdef USE_TANGENT
	vec3 transformedTangent = objectTangent;
#endif
#ifdef USE_BATCHING
	mat3 bm = mat3( batchingMatrix );
	transformedNormal /= vec3( dot( bm[ 0 ], bm[ 0 ] ), dot( bm[ 1 ], bm[ 1 ] ), dot( bm[ 2 ], bm[ 2 ] ) );
	transformedNormal = bm * transformedNormal;
	#ifdef USE_TANGENT
		transformedTangent = bm * transformedTangent;
	#endif
#endif
#ifdef USE_INSTANCING
	mat3 im = mat3( instanceMatrix );
	transformedNormal /= vec3( dot( im[ 0 ], im[ 0 ] ), dot( im[ 1 ], im[ 1 ] ), dot( im[ 2 ], im[ 2 ] ) );
	transformedNormal = im * transformedNormal;
	#ifdef USE_TANGENT
		transformedTangent = im * transformedTangent;
	#endif
#endif
transformedNormal = normalMatrix * transformedNormal;
#ifdef FLIP_SIDED
	transformedNormal = - transformedNormal;
#endif
#ifdef USE_TANGENT
	transformedTangent = ( modelViewMatrix * vec4( transformedTangent, 0.0 ) ).xyz;
	#ifdef FLIP_SIDED
		transformedTangent = - transformedTangent;
	#endif
#endif`,Nh=`#ifdef USE_DISPLACEMENTMAP
	uniform sampler2D displacementMap;
	uniform float displacementScale;
	uniform float displacementBias;
#endif`,Oh=`#ifdef USE_DISPLACEMENTMAP
	transformed += normalize( objectNormal ) * ( texture2D( displacementMap, vDisplacementMapUv ).x * displacementScale + displacementBias );
#endif`,Bh=`#ifdef USE_EMISSIVEMAP
	vec4 emissiveColor = texture2D( emissiveMap, vEmissiveMapUv );
	#ifdef DECODE_VIDEO_TEXTURE_EMISSIVE
		emissiveColor = sRGBTransferEOTF( emissiveColor );
	#endif
	totalEmissiveRadiance *= emissiveColor.rgb;
#endif`,kh=`#ifdef USE_EMISSIVEMAP
	uniform sampler2D emissiveMap;
#endif`,zh="gl_FragColor = linearToOutputTexel( gl_FragColor );",Hh=`vec4 LinearTransferOETF( in vec4 value ) {
	return value;
}
vec4 sRGBTransferEOTF( in vec4 value ) {
	return vec4( mix( pow( value.rgb * 0.9478672986 + vec3( 0.0521327014 ), vec3( 2.4 ) ), value.rgb * 0.0773993808, vec3( lessThanEqual( value.rgb, vec3( 0.04045 ) ) ) ), value.a );
}
vec4 sRGBTransferOETF( in vec4 value ) {
	return vec4( mix( pow( value.rgb, vec3( 0.41666 ) ) * 1.055 - vec3( 0.055 ), value.rgb * 12.92, vec3( lessThanEqual( value.rgb, vec3( 0.0031308 ) ) ) ), value.a );
}`,Gh=`#ifdef USE_ENVMAP
	#ifdef ENV_WORLDPOS
		vec3 cameraToFrag;
		if ( isOrthographic ) {
			cameraToFrag = normalize( vec3( - viewMatrix[ 0 ][ 2 ], - viewMatrix[ 1 ][ 2 ], - viewMatrix[ 2 ][ 2 ] ) );
		} else {
			cameraToFrag = normalize( vWorldPosition - cameraPosition );
		}
		vec3 worldNormal = inverseTransformDirection( normal, viewMatrix );
		#ifdef ENVMAP_MODE_REFLECTION
			vec3 reflectVec = reflect( cameraToFrag, worldNormal );
		#else
			vec3 reflectVec = refract( cameraToFrag, worldNormal, refractionRatio );
		#endif
	#else
		vec3 reflectVec = vReflect;
	#endif
	#ifdef ENVMAP_TYPE_CUBE
		vec4 envColor = textureCube( envMap, envMapRotation * vec3( flipEnvMap * reflectVec.x, reflectVec.yz ) );
	#else
		vec4 envColor = vec4( 0.0 );
	#endif
	#ifdef ENVMAP_BLENDING_MULTIPLY
		outgoingLight = mix( outgoingLight, outgoingLight * envColor.xyz, specularStrength * reflectivity );
	#elif defined( ENVMAP_BLENDING_MIX )
		outgoingLight = mix( outgoingLight, envColor.xyz, specularStrength * reflectivity );
	#elif defined( ENVMAP_BLENDING_ADD )
		outgoingLight += envColor.xyz * specularStrength * reflectivity;
	#endif
#endif`,Vh=`#ifdef USE_ENVMAP
	uniform float envMapIntensity;
	uniform float flipEnvMap;
	uniform mat3 envMapRotation;
	#ifdef ENVMAP_TYPE_CUBE
		uniform samplerCube envMap;
	#else
		uniform sampler2D envMap;
	#endif
	
#endif`,Wh=`#ifdef USE_ENVMAP
	uniform float reflectivity;
	#if defined( USE_BUMPMAP ) || defined( USE_NORMALMAP ) || defined( PHONG ) || defined( LAMBERT )
		#define ENV_WORLDPOS
	#endif
	#ifdef ENV_WORLDPOS
		varying vec3 vWorldPosition;
		uniform float refractionRatio;
	#else
		varying vec3 vReflect;
	#endif
#endif`,Xh=`#ifdef USE_ENVMAP
	#if defined( USE_BUMPMAP ) || defined( USE_NORMALMAP ) || defined( PHONG ) || defined( LAMBERT )
		#define ENV_WORLDPOS
	#endif
	#ifdef ENV_WORLDPOS
		
		varying vec3 vWorldPosition;
	#else
		varying vec3 vReflect;
		uniform float refractionRatio;
	#endif
#endif`,qh=`#ifdef USE_ENVMAP
	#ifdef ENV_WORLDPOS
		vWorldPosition = worldPosition.xyz;
	#else
		vec3 cameraToVertex;
		if ( isOrthographic ) {
			cameraToVertex = normalize( vec3( - viewMatrix[ 0 ][ 2 ], - viewMatrix[ 1 ][ 2 ], - viewMatrix[ 2 ][ 2 ] ) );
		} else {
			cameraToVertex = normalize( worldPosition.xyz - cameraPosition );
		}
		vec3 worldNormal = inverseTransformDirection( transformedNormal, viewMatrix );
		#ifdef ENVMAP_MODE_REFLECTION
			vReflect = reflect( cameraToVertex, worldNormal );
		#else
			vReflect = refract( cameraToVertex, worldNormal, refractionRatio );
		#endif
	#endif
#endif`,Yh=`#ifdef USE_FOG
	vFogDepth = - mvPosition.z;
#endif`,Kh=`#ifdef USE_FOG
	varying float vFogDepth;
#endif`,$h=`#ifdef USE_FOG
	#ifdef FOG_EXP2
		float fogFactor = 1.0 - exp( - fogDensity * fogDensity * vFogDepth * vFogDepth );
	#else
		float fogFactor = smoothstep( fogNear, fogFar, vFogDepth );
	#endif
	gl_FragColor.rgb = mix( gl_FragColor.rgb, fogColor, fogFactor );
#endif`,jh=`#ifdef USE_FOG
	uniform vec3 fogColor;
	varying float vFogDepth;
	#ifdef FOG_EXP2
		uniform float fogDensity;
	#else
		uniform float fogNear;
		uniform float fogFar;
	#endif
#endif`,Zh=`#ifdef USE_GRADIENTMAP
	uniform sampler2D gradientMap;
#endif
vec3 getGradientIrradiance( vec3 normal, vec3 lightDirection ) {
	float dotNL = dot( normal, lightDirection );
	vec2 coord = vec2( dotNL * 0.5 + 0.5, 0.0 );
	#ifdef USE_GRADIENTMAP
		return vec3( texture2D( gradientMap, coord ).r );
	#else
		vec2 fw = fwidth( coord ) * 0.5;
		return mix( vec3( 0.7 ), vec3( 1.0 ), smoothstep( 0.7 - fw.x, 0.7 + fw.x, coord.x ) );
	#endif
}`,Jh=`#ifdef USE_LIGHTMAP
	uniform sampler2D lightMap;
	uniform float lightMapIntensity;
#endif`,Qh=`LambertMaterial material;
material.diffuseColor = diffuseColor.rgb;
material.specularStrength = specularStrength;`,ef=`varying vec3 vViewPosition;
struct LambertMaterial {
	vec3 diffuseColor;
	float specularStrength;
};
void RE_Direct_Lambert( const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in LambertMaterial material, inout ReflectedLight reflectedLight ) {
	float dotNL = saturate( dot( geometryNormal, directLight.direction ) );
	vec3 irradiance = dotNL * directLight.color;
	reflectedLight.directDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );
}
void RE_IndirectDiffuse_Lambert( const in vec3 irradiance, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in LambertMaterial material, inout ReflectedLight reflectedLight ) {
	reflectedLight.indirectDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );
}
#define RE_Direct				RE_Direct_Lambert
#define RE_IndirectDiffuse		RE_IndirectDiffuse_Lambert`,tf=`uniform bool receiveShadow;
uniform vec3 ambientLightColor;
#if defined( USE_LIGHT_PROBES )
	uniform vec3 lightProbe[ 9 ];
#endif
vec3 shGetIrradianceAt( in vec3 normal, in vec3 shCoefficients[ 9 ] ) {
	float x = normal.x, y = normal.y, z = normal.z;
	vec3 result = shCoefficients[ 0 ] * 0.886227;
	result += shCoefficients[ 1 ] * 2.0 * 0.511664 * y;
	result += shCoefficients[ 2 ] * 2.0 * 0.511664 * z;
	result += shCoefficients[ 3 ] * 2.0 * 0.511664 * x;
	result += shCoefficients[ 4 ] * 2.0 * 0.429043 * x * y;
	result += shCoefficients[ 5 ] * 2.0 * 0.429043 * y * z;
	result += shCoefficients[ 6 ] * ( 0.743125 * z * z - 0.247708 );
	result += shCoefficients[ 7 ] * 2.0 * 0.429043 * x * z;
	result += shCoefficients[ 8 ] * 0.429043 * ( x * x - y * y );
	return result;
}
vec3 getLightProbeIrradiance( const in vec3 lightProbe[ 9 ], const in vec3 normal ) {
	vec3 worldNormal = inverseTransformDirection( normal, viewMatrix );
	vec3 irradiance = shGetIrradianceAt( worldNormal, lightProbe );
	return irradiance;
}
vec3 getAmbientLightIrradiance( const in vec3 ambientLightColor ) {
	vec3 irradiance = ambientLightColor;
	return irradiance;
}
float getDistanceAttenuation( const in float lightDistance, const in float cutoffDistance, const in float decayExponent ) {
	float distanceFalloff = 1.0 / max( pow( lightDistance, decayExponent ), 0.01 );
	if ( cutoffDistance > 0.0 ) {
		distanceFalloff *= pow2( saturate( 1.0 - pow4( lightDistance / cutoffDistance ) ) );
	}
	return distanceFalloff;
}
float getSpotAttenuation( const in float coneCosine, const in float penumbraCosine, const in float angleCosine ) {
	return smoothstep( coneCosine, penumbraCosine, angleCosine );
}
#if NUM_DIR_LIGHTS > 0
	struct DirectionalLight {
		vec3 direction;
		vec3 color;
	};
	uniform DirectionalLight directionalLights[ NUM_DIR_LIGHTS ];
	void getDirectionalLightInfo( const in DirectionalLight directionalLight, out IncidentLight light ) {
		light.color = directionalLight.color;
		light.direction = directionalLight.direction;
		light.visible = true;
	}
#endif
#if NUM_POINT_LIGHTS > 0
	struct PointLight {
		vec3 position;
		vec3 color;
		float distance;
		float decay;
	};
	uniform PointLight pointLights[ NUM_POINT_LIGHTS ];
	void getPointLightInfo( const in PointLight pointLight, const in vec3 geometryPosition, out IncidentLight light ) {
		vec3 lVector = pointLight.position - geometryPosition;
		light.direction = normalize( lVector );
		float lightDistance = length( lVector );
		light.color = pointLight.color;
		light.color *= getDistanceAttenuation( lightDistance, pointLight.distance, pointLight.decay );
		light.visible = ( light.color != vec3( 0.0 ) );
	}
#endif
#if NUM_SPOT_LIGHTS > 0
	struct SpotLight {
		vec3 position;
		vec3 direction;
		vec3 color;
		float distance;
		float decay;
		float coneCos;
		float penumbraCos;
	};
	uniform SpotLight spotLights[ NUM_SPOT_LIGHTS ];
	void getSpotLightInfo( const in SpotLight spotLight, const in vec3 geometryPosition, out IncidentLight light ) {
		vec3 lVector = spotLight.position - geometryPosition;
		light.direction = normalize( lVector );
		float angleCos = dot( light.direction, spotLight.direction );
		float spotAttenuation = getSpotAttenuation( spotLight.coneCos, spotLight.penumbraCos, angleCos );
		if ( spotAttenuation > 0.0 ) {
			float lightDistance = length( lVector );
			light.color = spotLight.color * spotAttenuation;
			light.color *= getDistanceAttenuation( lightDistance, spotLight.distance, spotLight.decay );
			light.visible = ( light.color != vec3( 0.0 ) );
		} else {
			light.color = vec3( 0.0 );
			light.visible = false;
		}
	}
#endif
#if NUM_RECT_AREA_LIGHTS > 0
	struct RectAreaLight {
		vec3 color;
		vec3 position;
		vec3 halfWidth;
		vec3 halfHeight;
	};
	uniform sampler2D ltc_1;	uniform sampler2D ltc_2;
	uniform RectAreaLight rectAreaLights[ NUM_RECT_AREA_LIGHTS ];
#endif
#if NUM_HEMI_LIGHTS > 0
	struct HemisphereLight {
		vec3 direction;
		vec3 skyColor;
		vec3 groundColor;
	};
	uniform HemisphereLight hemisphereLights[ NUM_HEMI_LIGHTS ];
	vec3 getHemisphereLightIrradiance( const in HemisphereLight hemiLight, const in vec3 normal ) {
		float dotNL = dot( normal, hemiLight.direction );
		float hemiDiffuseWeight = 0.5 * dotNL + 0.5;
		vec3 irradiance = mix( hemiLight.groundColor, hemiLight.skyColor, hemiDiffuseWeight );
		return irradiance;
	}
#endif`,nf=`#ifdef USE_ENVMAP
	vec3 getIBLIrradiance( const in vec3 normal ) {
		#ifdef ENVMAP_TYPE_CUBE_UV
			vec3 worldNormal = inverseTransformDirection( normal, viewMatrix );
			vec4 envMapColor = textureCubeUV( envMap, envMapRotation * worldNormal, 1.0 );
			return PI * envMapColor.rgb * envMapIntensity;
		#else
			return vec3( 0.0 );
		#endif
	}
	vec3 getIBLRadiance( const in vec3 viewDir, const in vec3 normal, const in float roughness ) {
		#ifdef ENVMAP_TYPE_CUBE_UV
			vec3 reflectVec = reflect( - viewDir, normal );
			reflectVec = normalize( mix( reflectVec, normal, roughness * roughness) );
			reflectVec = inverseTransformDirection( reflectVec, viewMatrix );
			vec4 envMapColor = textureCubeUV( envMap, envMapRotation * reflectVec, roughness );
			return envMapColor.rgb * envMapIntensity;
		#else
			return vec3( 0.0 );
		#endif
	}
	#ifdef USE_ANISOTROPY
		vec3 getIBLAnisotropyRadiance( const in vec3 viewDir, const in vec3 normal, const in float roughness, const in vec3 bitangent, const in float anisotropy ) {
			#ifdef ENVMAP_TYPE_CUBE_UV
				vec3 bentNormal = cross( bitangent, viewDir );
				bentNormal = normalize( cross( bentNormal, bitangent ) );
				bentNormal = normalize( mix( bentNormal, normal, pow2( pow2( 1.0 - anisotropy * ( 1.0 - roughness ) ) ) ) );
				return getIBLRadiance( viewDir, bentNormal, roughness );
			#else
				return vec3( 0.0 );
			#endif
		}
	#endif
#endif`,rf=`ToonMaterial material;
material.diffuseColor = diffuseColor.rgb;`,sf=`varying vec3 vViewPosition;
struct ToonMaterial {
	vec3 diffuseColor;
};
void RE_Direct_Toon( const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in ToonMaterial material, inout ReflectedLight reflectedLight ) {
	vec3 irradiance = getGradientIrradiance( geometryNormal, directLight.direction ) * directLight.color;
	reflectedLight.directDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );
}
void RE_IndirectDiffuse_Toon( const in vec3 irradiance, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in ToonMaterial material, inout ReflectedLight reflectedLight ) {
	reflectedLight.indirectDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );
}
#define RE_Direct				RE_Direct_Toon
#define RE_IndirectDiffuse		RE_IndirectDiffuse_Toon`,of=`BlinnPhongMaterial material;
material.diffuseColor = diffuseColor.rgb;
material.specularColor = specular;
material.specularShininess = shininess;
material.specularStrength = specularStrength;`,af=`varying vec3 vViewPosition;
struct BlinnPhongMaterial {
	vec3 diffuseColor;
	vec3 specularColor;
	float specularShininess;
	float specularStrength;
};
void RE_Direct_BlinnPhong( const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in BlinnPhongMaterial material, inout ReflectedLight reflectedLight ) {
	float dotNL = saturate( dot( geometryNormal, directLight.direction ) );
	vec3 irradiance = dotNL * directLight.color;
	reflectedLight.directDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );
	reflectedLight.directSpecular += irradiance * BRDF_BlinnPhong( directLight.direction, geometryViewDir, geometryNormal, material.specularColor, material.specularShininess ) * material.specularStrength;
}
void RE_IndirectDiffuse_BlinnPhong( const in vec3 irradiance, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in BlinnPhongMaterial material, inout ReflectedLight reflectedLight ) {
	reflectedLight.indirectDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );
}
#define RE_Direct				RE_Direct_BlinnPhong
#define RE_IndirectDiffuse		RE_IndirectDiffuse_BlinnPhong`,lf=`PhysicalMaterial material;
material.diffuseColor = diffuseColor.rgb * ( 1.0 - metalnessFactor );
vec3 dxy = max( abs( dFdx( nonPerturbedNormal ) ), abs( dFdy( nonPerturbedNormal ) ) );
float geometryRoughness = max( max( dxy.x, dxy.y ), dxy.z );
material.roughness = max( roughnessFactor, 0.0525 );material.roughness += geometryRoughness;
material.roughness = min( material.roughness, 1.0 );
#ifdef IOR
	material.ior = ior;
	#ifdef USE_SPECULAR
		float specularIntensityFactor = specularIntensity;
		vec3 specularColorFactor = specularColor;
		#ifdef USE_SPECULAR_COLORMAP
			specularColorFactor *= texture2D( specularColorMap, vSpecularColorMapUv ).rgb;
		#endif
		#ifdef USE_SPECULAR_INTENSITYMAP
			specularIntensityFactor *= texture2D( specularIntensityMap, vSpecularIntensityMapUv ).a;
		#endif
		material.specularF90 = mix( specularIntensityFactor, 1.0, metalnessFactor );
	#else
		float specularIntensityFactor = 1.0;
		vec3 specularColorFactor = vec3( 1.0 );
		material.specularF90 = 1.0;
	#endif
	material.specularColor = mix( min( pow2( ( material.ior - 1.0 ) / ( material.ior + 1.0 ) ) * specularColorFactor, vec3( 1.0 ) ) * specularIntensityFactor, diffuseColor.rgb, metalnessFactor );
#else
	material.specularColor = mix( vec3( 0.04 ), diffuseColor.rgb, metalnessFactor );
	material.specularF90 = 1.0;
#endif
#ifdef USE_CLEARCOAT
	material.clearcoat = clearcoat;
	material.clearcoatRoughness = clearcoatRoughness;
	material.clearcoatF0 = vec3( 0.04 );
	material.clearcoatF90 = 1.0;
	#ifdef USE_CLEARCOATMAP
		material.clearcoat *= texture2D( clearcoatMap, vClearcoatMapUv ).x;
	#endif
	#ifdef USE_CLEARCOAT_ROUGHNESSMAP
		material.clearcoatRoughness *= texture2D( clearcoatRoughnessMap, vClearcoatRoughnessMapUv ).y;
	#endif
	material.clearcoat = saturate( material.clearcoat );	material.clearcoatRoughness = max( material.clearcoatRoughness, 0.0525 );
	material.clearcoatRoughness += geometryRoughness;
	material.clearcoatRoughness = min( material.clearcoatRoughness, 1.0 );
#endif
#ifdef USE_DISPERSION
	material.dispersion = dispersion;
#endif
#ifdef USE_IRIDESCENCE
	material.iridescence = iridescence;
	material.iridescenceIOR = iridescenceIOR;
	#ifdef USE_IRIDESCENCEMAP
		material.iridescence *= texture2D( iridescenceMap, vIridescenceMapUv ).r;
	#endif
	#ifdef USE_IRIDESCENCE_THICKNESSMAP
		material.iridescenceThickness = (iridescenceThicknessMaximum - iridescenceThicknessMinimum) * texture2D( iridescenceThicknessMap, vIridescenceThicknessMapUv ).g + iridescenceThicknessMinimum;
	#else
		material.iridescenceThickness = iridescenceThicknessMaximum;
	#endif
#endif
#ifdef USE_SHEEN
	material.sheenColor = sheenColor;
	#ifdef USE_SHEEN_COLORMAP
		material.sheenColor *= texture2D( sheenColorMap, vSheenColorMapUv ).rgb;
	#endif
	material.sheenRoughness = clamp( sheenRoughness, 0.07, 1.0 );
	#ifdef USE_SHEEN_ROUGHNESSMAP
		material.sheenRoughness *= texture2D( sheenRoughnessMap, vSheenRoughnessMapUv ).a;
	#endif
#endif
#ifdef USE_ANISOTROPY
	#ifdef USE_ANISOTROPYMAP
		mat2 anisotropyMat = mat2( anisotropyVector.x, anisotropyVector.y, - anisotropyVector.y, anisotropyVector.x );
		vec3 anisotropyPolar = texture2D( anisotropyMap, vAnisotropyMapUv ).rgb;
		vec2 anisotropyV = anisotropyMat * normalize( 2.0 * anisotropyPolar.rg - vec2( 1.0 ) ) * anisotropyPolar.b;
	#else
		vec2 anisotropyV = anisotropyVector;
	#endif
	material.anisotropy = length( anisotropyV );
	if( material.anisotropy == 0.0 ) {
		anisotropyV = vec2( 1.0, 0.0 );
	} else {
		anisotropyV /= material.anisotropy;
		material.anisotropy = saturate( material.anisotropy );
	}
	material.alphaT = mix( pow2( material.roughness ), 1.0, pow2( material.anisotropy ) );
	material.anisotropyT = tbn[ 0 ] * anisotropyV.x + tbn[ 1 ] * anisotropyV.y;
	material.anisotropyB = tbn[ 1 ] * anisotropyV.x - tbn[ 0 ] * anisotropyV.y;
#endif`,cf=`struct PhysicalMaterial {
	vec3 diffuseColor;
	float roughness;
	vec3 specularColor;
	float specularF90;
	float dispersion;
	#ifdef USE_CLEARCOAT
		float clearcoat;
		float clearcoatRoughness;
		vec3 clearcoatF0;
		float clearcoatF90;
	#endif
	#ifdef USE_IRIDESCENCE
		float iridescence;
		float iridescenceIOR;
		float iridescenceThickness;
		vec3 iridescenceFresnel;
		vec3 iridescenceF0;
	#endif
	#ifdef USE_SHEEN
		vec3 sheenColor;
		float sheenRoughness;
	#endif
	#ifdef IOR
		float ior;
	#endif
	#ifdef USE_TRANSMISSION
		float transmission;
		float transmissionAlpha;
		float thickness;
		float attenuationDistance;
		vec3 attenuationColor;
	#endif
	#ifdef USE_ANISOTROPY
		float anisotropy;
		float alphaT;
		vec3 anisotropyT;
		vec3 anisotropyB;
	#endif
};
vec3 clearcoatSpecularDirect = vec3( 0.0 );
vec3 clearcoatSpecularIndirect = vec3( 0.0 );
vec3 sheenSpecularDirect = vec3( 0.0 );
vec3 sheenSpecularIndirect = vec3(0.0 );
vec3 Schlick_to_F0( const in vec3 f, const in float f90, const in float dotVH ) {
    float x = clamp( 1.0 - dotVH, 0.0, 1.0 );
    float x2 = x * x;
    float x5 = clamp( x * x2 * x2, 0.0, 0.9999 );
    return ( f - vec3( f90 ) * x5 ) / ( 1.0 - x5 );
}
float V_GGX_SmithCorrelated( const in float alpha, const in float dotNL, const in float dotNV ) {
	float a2 = pow2( alpha );
	float gv = dotNL * sqrt( a2 + ( 1.0 - a2 ) * pow2( dotNV ) );
	float gl = dotNV * sqrt( a2 + ( 1.0 - a2 ) * pow2( dotNL ) );
	return 0.5 / max( gv + gl, EPSILON );
}
float D_GGX( const in float alpha, const in float dotNH ) {
	float a2 = pow2( alpha );
	float denom = pow2( dotNH ) * ( a2 - 1.0 ) + 1.0;
	return RECIPROCAL_PI * a2 / pow2( denom );
}
#ifdef USE_ANISOTROPY
	float V_GGX_SmithCorrelated_Anisotropic( const in float alphaT, const in float alphaB, const in float dotTV, const in float dotBV, const in float dotTL, const in float dotBL, const in float dotNV, const in float dotNL ) {
		float gv = dotNL * length( vec3( alphaT * dotTV, alphaB * dotBV, dotNV ) );
		float gl = dotNV * length( vec3( alphaT * dotTL, alphaB * dotBL, dotNL ) );
		float v = 0.5 / ( gv + gl );
		return saturate(v);
	}
	float D_GGX_Anisotropic( const in float alphaT, const in float alphaB, const in float dotNH, const in float dotTH, const in float dotBH ) {
		float a2 = alphaT * alphaB;
		highp vec3 v = vec3( alphaB * dotTH, alphaT * dotBH, a2 * dotNH );
		highp float v2 = dot( v, v );
		float w2 = a2 / v2;
		return RECIPROCAL_PI * a2 * pow2 ( w2 );
	}
#endif
#ifdef USE_CLEARCOAT
	vec3 BRDF_GGX_Clearcoat( const in vec3 lightDir, const in vec3 viewDir, const in vec3 normal, const in PhysicalMaterial material) {
		vec3 f0 = material.clearcoatF0;
		float f90 = material.clearcoatF90;
		float roughness = material.clearcoatRoughness;
		float alpha = pow2( roughness );
		vec3 halfDir = normalize( lightDir + viewDir );
		float dotNL = saturate( dot( normal, lightDir ) );
		float dotNV = saturate( dot( normal, viewDir ) );
		float dotNH = saturate( dot( normal, halfDir ) );
		float dotVH = saturate( dot( viewDir, halfDir ) );
		vec3 F = F_Schlick( f0, f90, dotVH );
		float V = V_GGX_SmithCorrelated( alpha, dotNL, dotNV );
		float D = D_GGX( alpha, dotNH );
		return F * ( V * D );
	}
#endif
vec3 BRDF_GGX( const in vec3 lightDir, const in vec3 viewDir, const in vec3 normal, const in PhysicalMaterial material ) {
	vec3 f0 = material.specularColor;
	float f90 = material.specularF90;
	float roughness = material.roughness;
	float alpha = pow2( roughness );
	vec3 halfDir = normalize( lightDir + viewDir );
	float dotNL = saturate( dot( normal, lightDir ) );
	float dotNV = saturate( dot( normal, viewDir ) );
	float dotNH = saturate( dot( normal, halfDir ) );
	float dotVH = saturate( dot( viewDir, halfDir ) );
	vec3 F = F_Schlick( f0, f90, dotVH );
	#ifdef USE_IRIDESCENCE
		F = mix( F, material.iridescenceFresnel, material.iridescence );
	#endif
	#ifdef USE_ANISOTROPY
		float dotTL = dot( material.anisotropyT, lightDir );
		float dotTV = dot( material.anisotropyT, viewDir );
		float dotTH = dot( material.anisotropyT, halfDir );
		float dotBL = dot( material.anisotropyB, lightDir );
		float dotBV = dot( material.anisotropyB, viewDir );
		float dotBH = dot( material.anisotropyB, halfDir );
		float V = V_GGX_SmithCorrelated_Anisotropic( material.alphaT, alpha, dotTV, dotBV, dotTL, dotBL, dotNV, dotNL );
		float D = D_GGX_Anisotropic( material.alphaT, alpha, dotNH, dotTH, dotBH );
	#else
		float V = V_GGX_SmithCorrelated( alpha, dotNL, dotNV );
		float D = D_GGX( alpha, dotNH );
	#endif
	return F * ( V * D );
}
vec2 LTC_Uv( const in vec3 N, const in vec3 V, const in float roughness ) {
	const float LUT_SIZE = 64.0;
	const float LUT_SCALE = ( LUT_SIZE - 1.0 ) / LUT_SIZE;
	const float LUT_BIAS = 0.5 / LUT_SIZE;
	float dotNV = saturate( dot( N, V ) );
	vec2 uv = vec2( roughness, sqrt( 1.0 - dotNV ) );
	uv = uv * LUT_SCALE + LUT_BIAS;
	return uv;
}
float LTC_ClippedSphereFormFactor( const in vec3 f ) {
	float l = length( f );
	return max( ( l * l + f.z ) / ( l + 1.0 ), 0.0 );
}
vec3 LTC_EdgeVectorFormFactor( const in vec3 v1, const in vec3 v2 ) {
	float x = dot( v1, v2 );
	float y = abs( x );
	float a = 0.8543985 + ( 0.4965155 + 0.0145206 * y ) * y;
	float b = 3.4175940 + ( 4.1616724 + y ) * y;
	float v = a / b;
	float theta_sintheta = ( x > 0.0 ) ? v : 0.5 * inversesqrt( max( 1.0 - x * x, 1e-7 ) ) - v;
	return cross( v1, v2 ) * theta_sintheta;
}
vec3 LTC_Evaluate( const in vec3 N, const in vec3 V, const in vec3 P, const in mat3 mInv, const in vec3 rectCoords[ 4 ] ) {
	vec3 v1 = rectCoords[ 1 ] - rectCoords[ 0 ];
	vec3 v2 = rectCoords[ 3 ] - rectCoords[ 0 ];
	vec3 lightNormal = cross( v1, v2 );
	if( dot( lightNormal, P - rectCoords[ 0 ] ) < 0.0 ) return vec3( 0.0 );
	vec3 T1, T2;
	T1 = normalize( V - N * dot( V, N ) );
	T2 = - cross( N, T1 );
	mat3 mat = mInv * transposeMat3( mat3( T1, T2, N ) );
	vec3 coords[ 4 ];
	coords[ 0 ] = mat * ( rectCoords[ 0 ] - P );
	coords[ 1 ] = mat * ( rectCoords[ 1 ] - P );
	coords[ 2 ] = mat * ( rectCoords[ 2 ] - P );
	coords[ 3 ] = mat * ( rectCoords[ 3 ] - P );
	coords[ 0 ] = normalize( coords[ 0 ] );
	coords[ 1 ] = normalize( coords[ 1 ] );
	coords[ 2 ] = normalize( coords[ 2 ] );
	coords[ 3 ] = normalize( coords[ 3 ] );
	vec3 vectorFormFactor = vec3( 0.0 );
	vectorFormFactor += LTC_EdgeVectorFormFactor( coords[ 0 ], coords[ 1 ] );
	vectorFormFactor += LTC_EdgeVectorFormFactor( coords[ 1 ], coords[ 2 ] );
	vectorFormFactor += LTC_EdgeVectorFormFactor( coords[ 2 ], coords[ 3 ] );
	vectorFormFactor += LTC_EdgeVectorFormFactor( coords[ 3 ], coords[ 0 ] );
	float result = LTC_ClippedSphereFormFactor( vectorFormFactor );
	return vec3( result );
}
#if defined( USE_SHEEN )
float D_Charlie( float roughness, float dotNH ) {
	float alpha = pow2( roughness );
	float invAlpha = 1.0 / alpha;
	float cos2h = dotNH * dotNH;
	float sin2h = max( 1.0 - cos2h, 0.0078125 );
	return ( 2.0 + invAlpha ) * pow( sin2h, invAlpha * 0.5 ) / ( 2.0 * PI );
}
float V_Neubelt( float dotNV, float dotNL ) {
	return saturate( 1.0 / ( 4.0 * ( dotNL + dotNV - dotNL * dotNV ) ) );
}
vec3 BRDF_Sheen( const in vec3 lightDir, const in vec3 viewDir, const in vec3 normal, vec3 sheenColor, const in float sheenRoughness ) {
	vec3 halfDir = normalize( lightDir + viewDir );
	float dotNL = saturate( dot( normal, lightDir ) );
	float dotNV = saturate( dot( normal, viewDir ) );
	float dotNH = saturate( dot( normal, halfDir ) );
	float D = D_Charlie( sheenRoughness, dotNH );
	float V = V_Neubelt( dotNV, dotNL );
	return sheenColor * ( D * V );
}
#endif
float IBLSheenBRDF( const in vec3 normal, const in vec3 viewDir, const in float roughness ) {
	float dotNV = saturate( dot( normal, viewDir ) );
	float r2 = roughness * roughness;
	float a = roughness < 0.25 ? -339.2 * r2 + 161.4 * roughness - 25.9 : -8.48 * r2 + 14.3 * roughness - 9.95;
	float b = roughness < 0.25 ? 44.0 * r2 - 23.7 * roughness + 3.26 : 1.97 * r2 - 3.27 * roughness + 0.72;
	float DG = exp( a * dotNV + b ) + ( roughness < 0.25 ? 0.0 : 0.1 * ( roughness - 0.25 ) );
	return saturate( DG * RECIPROCAL_PI );
}
vec2 DFGApprox( const in vec3 normal, const in vec3 viewDir, const in float roughness ) {
	float dotNV = saturate( dot( normal, viewDir ) );
	const vec4 c0 = vec4( - 1, - 0.0275, - 0.572, 0.022 );
	const vec4 c1 = vec4( 1, 0.0425, 1.04, - 0.04 );
	vec4 r = roughness * c0 + c1;
	float a004 = min( r.x * r.x, exp2( - 9.28 * dotNV ) ) * r.x + r.y;
	vec2 fab = vec2( - 1.04, 1.04 ) * a004 + r.zw;
	return fab;
}
vec3 EnvironmentBRDF( const in vec3 normal, const in vec3 viewDir, const in vec3 specularColor, const in float specularF90, const in float roughness ) {
	vec2 fab = DFGApprox( normal, viewDir, roughness );
	return specularColor * fab.x + specularF90 * fab.y;
}
#ifdef USE_IRIDESCENCE
void computeMultiscatteringIridescence( const in vec3 normal, const in vec3 viewDir, const in vec3 specularColor, const in float specularF90, const in float iridescence, const in vec3 iridescenceF0, const in float roughness, inout vec3 singleScatter, inout vec3 multiScatter ) {
#else
void computeMultiscattering( const in vec3 normal, const in vec3 viewDir, const in vec3 specularColor, const in float specularF90, const in float roughness, inout vec3 singleScatter, inout vec3 multiScatter ) {
#endif
	vec2 fab = DFGApprox( normal, viewDir, roughness );
	#ifdef USE_IRIDESCENCE
		vec3 Fr = mix( specularColor, iridescenceF0, iridescence );
	#else
		vec3 Fr = specularColor;
	#endif
	vec3 FssEss = Fr * fab.x + specularF90 * fab.y;
	float Ess = fab.x + fab.y;
	float Ems = 1.0 - Ess;
	vec3 Favg = Fr + ( 1.0 - Fr ) * 0.047619;	vec3 Fms = FssEss * Favg / ( 1.0 - Ems * Favg );
	singleScatter += FssEss;
	multiScatter += Fms * Ems;
}
#if NUM_RECT_AREA_LIGHTS > 0
	void RE_Direct_RectArea_Physical( const in RectAreaLight rectAreaLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in PhysicalMaterial material, inout ReflectedLight reflectedLight ) {
		vec3 normal = geometryNormal;
		vec3 viewDir = geometryViewDir;
		vec3 position = geometryPosition;
		vec3 lightPos = rectAreaLight.position;
		vec3 halfWidth = rectAreaLight.halfWidth;
		vec3 halfHeight = rectAreaLight.halfHeight;
		vec3 lightColor = rectAreaLight.color;
		float roughness = material.roughness;
		vec3 rectCoords[ 4 ];
		rectCoords[ 0 ] = lightPos + halfWidth - halfHeight;		rectCoords[ 1 ] = lightPos - halfWidth - halfHeight;
		rectCoords[ 2 ] = lightPos - halfWidth + halfHeight;
		rectCoords[ 3 ] = lightPos + halfWidth + halfHeight;
		vec2 uv = LTC_Uv( normal, viewDir, roughness );
		vec4 t1 = texture2D( ltc_1, uv );
		vec4 t2 = texture2D( ltc_2, uv );
		mat3 mInv = mat3(
			vec3( t1.x, 0, t1.y ),
			vec3(    0, 1,    0 ),
			vec3( t1.z, 0, t1.w )
		);
		vec3 fresnel = ( material.specularColor * t2.x + ( vec3( 1.0 ) - material.specularColor ) * t2.y );
		reflectedLight.directSpecular += lightColor * fresnel * LTC_Evaluate( normal, viewDir, position, mInv, rectCoords );
		reflectedLight.directDiffuse += lightColor * material.diffuseColor * LTC_Evaluate( normal, viewDir, position, mat3( 1.0 ), rectCoords );
	}
#endif
void RE_Direct_Physical( const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in PhysicalMaterial material, inout ReflectedLight reflectedLight ) {
	float dotNL = saturate( dot( geometryNormal, directLight.direction ) );
	vec3 irradiance = dotNL * directLight.color;
	#ifdef USE_CLEARCOAT
		float dotNLcc = saturate( dot( geometryClearcoatNormal, directLight.direction ) );
		vec3 ccIrradiance = dotNLcc * directLight.color;
		clearcoatSpecularDirect += ccIrradiance * BRDF_GGX_Clearcoat( directLight.direction, geometryViewDir, geometryClearcoatNormal, material );
	#endif
	#ifdef USE_SHEEN
		sheenSpecularDirect += irradiance * BRDF_Sheen( directLight.direction, geometryViewDir, geometryNormal, material.sheenColor, material.sheenRoughness );
	#endif
	reflectedLight.directSpecular += irradiance * BRDF_GGX( directLight.direction, geometryViewDir, geometryNormal, material );
	reflectedLight.directDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );
}
void RE_IndirectDiffuse_Physical( const in vec3 irradiance, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in PhysicalMaterial material, inout ReflectedLight reflectedLight ) {
	reflectedLight.indirectDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );
}
void RE_IndirectSpecular_Physical( const in vec3 radiance, const in vec3 irradiance, const in vec3 clearcoatRadiance, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in PhysicalMaterial material, inout ReflectedLight reflectedLight) {
	#ifdef USE_CLEARCOAT
		clearcoatSpecularIndirect += clearcoatRadiance * EnvironmentBRDF( geometryClearcoatNormal, geometryViewDir, material.clearcoatF0, material.clearcoatF90, material.clearcoatRoughness );
	#endif
	#ifdef USE_SHEEN
		sheenSpecularIndirect += irradiance * material.sheenColor * IBLSheenBRDF( geometryNormal, geometryViewDir, material.sheenRoughness );
	#endif
	vec3 singleScattering = vec3( 0.0 );
	vec3 multiScattering = vec3( 0.0 );
	vec3 cosineWeightedIrradiance = irradiance * RECIPROCAL_PI;
	#ifdef USE_IRIDESCENCE
		computeMultiscatteringIridescence( geometryNormal, geometryViewDir, material.specularColor, material.specularF90, material.iridescence, material.iridescenceFresnel, material.roughness, singleScattering, multiScattering );
	#else
		computeMultiscattering( geometryNormal, geometryViewDir, material.specularColor, material.specularF90, material.roughness, singleScattering, multiScattering );
	#endif
	vec3 totalScattering = singleScattering + multiScattering;
	vec3 diffuse = material.diffuseColor * ( 1.0 - max( max( totalScattering.r, totalScattering.g ), totalScattering.b ) );
	reflectedLight.indirectSpecular += radiance * singleScattering;
	reflectedLight.indirectSpecular += multiScattering * cosineWeightedIrradiance;
	reflectedLight.indirectDiffuse += diffuse * cosineWeightedIrradiance;
}
#define RE_Direct				RE_Direct_Physical
#define RE_Direct_RectArea		RE_Direct_RectArea_Physical
#define RE_IndirectDiffuse		RE_IndirectDiffuse_Physical
#define RE_IndirectSpecular		RE_IndirectSpecular_Physical
float computeSpecularOcclusion( const in float dotNV, const in float ambientOcclusion, const in float roughness ) {
	return saturate( pow( dotNV + ambientOcclusion, exp2( - 16.0 * roughness - 1.0 ) ) - 1.0 + ambientOcclusion );
}`,uf=`
vec3 geometryPosition = - vViewPosition;
vec3 geometryNormal = normal;
vec3 geometryViewDir = ( isOrthographic ) ? vec3( 0, 0, 1 ) : normalize( vViewPosition );
vec3 geometryClearcoatNormal = vec3( 0.0 );
#ifdef USE_CLEARCOAT
	geometryClearcoatNormal = clearcoatNormal;
#endif
#ifdef USE_IRIDESCENCE
	float dotNVi = saturate( dot( normal, geometryViewDir ) );
	if ( material.iridescenceThickness == 0.0 ) {
		material.iridescence = 0.0;
	} else {
		material.iridescence = saturate( material.iridescence );
	}
	if ( material.iridescence > 0.0 ) {
		material.iridescenceFresnel = evalIridescence( 1.0, material.iridescenceIOR, dotNVi, material.iridescenceThickness, material.specularColor );
		material.iridescenceF0 = Schlick_to_F0( material.iridescenceFresnel, 1.0, dotNVi );
	}
#endif
IncidentLight directLight;
#if ( NUM_POINT_LIGHTS > 0 ) && defined( RE_Direct )
	PointLight pointLight;
	#if defined( USE_SHADOWMAP ) && NUM_POINT_LIGHT_SHADOWS > 0
	PointLightShadow pointLightShadow;
	#endif
	#pragma unroll_loop_start
	for ( int i = 0; i < NUM_POINT_LIGHTS; i ++ ) {
		pointLight = pointLights[ i ];
		getPointLightInfo( pointLight, geometryPosition, directLight );
		#if defined( USE_SHADOWMAP ) && ( UNROLLED_LOOP_INDEX < NUM_POINT_LIGHT_SHADOWS )
		pointLightShadow = pointLightShadows[ i ];
		directLight.color *= ( directLight.visible && receiveShadow ) ? getPointShadow( pointShadowMap[ i ], pointLightShadow.shadowMapSize, pointLightShadow.shadowIntensity, pointLightShadow.shadowBias, pointLightShadow.shadowRadius, vPointShadowCoord[ i ], pointLightShadow.shadowCameraNear, pointLightShadow.shadowCameraFar ) : 1.0;
		#endif
		RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
	}
	#pragma unroll_loop_end
#endif
#if ( NUM_SPOT_LIGHTS > 0 ) && defined( RE_Direct )
	SpotLight spotLight;
	vec4 spotColor;
	vec3 spotLightCoord;
	bool inSpotLightMap;
	#if defined( USE_SHADOWMAP ) && NUM_SPOT_LIGHT_SHADOWS > 0
	SpotLightShadow spotLightShadow;
	#endif
	#pragma unroll_loop_start
	for ( int i = 0; i < NUM_SPOT_LIGHTS; i ++ ) {
		spotLight = spotLights[ i ];
		getSpotLightInfo( spotLight, geometryPosition, directLight );
		#if ( UNROLLED_LOOP_INDEX < NUM_SPOT_LIGHT_SHADOWS_WITH_MAPS )
		#define SPOT_LIGHT_MAP_INDEX UNROLLED_LOOP_INDEX
		#elif ( UNROLLED_LOOP_INDEX < NUM_SPOT_LIGHT_SHADOWS )
		#define SPOT_LIGHT_MAP_INDEX NUM_SPOT_LIGHT_MAPS
		#else
		#define SPOT_LIGHT_MAP_INDEX ( UNROLLED_LOOP_INDEX - NUM_SPOT_LIGHT_SHADOWS + NUM_SPOT_LIGHT_SHADOWS_WITH_MAPS )
		#endif
		#if ( SPOT_LIGHT_MAP_INDEX < NUM_SPOT_LIGHT_MAPS )
			spotLightCoord = vSpotLightCoord[ i ].xyz / vSpotLightCoord[ i ].w;
			inSpotLightMap = all( lessThan( abs( spotLightCoord * 2. - 1. ), vec3( 1.0 ) ) );
			spotColor = texture2D( spotLightMap[ SPOT_LIGHT_MAP_INDEX ], spotLightCoord.xy );
			directLight.color = inSpotLightMap ? directLight.color * spotColor.rgb : directLight.color;
		#endif
		#undef SPOT_LIGHT_MAP_INDEX
		#if defined( USE_SHADOWMAP ) && ( UNROLLED_LOOP_INDEX < NUM_SPOT_LIGHT_SHADOWS )
		spotLightShadow = spotLightShadows[ i ];
		directLight.color *= ( directLight.visible && receiveShadow ) ? getShadow( spotShadowMap[ i ], spotLightShadow.shadowMapSize, spotLightShadow.shadowIntensity, spotLightShadow.shadowBias, spotLightShadow.shadowRadius, vSpotLightCoord[ i ] ) : 1.0;
		#endif
		RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
	}
	#pragma unroll_loop_end
#endif
#if ( NUM_DIR_LIGHTS > 0 ) && defined( RE_Direct )
	DirectionalLight directionalLight;
	#if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 0
	DirectionalLightShadow directionalLightShadow;
	#endif
	#pragma unroll_loop_start
	for ( int i = 0; i < NUM_DIR_LIGHTS; i ++ ) {
		directionalLight = directionalLights[ i ];
		getDirectionalLightInfo( directionalLight, directLight );
		#if defined( USE_SHADOWMAP ) && ( UNROLLED_LOOP_INDEX < NUM_DIR_LIGHT_SHADOWS )
		directionalLightShadow = directionalLightShadows[ i ];
		directLight.color *= ( directLight.visible && receiveShadow ) ? getShadow( directionalShadowMap[ i ], directionalLightShadow.shadowMapSize, directionalLightShadow.shadowIntensity, directionalLightShadow.shadowBias, directionalLightShadow.shadowRadius, vDirectionalShadowCoord[ i ] ) : 1.0;
		#endif
		RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
	}
	#pragma unroll_loop_end
#endif
#if ( NUM_RECT_AREA_LIGHTS > 0 ) && defined( RE_Direct_RectArea )
	RectAreaLight rectAreaLight;
	#pragma unroll_loop_start
	for ( int i = 0; i < NUM_RECT_AREA_LIGHTS; i ++ ) {
		rectAreaLight = rectAreaLights[ i ];
		RE_Direct_RectArea( rectAreaLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
	}
	#pragma unroll_loop_end
#endif
#if defined( RE_IndirectDiffuse )
	vec3 iblIrradiance = vec3( 0.0 );
	vec3 irradiance = getAmbientLightIrradiance( ambientLightColor );
	#if defined( USE_LIGHT_PROBES )
		irradiance += getLightProbeIrradiance( lightProbe, geometryNormal );
	#endif
	#if ( NUM_HEMI_LIGHTS > 0 )
		#pragma unroll_loop_start
		for ( int i = 0; i < NUM_HEMI_LIGHTS; i ++ ) {
			irradiance += getHemisphereLightIrradiance( hemisphereLights[ i ], geometryNormal );
		}
		#pragma unroll_loop_end
	#endif
#endif
#if defined( RE_IndirectSpecular )
	vec3 radiance = vec3( 0.0 );
	vec3 clearcoatRadiance = vec3( 0.0 );
#endif`,hf=`#if defined( RE_IndirectDiffuse )
	#ifdef USE_LIGHTMAP
		vec4 lightMapTexel = texture2D( lightMap, vLightMapUv );
		vec3 lightMapIrradiance = lightMapTexel.rgb * lightMapIntensity;
		irradiance += lightMapIrradiance;
	#endif
	#if defined( USE_ENVMAP ) && defined( STANDARD ) && defined( ENVMAP_TYPE_CUBE_UV )
		iblIrradiance += getIBLIrradiance( geometryNormal );
	#endif
#endif
#if defined( USE_ENVMAP ) && defined( RE_IndirectSpecular )
	#ifdef USE_ANISOTROPY
		radiance += getIBLAnisotropyRadiance( geometryViewDir, geometryNormal, material.roughness, material.anisotropyB, material.anisotropy );
	#else
		radiance += getIBLRadiance( geometryViewDir, geometryNormal, material.roughness );
	#endif
	#ifdef USE_CLEARCOAT
		clearcoatRadiance += getIBLRadiance( geometryViewDir, geometryClearcoatNormal, material.clearcoatRoughness );
	#endif
#endif`,ff=`#if defined( RE_IndirectDiffuse )
	RE_IndirectDiffuse( irradiance, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
#endif
#if defined( RE_IndirectSpecular )
	RE_IndirectSpecular( radiance, iblIrradiance, clearcoatRadiance, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
#endif`,df=`#if defined( USE_LOGDEPTHBUF )
	gl_FragDepth = vIsPerspective == 0.0 ? gl_FragCoord.z : log2( vFragDepth ) * logDepthBufFC * 0.5;
#endif`,pf=`#if defined( USE_LOGDEPTHBUF )
	uniform float logDepthBufFC;
	varying float vFragDepth;
	varying float vIsPerspective;
#endif`,mf=`#ifdef USE_LOGDEPTHBUF
	varying float vFragDepth;
	varying float vIsPerspective;
#endif`,gf=`#ifdef USE_LOGDEPTHBUF
	vFragDepth = 1.0 + gl_Position.w;
	vIsPerspective = float( isPerspectiveMatrix( projectionMatrix ) );
#endif`,vf=`#ifdef USE_MAP
	vec4 sampledDiffuseColor = texture2D( map, vMapUv );
	#ifdef DECODE_VIDEO_TEXTURE
		sampledDiffuseColor = sRGBTransferEOTF( sampledDiffuseColor );
	#endif
	diffuseColor *= sampledDiffuseColor;
#endif`,_f=`#ifdef USE_MAP
	uniform sampler2D map;
#endif`,xf=`#if defined( USE_MAP ) || defined( USE_ALPHAMAP )
	#if defined( USE_POINTS_UV )
		vec2 uv = vUv;
	#else
		vec2 uv = ( uvTransform * vec3( gl_PointCoord.x, 1.0 - gl_PointCoord.y, 1 ) ).xy;
	#endif
#endif
#ifdef USE_MAP
	diffuseColor *= texture2D( map, uv );
#endif
#ifdef USE_ALPHAMAP
	diffuseColor.a *= texture2D( alphaMap, uv ).g;
#endif`,Mf=`#if defined( USE_POINTS_UV )
	varying vec2 vUv;
#else
	#if defined( USE_MAP ) || defined( USE_ALPHAMAP )
		uniform mat3 uvTransform;
	#endif
#endif
#ifdef USE_MAP
	uniform sampler2D map;
#endif
#ifdef USE_ALPHAMAP
	uniform sampler2D alphaMap;
#endif`,Sf=`float metalnessFactor = metalness;
#ifdef USE_METALNESSMAP
	vec4 texelMetalness = texture2D( metalnessMap, vMetalnessMapUv );
	metalnessFactor *= texelMetalness.b;
#endif`,yf=`#ifdef USE_METALNESSMAP
	uniform sampler2D metalnessMap;
#endif`,Ef=`#ifdef USE_INSTANCING_MORPH
	float morphTargetInfluences[ MORPHTARGETS_COUNT ];
	float morphTargetBaseInfluence = texelFetch( morphTexture, ivec2( 0, gl_InstanceID ), 0 ).r;
	for ( int i = 0; i < MORPHTARGETS_COUNT; i ++ ) {
		morphTargetInfluences[i] =  texelFetch( morphTexture, ivec2( i + 1, gl_InstanceID ), 0 ).r;
	}
#endif`,wf=`#if defined( USE_MORPHCOLORS )
	vColor *= morphTargetBaseInfluence;
	for ( int i = 0; i < MORPHTARGETS_COUNT; i ++ ) {
		#if defined( USE_COLOR_ALPHA )
			if ( morphTargetInfluences[ i ] != 0.0 ) vColor += getMorph( gl_VertexID, i, 2 ) * morphTargetInfluences[ i ];
		#elif defined( USE_COLOR )
			if ( morphTargetInfluences[ i ] != 0.0 ) vColor += getMorph( gl_VertexID, i, 2 ).rgb * morphTargetInfluences[ i ];
		#endif
	}
#endif`,Tf=`#ifdef USE_MORPHNORMALS
	objectNormal *= morphTargetBaseInfluence;
	for ( int i = 0; i < MORPHTARGETS_COUNT; i ++ ) {
		if ( morphTargetInfluences[ i ] != 0.0 ) objectNormal += getMorph( gl_VertexID, i, 1 ).xyz * morphTargetInfluences[ i ];
	}
#endif`,bf=`#ifdef USE_MORPHTARGETS
	#ifndef USE_INSTANCING_MORPH
		uniform float morphTargetBaseInfluence;
		uniform float morphTargetInfluences[ MORPHTARGETS_COUNT ];
	#endif
	uniform sampler2DArray morphTargetsTexture;
	uniform ivec2 morphTargetsTextureSize;
	vec4 getMorph( const in int vertexIndex, const in int morphTargetIndex, const in int offset ) {
		int texelIndex = vertexIndex * MORPHTARGETS_TEXTURE_STRIDE + offset;
		int y = texelIndex / morphTargetsTextureSize.x;
		int x = texelIndex - y * morphTargetsTextureSize.x;
		ivec3 morphUV = ivec3( x, y, morphTargetIndex );
		return texelFetch( morphTargetsTexture, morphUV, 0 );
	}
#endif`,Af=`#ifdef USE_MORPHTARGETS
	transformed *= morphTargetBaseInfluence;
	for ( int i = 0; i < MORPHTARGETS_COUNT; i ++ ) {
		if ( morphTargetInfluences[ i ] != 0.0 ) transformed += getMorph( gl_VertexID, i, 0 ).xyz * morphTargetInfluences[ i ];
	}
#endif`,Rf=`float faceDirection = gl_FrontFacing ? 1.0 : - 1.0;
#ifdef FLAT_SHADED
	vec3 fdx = dFdx( vViewPosition );
	vec3 fdy = dFdy( vViewPosition );
	vec3 normal = normalize( cross( fdx, fdy ) );
#else
	vec3 normal = normalize( vNormal );
	#ifdef DOUBLE_SIDED
		normal *= faceDirection;
	#endif
#endif
#if defined( USE_NORMALMAP_TANGENTSPACE ) || defined( USE_CLEARCOAT_NORMALMAP ) || defined( USE_ANISOTROPY )
	#ifdef USE_TANGENT
		mat3 tbn = mat3( normalize( vTangent ), normalize( vBitangent ), normal );
	#else
		mat3 tbn = getTangentFrame( - vViewPosition, normal,
		#if defined( USE_NORMALMAP )
			vNormalMapUv
		#elif defined( USE_CLEARCOAT_NORMALMAP )
			vClearcoatNormalMapUv
		#else
			vUv
		#endif
		);
	#endif
	#if defined( DOUBLE_SIDED ) && ! defined( FLAT_SHADED )
		tbn[0] *= faceDirection;
		tbn[1] *= faceDirection;
	#endif
#endif
#ifdef USE_CLEARCOAT_NORMALMAP
	#ifdef USE_TANGENT
		mat3 tbn2 = mat3( normalize( vTangent ), normalize( vBitangent ), normal );
	#else
		mat3 tbn2 = getTangentFrame( - vViewPosition, normal, vClearcoatNormalMapUv );
	#endif
	#if defined( DOUBLE_SIDED ) && ! defined( FLAT_SHADED )
		tbn2[0] *= faceDirection;
		tbn2[1] *= faceDirection;
	#endif
#endif
vec3 nonPerturbedNormal = normal;`,Cf=`#ifdef USE_NORMALMAP_OBJECTSPACE
	normal = texture2D( normalMap, vNormalMapUv ).xyz * 2.0 - 1.0;
	#ifdef FLIP_SIDED
		normal = - normal;
	#endif
	#ifdef DOUBLE_SIDED
		normal = normal * faceDirection;
	#endif
	normal = normalize( normalMatrix * normal );
#elif defined( USE_NORMALMAP_TANGENTSPACE )
	vec3 mapN = texture2D( normalMap, vNormalMapUv ).xyz * 2.0 - 1.0;
	mapN.xy *= normalScale;
	normal = normalize( tbn * mapN );
#elif defined( USE_BUMPMAP )
	normal = perturbNormalArb( - vViewPosition, normal, dHdxy_fwd(), faceDirection );
#endif`,Pf=`#ifndef FLAT_SHADED
	varying vec3 vNormal;
	#ifdef USE_TANGENT
		varying vec3 vTangent;
		varying vec3 vBitangent;
	#endif
#endif`,Lf=`#ifndef FLAT_SHADED
	varying vec3 vNormal;
	#ifdef USE_TANGENT
		varying vec3 vTangent;
		varying vec3 vBitangent;
	#endif
#endif`,Df=`#ifndef FLAT_SHADED
	vNormal = normalize( transformedNormal );
	#ifdef USE_TANGENT
		vTangent = normalize( transformedTangent );
		vBitangent = normalize( cross( vNormal, vTangent ) * tangent.w );
	#endif
#endif`,If=`#ifdef USE_NORMALMAP
	uniform sampler2D normalMap;
	uniform vec2 normalScale;
#endif
#ifdef USE_NORMALMAP_OBJECTSPACE
	uniform mat3 normalMatrix;
#endif
#if ! defined ( USE_TANGENT ) && ( defined ( USE_NORMALMAP_TANGENTSPACE ) || defined ( USE_CLEARCOAT_NORMALMAP ) || defined( USE_ANISOTROPY ) )
	mat3 getTangentFrame( vec3 eye_pos, vec3 surf_norm, vec2 uv ) {
		vec3 q0 = dFdx( eye_pos.xyz );
		vec3 q1 = dFdy( eye_pos.xyz );
		vec2 st0 = dFdx( uv.st );
		vec2 st1 = dFdy( uv.st );
		vec3 N = surf_norm;
		vec3 q1perp = cross( q1, N );
		vec3 q0perp = cross( N, q0 );
		vec3 T = q1perp * st0.x + q0perp * st1.x;
		vec3 B = q1perp * st0.y + q0perp * st1.y;
		float det = max( dot( T, T ), dot( B, B ) );
		float scale = ( det == 0.0 ) ? 0.0 : inversesqrt( det );
		return mat3( T * scale, B * scale, N );
	}
#endif`,Uf=`#ifdef USE_CLEARCOAT
	vec3 clearcoatNormal = nonPerturbedNormal;
#endif`,Ff=`#ifdef USE_CLEARCOAT_NORMALMAP
	vec3 clearcoatMapN = texture2D( clearcoatNormalMap, vClearcoatNormalMapUv ).xyz * 2.0 - 1.0;
	clearcoatMapN.xy *= clearcoatNormalScale;
	clearcoatNormal = normalize( tbn2 * clearcoatMapN );
#endif`,Nf=`#ifdef USE_CLEARCOATMAP
	uniform sampler2D clearcoatMap;
#endif
#ifdef USE_CLEARCOAT_NORMALMAP
	uniform sampler2D clearcoatNormalMap;
	uniform vec2 clearcoatNormalScale;
#endif
#ifdef USE_CLEARCOAT_ROUGHNESSMAP
	uniform sampler2D clearcoatRoughnessMap;
#endif`,Of=`#ifdef USE_IRIDESCENCEMAP
	uniform sampler2D iridescenceMap;
#endif
#ifdef USE_IRIDESCENCE_THICKNESSMAP
	uniform sampler2D iridescenceThicknessMap;
#endif`,Bf=`#ifdef OPAQUE
diffuseColor.a = 1.0;
#endif
#ifdef USE_TRANSMISSION
diffuseColor.a *= material.transmissionAlpha;
#endif
gl_FragColor = vec4( outgoingLight, diffuseColor.a );`,kf=`vec3 packNormalToRGB( const in vec3 normal ) {
	return normalize( normal ) * 0.5 + 0.5;
}
vec3 unpackRGBToNormal( const in vec3 rgb ) {
	return 2.0 * rgb.xyz - 1.0;
}
const float PackUpscale = 256. / 255.;const float UnpackDownscale = 255. / 256.;const float ShiftRight8 = 1. / 256.;
const float Inv255 = 1. / 255.;
const vec4 PackFactors = vec4( 1.0, 256.0, 256.0 * 256.0, 256.0 * 256.0 * 256.0 );
const vec2 UnpackFactors2 = vec2( UnpackDownscale, 1.0 / PackFactors.g );
const vec3 UnpackFactors3 = vec3( UnpackDownscale / PackFactors.rg, 1.0 / PackFactors.b );
const vec4 UnpackFactors4 = vec4( UnpackDownscale / PackFactors.rgb, 1.0 / PackFactors.a );
vec4 packDepthToRGBA( const in float v ) {
	if( v <= 0.0 )
		return vec4( 0., 0., 0., 0. );
	if( v >= 1.0 )
		return vec4( 1., 1., 1., 1. );
	float vuf;
	float af = modf( v * PackFactors.a, vuf );
	float bf = modf( vuf * ShiftRight8, vuf );
	float gf = modf( vuf * ShiftRight8, vuf );
	return vec4( vuf * Inv255, gf * PackUpscale, bf * PackUpscale, af );
}
vec3 packDepthToRGB( const in float v ) {
	if( v <= 0.0 )
		return vec3( 0., 0., 0. );
	if( v >= 1.0 )
		return vec3( 1., 1., 1. );
	float vuf;
	float bf = modf( v * PackFactors.b, vuf );
	float gf = modf( vuf * ShiftRight8, vuf );
	return vec3( vuf * Inv255, gf * PackUpscale, bf );
}
vec2 packDepthToRG( const in float v ) {
	if( v <= 0.0 )
		return vec2( 0., 0. );
	if( v >= 1.0 )
		return vec2( 1., 1. );
	float vuf;
	float gf = modf( v * 256., vuf );
	return vec2( vuf * Inv255, gf );
}
float unpackRGBAToDepth( const in vec4 v ) {
	return dot( v, UnpackFactors4 );
}
float unpackRGBToDepth( const in vec3 v ) {
	return dot( v, UnpackFactors3 );
}
float unpackRGToDepth( const in vec2 v ) {
	return v.r * UnpackFactors2.r + v.g * UnpackFactors2.g;
}
vec4 pack2HalfToRGBA( const in vec2 v ) {
	vec4 r = vec4( v.x, fract( v.x * 255.0 ), v.y, fract( v.y * 255.0 ) );
	return vec4( r.x - r.y / 255.0, r.y, r.z - r.w / 255.0, r.w );
}
vec2 unpackRGBATo2Half( const in vec4 v ) {
	return vec2( v.x + ( v.y / 255.0 ), v.z + ( v.w / 255.0 ) );
}
float viewZToOrthographicDepth( const in float viewZ, const in float near, const in float far ) {
	return ( viewZ + near ) / ( near - far );
}
float orthographicDepthToViewZ( const in float depth, const in float near, const in float far ) {
	return depth * ( near - far ) - near;
}
float viewZToPerspectiveDepth( const in float viewZ, const in float near, const in float far ) {
	return ( ( near + viewZ ) * far ) / ( ( far - near ) * viewZ );
}
float perspectiveDepthToViewZ( const in float depth, const in float near, const in float far ) {
	return ( near * far ) / ( ( far - near ) * depth - far );
}`,zf=`#ifdef PREMULTIPLIED_ALPHA
	gl_FragColor.rgb *= gl_FragColor.a;
#endif`,Hf=`vec4 mvPosition = vec4( transformed, 1.0 );
#ifdef USE_BATCHING
	mvPosition = batchingMatrix * mvPosition;
#endif
#ifdef USE_INSTANCING
	mvPosition = instanceMatrix * mvPosition;
#endif
mvPosition = modelViewMatrix * mvPosition;
gl_Position = projectionMatrix * mvPosition;`,Gf=`#ifdef DITHERING
	gl_FragColor.rgb = dithering( gl_FragColor.rgb );
#endif`,Vf=`#ifdef DITHERING
	vec3 dithering( vec3 color ) {
		float grid_position = rand( gl_FragCoord.xy );
		vec3 dither_shift_RGB = vec3( 0.25 / 255.0, -0.25 / 255.0, 0.25 / 255.0 );
		dither_shift_RGB = mix( 2.0 * dither_shift_RGB, -2.0 * dither_shift_RGB, grid_position );
		return color + dither_shift_RGB;
	}
#endif`,Wf=`float roughnessFactor = roughness;
#ifdef USE_ROUGHNESSMAP
	vec4 texelRoughness = texture2D( roughnessMap, vRoughnessMapUv );
	roughnessFactor *= texelRoughness.g;
#endif`,Xf=`#ifdef USE_ROUGHNESSMAP
	uniform sampler2D roughnessMap;
#endif`,qf=`#if NUM_SPOT_LIGHT_COORDS > 0
	varying vec4 vSpotLightCoord[ NUM_SPOT_LIGHT_COORDS ];
#endif
#if NUM_SPOT_LIGHT_MAPS > 0
	uniform sampler2D spotLightMap[ NUM_SPOT_LIGHT_MAPS ];
#endif
#ifdef USE_SHADOWMAP
	#if NUM_DIR_LIGHT_SHADOWS > 0
		uniform sampler2D directionalShadowMap[ NUM_DIR_LIGHT_SHADOWS ];
		varying vec4 vDirectionalShadowCoord[ NUM_DIR_LIGHT_SHADOWS ];
		struct DirectionalLightShadow {
			float shadowIntensity;
			float shadowBias;
			float shadowNormalBias;
			float shadowRadius;
			vec2 shadowMapSize;
		};
		uniform DirectionalLightShadow directionalLightShadows[ NUM_DIR_LIGHT_SHADOWS ];
	#endif
	#if NUM_SPOT_LIGHT_SHADOWS > 0
		uniform sampler2D spotShadowMap[ NUM_SPOT_LIGHT_SHADOWS ];
		struct SpotLightShadow {
			float shadowIntensity;
			float shadowBias;
			float shadowNormalBias;
			float shadowRadius;
			vec2 shadowMapSize;
		};
		uniform SpotLightShadow spotLightShadows[ NUM_SPOT_LIGHT_SHADOWS ];
	#endif
	#if NUM_POINT_LIGHT_SHADOWS > 0
		uniform sampler2D pointShadowMap[ NUM_POINT_LIGHT_SHADOWS ];
		varying vec4 vPointShadowCoord[ NUM_POINT_LIGHT_SHADOWS ];
		struct PointLightShadow {
			float shadowIntensity;
			float shadowBias;
			float shadowNormalBias;
			float shadowRadius;
			vec2 shadowMapSize;
			float shadowCameraNear;
			float shadowCameraFar;
		};
		uniform PointLightShadow pointLightShadows[ NUM_POINT_LIGHT_SHADOWS ];
	#endif
	float texture2DCompare( sampler2D depths, vec2 uv, float compare ) {
		return step( compare, unpackRGBAToDepth( texture2D( depths, uv ) ) );
	}
	vec2 texture2DDistribution( sampler2D shadow, vec2 uv ) {
		return unpackRGBATo2Half( texture2D( shadow, uv ) );
	}
	float VSMShadow (sampler2D shadow, vec2 uv, float compare ){
		float occlusion = 1.0;
		vec2 distribution = texture2DDistribution( shadow, uv );
		float hard_shadow = step( compare , distribution.x );
		if (hard_shadow != 1.0 ) {
			float distance = compare - distribution.x ;
			float variance = max( 0.00000, distribution.y * distribution.y );
			float softness_probability = variance / (variance + distance * distance );			softness_probability = clamp( ( softness_probability - 0.3 ) / ( 0.95 - 0.3 ), 0.0, 1.0 );			occlusion = clamp( max( hard_shadow, softness_probability ), 0.0, 1.0 );
		}
		return occlusion;
	}
	float getShadow( sampler2D shadowMap, vec2 shadowMapSize, float shadowIntensity, float shadowBias, float shadowRadius, vec4 shadowCoord ) {
		float shadow = 1.0;
		shadowCoord.xyz /= shadowCoord.w;
		shadowCoord.z += shadowBias;
		bool inFrustum = shadowCoord.x >= 0.0 && shadowCoord.x <= 1.0 && shadowCoord.y >= 0.0 && shadowCoord.y <= 1.0;
		bool frustumTest = inFrustum && shadowCoord.z <= 1.0;
		if ( frustumTest ) {
		#if defined( SHADOWMAP_TYPE_PCF )
			vec2 texelSize = vec2( 1.0 ) / shadowMapSize;
			float dx0 = - texelSize.x * shadowRadius;
			float dy0 = - texelSize.y * shadowRadius;
			float dx1 = + texelSize.x * shadowRadius;
			float dy1 = + texelSize.y * shadowRadius;
			float dx2 = dx0 / 2.0;
			float dy2 = dy0 / 2.0;
			float dx3 = dx1 / 2.0;
			float dy3 = dy1 / 2.0;
			shadow = (
				texture2DCompare( shadowMap, shadowCoord.xy + vec2( dx0, dy0 ), shadowCoord.z ) +
				texture2DCompare( shadowMap, shadowCoord.xy + vec2( 0.0, dy0 ), shadowCoord.z ) +
				texture2DCompare( shadowMap, shadowCoord.xy + vec2( dx1, dy0 ), shadowCoord.z ) +
				texture2DCompare( shadowMap, shadowCoord.xy + vec2( dx2, dy2 ), shadowCoord.z ) +
				texture2DCompare( shadowMap, shadowCoord.xy + vec2( 0.0, dy2 ), shadowCoord.z ) +
				texture2DCompare( shadowMap, shadowCoord.xy + vec2( dx3, dy2 ), shadowCoord.z ) +
				texture2DCompare( shadowMap, shadowCoord.xy + vec2( dx0, 0.0 ), shadowCoord.z ) +
				texture2DCompare( shadowMap, shadowCoord.xy + vec2( dx2, 0.0 ), shadowCoord.z ) +
				texture2DCompare( shadowMap, shadowCoord.xy, shadowCoord.z ) +
				texture2DCompare( shadowMap, shadowCoord.xy + vec2( dx3, 0.0 ), shadowCoord.z ) +
				texture2DCompare( shadowMap, shadowCoord.xy + vec2( dx1, 0.0 ), shadowCoord.z ) +
				texture2DCompare( shadowMap, shadowCoord.xy + vec2( dx2, dy3 ), shadowCoord.z ) +
				texture2DCompare( shadowMap, shadowCoord.xy + vec2( 0.0, dy3 ), shadowCoord.z ) +
				texture2DCompare( shadowMap, shadowCoord.xy + vec2( dx3, dy3 ), shadowCoord.z ) +
				texture2DCompare( shadowMap, shadowCoord.xy + vec2( dx0, dy1 ), shadowCoord.z ) +
				texture2DCompare( shadowMap, shadowCoord.xy + vec2( 0.0, dy1 ), shadowCoord.z ) +
				texture2DCompare( shadowMap, shadowCoord.xy + vec2( dx1, dy1 ), shadowCoord.z )
			) * ( 1.0 / 17.0 );
		#elif defined( SHADOWMAP_TYPE_PCF_SOFT )
			vec2 texelSize = vec2( 1.0 ) / shadowMapSize;
			float dx = texelSize.x;
			float dy = texelSize.y;
			vec2 uv = shadowCoord.xy;
			vec2 f = fract( uv * shadowMapSize + 0.5 );
			uv -= f * texelSize;
			shadow = (
				texture2DCompare( shadowMap, uv, shadowCoord.z ) +
				texture2DCompare( shadowMap, uv + vec2( dx, 0.0 ), shadowCoord.z ) +
				texture2DCompare( shadowMap, uv + vec2( 0.0, dy ), shadowCoord.z ) +
				texture2DCompare( shadowMap, uv + texelSize, shadowCoord.z ) +
				mix( texture2DCompare( shadowMap, uv + vec2( -dx, 0.0 ), shadowCoord.z ),
					 texture2DCompare( shadowMap, uv + vec2( 2.0 * dx, 0.0 ), shadowCoord.z ),
					 f.x ) +
				mix( texture2DCompare( shadowMap, uv + vec2( -dx, dy ), shadowCoord.z ),
					 texture2DCompare( shadowMap, uv + vec2( 2.0 * dx, dy ), shadowCoord.z ),
					 f.x ) +
				mix( texture2DCompare( shadowMap, uv + vec2( 0.0, -dy ), shadowCoord.z ),
					 texture2DCompare( shadowMap, uv + vec2( 0.0, 2.0 * dy ), shadowCoord.z ),
					 f.y ) +
				mix( texture2DCompare( shadowMap, uv + vec2( dx, -dy ), shadowCoord.z ),
					 texture2DCompare( shadowMap, uv + vec2( dx, 2.0 * dy ), shadowCoord.z ),
					 f.y ) +
				mix( mix( texture2DCompare( shadowMap, uv + vec2( -dx, -dy ), shadowCoord.z ),
						  texture2DCompare( shadowMap, uv + vec2( 2.0 * dx, -dy ), shadowCoord.z ),
						  f.x ),
					 mix( texture2DCompare( shadowMap, uv + vec2( -dx, 2.0 * dy ), shadowCoord.z ),
						  texture2DCompare( shadowMap, uv + vec2( 2.0 * dx, 2.0 * dy ), shadowCoord.z ),
						  f.x ),
					 f.y )
			) * ( 1.0 / 9.0 );
		#elif defined( SHADOWMAP_TYPE_VSM )
			shadow = VSMShadow( shadowMap, shadowCoord.xy, shadowCoord.z );
		#else
			shadow = texture2DCompare( shadowMap, shadowCoord.xy, shadowCoord.z );
		#endif
		}
		return mix( 1.0, shadow, shadowIntensity );
	}
	vec2 cubeToUV( vec3 v, float texelSizeY ) {
		vec3 absV = abs( v );
		float scaleToCube = 1.0 / max( absV.x, max( absV.y, absV.z ) );
		absV *= scaleToCube;
		v *= scaleToCube * ( 1.0 - 2.0 * texelSizeY );
		vec2 planar = v.xy;
		float almostATexel = 1.5 * texelSizeY;
		float almostOne = 1.0 - almostATexel;
		if ( absV.z >= almostOne ) {
			if ( v.z > 0.0 )
				planar.x = 4.0 - v.x;
		} else if ( absV.x >= almostOne ) {
			float signX = sign( v.x );
			planar.x = v.z * signX + 2.0 * signX;
		} else if ( absV.y >= almostOne ) {
			float signY = sign( v.y );
			planar.x = v.x + 2.0 * signY + 2.0;
			planar.y = v.z * signY - 2.0;
		}
		return vec2( 0.125, 0.25 ) * planar + vec2( 0.375, 0.75 );
	}
	float getPointShadow( sampler2D shadowMap, vec2 shadowMapSize, float shadowIntensity, float shadowBias, float shadowRadius, vec4 shadowCoord, float shadowCameraNear, float shadowCameraFar ) {
		float shadow = 1.0;
		vec3 lightToPosition = shadowCoord.xyz;
		
		float lightToPositionLength = length( lightToPosition );
		if ( lightToPositionLength - shadowCameraFar <= 0.0 && lightToPositionLength - shadowCameraNear >= 0.0 ) {
			float dp = ( lightToPositionLength - shadowCameraNear ) / ( shadowCameraFar - shadowCameraNear );			dp += shadowBias;
			vec3 bd3D = normalize( lightToPosition );
			vec2 texelSize = vec2( 1.0 ) / ( shadowMapSize * vec2( 4.0, 2.0 ) );
			#if defined( SHADOWMAP_TYPE_PCF ) || defined( SHADOWMAP_TYPE_PCF_SOFT ) || defined( SHADOWMAP_TYPE_VSM )
				vec2 offset = vec2( - 1, 1 ) * shadowRadius * texelSize.y;
				shadow = (
					texture2DCompare( shadowMap, cubeToUV( bd3D + offset.xyy, texelSize.y ), dp ) +
					texture2DCompare( shadowMap, cubeToUV( bd3D + offset.yyy, texelSize.y ), dp ) +
					texture2DCompare( shadowMap, cubeToUV( bd3D + offset.xyx, texelSize.y ), dp ) +
					texture2DCompare( shadowMap, cubeToUV( bd3D + offset.yyx, texelSize.y ), dp ) +
					texture2DCompare( shadowMap, cubeToUV( bd3D, texelSize.y ), dp ) +
					texture2DCompare( shadowMap, cubeToUV( bd3D + offset.xxy, texelSize.y ), dp ) +
					texture2DCompare( shadowMap, cubeToUV( bd3D + offset.yxy, texelSize.y ), dp ) +
					texture2DCompare( shadowMap, cubeToUV( bd3D + offset.xxx, texelSize.y ), dp ) +
					texture2DCompare( shadowMap, cubeToUV( bd3D + offset.yxx, texelSize.y ), dp )
				) * ( 1.0 / 9.0 );
			#else
				shadow = texture2DCompare( shadowMap, cubeToUV( bd3D, texelSize.y ), dp );
			#endif
		}
		return mix( 1.0, shadow, shadowIntensity );
	}
#endif`,Yf=`#if NUM_SPOT_LIGHT_COORDS > 0
	uniform mat4 spotLightMatrix[ NUM_SPOT_LIGHT_COORDS ];
	varying vec4 vSpotLightCoord[ NUM_SPOT_LIGHT_COORDS ];
#endif
#ifdef USE_SHADOWMAP
	#if NUM_DIR_LIGHT_SHADOWS > 0
		uniform mat4 directionalShadowMatrix[ NUM_DIR_LIGHT_SHADOWS ];
		varying vec4 vDirectionalShadowCoord[ NUM_DIR_LIGHT_SHADOWS ];
		struct DirectionalLightShadow {
			float shadowIntensity;
			float shadowBias;
			float shadowNormalBias;
			float shadowRadius;
			vec2 shadowMapSize;
		};
		uniform DirectionalLightShadow directionalLightShadows[ NUM_DIR_LIGHT_SHADOWS ];
	#endif
	#if NUM_SPOT_LIGHT_SHADOWS > 0
		struct SpotLightShadow {
			float shadowIntensity;
			float shadowBias;
			float shadowNormalBias;
			float shadowRadius;
			vec2 shadowMapSize;
		};
		uniform SpotLightShadow spotLightShadows[ NUM_SPOT_LIGHT_SHADOWS ];
	#endif
	#if NUM_POINT_LIGHT_SHADOWS > 0
		uniform mat4 pointShadowMatrix[ NUM_POINT_LIGHT_SHADOWS ];
		varying vec4 vPointShadowCoord[ NUM_POINT_LIGHT_SHADOWS ];
		struct PointLightShadow {
			float shadowIntensity;
			float shadowBias;
			float shadowNormalBias;
			float shadowRadius;
			vec2 shadowMapSize;
			float shadowCameraNear;
			float shadowCameraFar;
		};
		uniform PointLightShadow pointLightShadows[ NUM_POINT_LIGHT_SHADOWS ];
	#endif
#endif`,Kf=`#if ( defined( USE_SHADOWMAP ) && ( NUM_DIR_LIGHT_SHADOWS > 0 || NUM_POINT_LIGHT_SHADOWS > 0 ) ) || ( NUM_SPOT_LIGHT_COORDS > 0 )
	vec3 shadowWorldNormal = inverseTransformDirection( transformedNormal, viewMatrix );
	vec4 shadowWorldPosition;
#endif
#if defined( USE_SHADOWMAP )
	#if NUM_DIR_LIGHT_SHADOWS > 0
		#pragma unroll_loop_start
		for ( int i = 0; i < NUM_DIR_LIGHT_SHADOWS; i ++ ) {
			shadowWorldPosition = worldPosition + vec4( shadowWorldNormal * directionalLightShadows[ i ].shadowNormalBias, 0 );
			vDirectionalShadowCoord[ i ] = directionalShadowMatrix[ i ] * shadowWorldPosition;
		}
		#pragma unroll_loop_end
	#endif
	#if NUM_POINT_LIGHT_SHADOWS > 0
		#pragma unroll_loop_start
		for ( int i = 0; i < NUM_POINT_LIGHT_SHADOWS; i ++ ) {
			shadowWorldPosition = worldPosition + vec4( shadowWorldNormal * pointLightShadows[ i ].shadowNormalBias, 0 );
			vPointShadowCoord[ i ] = pointShadowMatrix[ i ] * shadowWorldPosition;
		}
		#pragma unroll_loop_end
	#endif
#endif
#if NUM_SPOT_LIGHT_COORDS > 0
	#pragma unroll_loop_start
	for ( int i = 0; i < NUM_SPOT_LIGHT_COORDS; i ++ ) {
		shadowWorldPosition = worldPosition;
		#if ( defined( USE_SHADOWMAP ) && UNROLLED_LOOP_INDEX < NUM_SPOT_LIGHT_SHADOWS )
			shadowWorldPosition.xyz += shadowWorldNormal * spotLightShadows[ i ].shadowNormalBias;
		#endif
		vSpotLightCoord[ i ] = spotLightMatrix[ i ] * shadowWorldPosition;
	}
	#pragma unroll_loop_end
#endif`,$f=`float getShadowMask() {
	float shadow = 1.0;
	#ifdef USE_SHADOWMAP
	#if NUM_DIR_LIGHT_SHADOWS > 0
	DirectionalLightShadow directionalLight;
	#pragma unroll_loop_start
	for ( int i = 0; i < NUM_DIR_LIGHT_SHADOWS; i ++ ) {
		directionalLight = directionalLightShadows[ i ];
		shadow *= receiveShadow ? getShadow( directionalShadowMap[ i ], directionalLight.shadowMapSize, directionalLight.shadowIntensity, directionalLight.shadowBias, directionalLight.shadowRadius, vDirectionalShadowCoord[ i ] ) : 1.0;
	}
	#pragma unroll_loop_end
	#endif
	#if NUM_SPOT_LIGHT_SHADOWS > 0
	SpotLightShadow spotLight;
	#pragma unroll_loop_start
	for ( int i = 0; i < NUM_SPOT_LIGHT_SHADOWS; i ++ ) {
		spotLight = spotLightShadows[ i ];
		shadow *= receiveShadow ? getShadow( spotShadowMap[ i ], spotLight.shadowMapSize, spotLight.shadowIntensity, spotLight.shadowBias, spotLight.shadowRadius, vSpotLightCoord[ i ] ) : 1.0;
	}
	#pragma unroll_loop_end
	#endif
	#if NUM_POINT_LIGHT_SHADOWS > 0
	PointLightShadow pointLight;
	#pragma unroll_loop_start
	for ( int i = 0; i < NUM_POINT_LIGHT_SHADOWS; i ++ ) {
		pointLight = pointLightShadows[ i ];
		shadow *= receiveShadow ? getPointShadow( pointShadowMap[ i ], pointLight.shadowMapSize, pointLight.shadowIntensity, pointLight.shadowBias, pointLight.shadowRadius, vPointShadowCoord[ i ], pointLight.shadowCameraNear, pointLight.shadowCameraFar ) : 1.0;
	}
	#pragma unroll_loop_end
	#endif
	#endif
	return shadow;
}`,jf=`#ifdef USE_SKINNING
	mat4 boneMatX = getBoneMatrix( skinIndex.x );
	mat4 boneMatY = getBoneMatrix( skinIndex.y );
	mat4 boneMatZ = getBoneMatrix( skinIndex.z );
	mat4 boneMatW = getBoneMatrix( skinIndex.w );
#endif`,Zf=`#ifdef USE_SKINNING
	uniform mat4 bindMatrix;
	uniform mat4 bindMatrixInverse;
	uniform highp sampler2D boneTexture;
	mat4 getBoneMatrix( const in float i ) {
		int size = textureSize( boneTexture, 0 ).x;
		int j = int( i ) * 4;
		int x = j % size;
		int y = j / size;
		vec4 v1 = texelFetch( boneTexture, ivec2( x, y ), 0 );
		vec4 v2 = texelFetch( boneTexture, ivec2( x + 1, y ), 0 );
		vec4 v3 = texelFetch( boneTexture, ivec2( x + 2, y ), 0 );
		vec4 v4 = texelFetch( boneTexture, ivec2( x + 3, y ), 0 );
		return mat4( v1, v2, v3, v4 );
	}
#endif`,Jf=`#ifdef USE_SKINNING
	vec4 skinVertex = bindMatrix * vec4( transformed, 1.0 );
	vec4 skinned = vec4( 0.0 );
	skinned += boneMatX * skinVertex * skinWeight.x;
	skinned += boneMatY * skinVertex * skinWeight.y;
	skinned += boneMatZ * skinVertex * skinWeight.z;
	skinned += boneMatW * skinVertex * skinWeight.w;
	transformed = ( bindMatrixInverse * skinned ).xyz;
#endif`,Qf=`#ifdef USE_SKINNING
	mat4 skinMatrix = mat4( 0.0 );
	skinMatrix += skinWeight.x * boneMatX;
	skinMatrix += skinWeight.y * boneMatY;
	skinMatrix += skinWeight.z * boneMatZ;
	skinMatrix += skinWeight.w * boneMatW;
	skinMatrix = bindMatrixInverse * skinMatrix * bindMatrix;
	objectNormal = vec4( skinMatrix * vec4( objectNormal, 0.0 ) ).xyz;
	#ifdef USE_TANGENT
		objectTangent = vec4( skinMatrix * vec4( objectTangent, 0.0 ) ).xyz;
	#endif
#endif`,ed=`float specularStrength;
#ifdef USE_SPECULARMAP
	vec4 texelSpecular = texture2D( specularMap, vSpecularMapUv );
	specularStrength = texelSpecular.r;
#else
	specularStrength = 1.0;
#endif`,td=`#ifdef USE_SPECULARMAP
	uniform sampler2D specularMap;
#endif`,nd=`#if defined( TONE_MAPPING )
	gl_FragColor.rgb = toneMapping( gl_FragColor.rgb );
#endif`,id=`#ifndef saturate
#define saturate( a ) clamp( a, 0.0, 1.0 )
#endif
uniform float toneMappingExposure;
vec3 LinearToneMapping( vec3 color ) {
	return saturate( toneMappingExposure * color );
}
vec3 ReinhardToneMapping( vec3 color ) {
	color *= toneMappingExposure;
	return saturate( color / ( vec3( 1.0 ) + color ) );
}
vec3 CineonToneMapping( vec3 color ) {
	color *= toneMappingExposure;
	color = max( vec3( 0.0 ), color - 0.004 );
	return pow( ( color * ( 6.2 * color + 0.5 ) ) / ( color * ( 6.2 * color + 1.7 ) + 0.06 ), vec3( 2.2 ) );
}
vec3 RRTAndODTFit( vec3 v ) {
	vec3 a = v * ( v + 0.0245786 ) - 0.000090537;
	vec3 b = v * ( 0.983729 * v + 0.4329510 ) + 0.238081;
	return a / b;
}
vec3 ACESFilmicToneMapping( vec3 color ) {
	const mat3 ACESInputMat = mat3(
		vec3( 0.59719, 0.07600, 0.02840 ),		vec3( 0.35458, 0.90834, 0.13383 ),
		vec3( 0.04823, 0.01566, 0.83777 )
	);
	const mat3 ACESOutputMat = mat3(
		vec3(  1.60475, -0.10208, -0.00327 ),		vec3( -0.53108,  1.10813, -0.07276 ),
		vec3( -0.07367, -0.00605,  1.07602 )
	);
	color *= toneMappingExposure / 0.6;
	color = ACESInputMat * color;
	color = RRTAndODTFit( color );
	color = ACESOutputMat * color;
	return saturate( color );
}
const mat3 LINEAR_REC2020_TO_LINEAR_SRGB = mat3(
	vec3( 1.6605, - 0.1246, - 0.0182 ),
	vec3( - 0.5876, 1.1329, - 0.1006 ),
	vec3( - 0.0728, - 0.0083, 1.1187 )
);
const mat3 LINEAR_SRGB_TO_LINEAR_REC2020 = mat3(
	vec3( 0.6274, 0.0691, 0.0164 ),
	vec3( 0.3293, 0.9195, 0.0880 ),
	vec3( 0.0433, 0.0113, 0.8956 )
);
vec3 agxDefaultContrastApprox( vec3 x ) {
	vec3 x2 = x * x;
	vec3 x4 = x2 * x2;
	return + 15.5 * x4 * x2
		- 40.14 * x4 * x
		+ 31.96 * x4
		- 6.868 * x2 * x
		+ 0.4298 * x2
		+ 0.1191 * x
		- 0.00232;
}
vec3 AgXToneMapping( vec3 color ) {
	const mat3 AgXInsetMatrix = mat3(
		vec3( 0.856627153315983, 0.137318972929847, 0.11189821299995 ),
		vec3( 0.0951212405381588, 0.761241990602591, 0.0767994186031903 ),
		vec3( 0.0482516061458583, 0.101439036467562, 0.811302368396859 )
	);
	const mat3 AgXOutsetMatrix = mat3(
		vec3( 1.1271005818144368, - 0.1413297634984383, - 0.14132976349843826 ),
		vec3( - 0.11060664309660323, 1.157823702216272, - 0.11060664309660294 ),
		vec3( - 0.016493938717834573, - 0.016493938717834257, 1.2519364065950405 )
	);
	const float AgxMinEv = - 12.47393;	const float AgxMaxEv = 4.026069;
	color *= toneMappingExposure;
	color = LINEAR_SRGB_TO_LINEAR_REC2020 * color;
	color = AgXInsetMatrix * color;
	color = max( color, 1e-10 );	color = log2( color );
	color = ( color - AgxMinEv ) / ( AgxMaxEv - AgxMinEv );
	color = clamp( color, 0.0, 1.0 );
	color = agxDefaultContrastApprox( color );
	color = AgXOutsetMatrix * color;
	color = pow( max( vec3( 0.0 ), color ), vec3( 2.2 ) );
	color = LINEAR_REC2020_TO_LINEAR_SRGB * color;
	color = clamp( color, 0.0, 1.0 );
	return color;
}
vec3 NeutralToneMapping( vec3 color ) {
	const float StartCompression = 0.8 - 0.04;
	const float Desaturation = 0.15;
	color *= toneMappingExposure;
	float x = min( color.r, min( color.g, color.b ) );
	float offset = x < 0.08 ? x - 6.25 * x * x : 0.04;
	color -= offset;
	float peak = max( color.r, max( color.g, color.b ) );
	if ( peak < StartCompression ) return color;
	float d = 1. - StartCompression;
	float newPeak = 1. - d * d / ( peak + d - StartCompression );
	color *= newPeak / peak;
	float g = 1. - 1. / ( Desaturation * ( peak - newPeak ) + 1. );
	return mix( color, vec3( newPeak ), g );
}
vec3 CustomToneMapping( vec3 color ) { return color; }`,rd=`#ifdef USE_TRANSMISSION
	material.transmission = transmission;
	material.transmissionAlpha = 1.0;
	material.thickness = thickness;
	material.attenuationDistance = attenuationDistance;
	material.attenuationColor = attenuationColor;
	#ifdef USE_TRANSMISSIONMAP
		material.transmission *= texture2D( transmissionMap, vTransmissionMapUv ).r;
	#endif
	#ifdef USE_THICKNESSMAP
		material.thickness *= texture2D( thicknessMap, vThicknessMapUv ).g;
	#endif
	vec3 pos = vWorldPosition;
	vec3 v = normalize( cameraPosition - pos );
	vec3 n = inverseTransformDirection( normal, viewMatrix );
	vec4 transmitted = getIBLVolumeRefraction(
		n, v, material.roughness, material.diffuseColor, material.specularColor, material.specularF90,
		pos, modelMatrix, viewMatrix, projectionMatrix, material.dispersion, material.ior, material.thickness,
		material.attenuationColor, material.attenuationDistance );
	material.transmissionAlpha = mix( material.transmissionAlpha, transmitted.a, material.transmission );
	totalDiffuse = mix( totalDiffuse, transmitted.rgb, material.transmission );
#endif`,sd=`#ifdef USE_TRANSMISSION
	uniform float transmission;
	uniform float thickness;
	uniform float attenuationDistance;
	uniform vec3 attenuationColor;
	#ifdef USE_TRANSMISSIONMAP
		uniform sampler2D transmissionMap;
	#endif
	#ifdef USE_THICKNESSMAP
		uniform sampler2D thicknessMap;
	#endif
	uniform vec2 transmissionSamplerSize;
	uniform sampler2D transmissionSamplerMap;
	uniform mat4 modelMatrix;
	uniform mat4 projectionMatrix;
	varying vec3 vWorldPosition;
	float w0( float a ) {
		return ( 1.0 / 6.0 ) * ( a * ( a * ( - a + 3.0 ) - 3.0 ) + 1.0 );
	}
	float w1( float a ) {
		return ( 1.0 / 6.0 ) * ( a *  a * ( 3.0 * a - 6.0 ) + 4.0 );
	}
	float w2( float a ){
		return ( 1.0 / 6.0 ) * ( a * ( a * ( - 3.0 * a + 3.0 ) + 3.0 ) + 1.0 );
	}
	float w3( float a ) {
		return ( 1.0 / 6.0 ) * ( a * a * a );
	}
	float g0( float a ) {
		return w0( a ) + w1( a );
	}
	float g1( float a ) {
		return w2( a ) + w3( a );
	}
	float h0( float a ) {
		return - 1.0 + w1( a ) / ( w0( a ) + w1( a ) );
	}
	float h1( float a ) {
		return 1.0 + w3( a ) / ( w2( a ) + w3( a ) );
	}
	vec4 bicubic( sampler2D tex, vec2 uv, vec4 texelSize, float lod ) {
		uv = uv * texelSize.zw + 0.5;
		vec2 iuv = floor( uv );
		vec2 fuv = fract( uv );
		float g0x = g0( fuv.x );
		float g1x = g1( fuv.x );
		float h0x = h0( fuv.x );
		float h1x = h1( fuv.x );
		float h0y = h0( fuv.y );
		float h1y = h1( fuv.y );
		vec2 p0 = ( vec2( iuv.x + h0x, iuv.y + h0y ) - 0.5 ) * texelSize.xy;
		vec2 p1 = ( vec2( iuv.x + h1x, iuv.y + h0y ) - 0.5 ) * texelSize.xy;
		vec2 p2 = ( vec2( iuv.x + h0x, iuv.y + h1y ) - 0.5 ) * texelSize.xy;
		vec2 p3 = ( vec2( iuv.x + h1x, iuv.y + h1y ) - 0.5 ) * texelSize.xy;
		return g0( fuv.y ) * ( g0x * textureLod( tex, p0, lod ) + g1x * textureLod( tex, p1, lod ) ) +
			g1( fuv.y ) * ( g0x * textureLod( tex, p2, lod ) + g1x * textureLod( tex, p3, lod ) );
	}
	vec4 textureBicubic( sampler2D sampler, vec2 uv, float lod ) {
		vec2 fLodSize = vec2( textureSize( sampler, int( lod ) ) );
		vec2 cLodSize = vec2( textureSize( sampler, int( lod + 1.0 ) ) );
		vec2 fLodSizeInv = 1.0 / fLodSize;
		vec2 cLodSizeInv = 1.0 / cLodSize;
		vec4 fSample = bicubic( sampler, uv, vec4( fLodSizeInv, fLodSize ), floor( lod ) );
		vec4 cSample = bicubic( sampler, uv, vec4( cLodSizeInv, cLodSize ), ceil( lod ) );
		return mix( fSample, cSample, fract( lod ) );
	}
	vec3 getVolumeTransmissionRay( const in vec3 n, const in vec3 v, const in float thickness, const in float ior, const in mat4 modelMatrix ) {
		vec3 refractionVector = refract( - v, normalize( n ), 1.0 / ior );
		vec3 modelScale;
		modelScale.x = length( vec3( modelMatrix[ 0 ].xyz ) );
		modelScale.y = length( vec3( modelMatrix[ 1 ].xyz ) );
		modelScale.z = length( vec3( modelMatrix[ 2 ].xyz ) );
		return normalize( refractionVector ) * thickness * modelScale;
	}
	float applyIorToRoughness( const in float roughness, const in float ior ) {
		return roughness * clamp( ior * 2.0 - 2.0, 0.0, 1.0 );
	}
	vec4 getTransmissionSample( const in vec2 fragCoord, const in float roughness, const in float ior ) {
		float lod = log2( transmissionSamplerSize.x ) * applyIorToRoughness( roughness, ior );
		return textureBicubic( transmissionSamplerMap, fragCoord.xy, lod );
	}
	vec3 volumeAttenuation( const in float transmissionDistance, const in vec3 attenuationColor, const in float attenuationDistance ) {
		if ( isinf( attenuationDistance ) ) {
			return vec3( 1.0 );
		} else {
			vec3 attenuationCoefficient = -log( attenuationColor ) / attenuationDistance;
			vec3 transmittance = exp( - attenuationCoefficient * transmissionDistance );			return transmittance;
		}
	}
	vec4 getIBLVolumeRefraction( const in vec3 n, const in vec3 v, const in float roughness, const in vec3 diffuseColor,
		const in vec3 specularColor, const in float specularF90, const in vec3 position, const in mat4 modelMatrix,
		const in mat4 viewMatrix, const in mat4 projMatrix, const in float dispersion, const in float ior, const in float thickness,
		const in vec3 attenuationColor, const in float attenuationDistance ) {
		vec4 transmittedLight;
		vec3 transmittance;
		#ifdef USE_DISPERSION
			float halfSpread = ( ior - 1.0 ) * 0.025 * dispersion;
			vec3 iors = vec3( ior - halfSpread, ior, ior + halfSpread );
			for ( int i = 0; i < 3; i ++ ) {
				vec3 transmissionRay = getVolumeTransmissionRay( n, v, thickness, iors[ i ], modelMatrix );
				vec3 refractedRayExit = position + transmissionRay;
				vec4 ndcPos = projMatrix * viewMatrix * vec4( refractedRayExit, 1.0 );
				vec2 refractionCoords = ndcPos.xy / ndcPos.w;
				refractionCoords += 1.0;
				refractionCoords /= 2.0;
				vec4 transmissionSample = getTransmissionSample( refractionCoords, roughness, iors[ i ] );
				transmittedLight[ i ] = transmissionSample[ i ];
				transmittedLight.a += transmissionSample.a;
				transmittance[ i ] = diffuseColor[ i ] * volumeAttenuation( length( transmissionRay ), attenuationColor, attenuationDistance )[ i ];
			}
			transmittedLight.a /= 3.0;
		#else
			vec3 transmissionRay = getVolumeTransmissionRay( n, v, thickness, ior, modelMatrix );
			vec3 refractedRayExit = position + transmissionRay;
			vec4 ndcPos = projMatrix * viewMatrix * vec4( refractedRayExit, 1.0 );
			vec2 refractionCoords = ndcPos.xy / ndcPos.w;
			refractionCoords += 1.0;
			refractionCoords /= 2.0;
			transmittedLight = getTransmissionSample( refractionCoords, roughness, ior );
			transmittance = diffuseColor * volumeAttenuation( length( transmissionRay ), attenuationColor, attenuationDistance );
		#endif
		vec3 attenuatedColor = transmittance * transmittedLight.rgb;
		vec3 F = EnvironmentBRDF( n, v, specularColor, specularF90, roughness );
		float transmittanceFactor = ( transmittance.r + transmittance.g + transmittance.b ) / 3.0;
		return vec4( ( 1.0 - F ) * attenuatedColor, 1.0 - ( 1.0 - transmittedLight.a ) * transmittanceFactor );
	}
#endif`,od=`#if defined( USE_UV ) || defined( USE_ANISOTROPY )
	varying vec2 vUv;
#endif
#ifdef USE_MAP
	varying vec2 vMapUv;
#endif
#ifdef USE_ALPHAMAP
	varying vec2 vAlphaMapUv;
#endif
#ifdef USE_LIGHTMAP
	varying vec2 vLightMapUv;
#endif
#ifdef USE_AOMAP
	varying vec2 vAoMapUv;
#endif
#ifdef USE_BUMPMAP
	varying vec2 vBumpMapUv;
#endif
#ifdef USE_NORMALMAP
	varying vec2 vNormalMapUv;
#endif
#ifdef USE_EMISSIVEMAP
	varying vec2 vEmissiveMapUv;
#endif
#ifdef USE_METALNESSMAP
	varying vec2 vMetalnessMapUv;
#endif
#ifdef USE_ROUGHNESSMAP
	varying vec2 vRoughnessMapUv;
#endif
#ifdef USE_ANISOTROPYMAP
	varying vec2 vAnisotropyMapUv;
#endif
#ifdef USE_CLEARCOATMAP
	varying vec2 vClearcoatMapUv;
#endif
#ifdef USE_CLEARCOAT_NORMALMAP
	varying vec2 vClearcoatNormalMapUv;
#endif
#ifdef USE_CLEARCOAT_ROUGHNESSMAP
	varying vec2 vClearcoatRoughnessMapUv;
#endif
#ifdef USE_IRIDESCENCEMAP
	varying vec2 vIridescenceMapUv;
#endif
#ifdef USE_IRIDESCENCE_THICKNESSMAP
	varying vec2 vIridescenceThicknessMapUv;
#endif
#ifdef USE_SHEEN_COLORMAP
	varying vec2 vSheenColorMapUv;
#endif
#ifdef USE_SHEEN_ROUGHNESSMAP
	varying vec2 vSheenRoughnessMapUv;
#endif
#ifdef USE_SPECULARMAP
	varying vec2 vSpecularMapUv;
#endif
#ifdef USE_SPECULAR_COLORMAP
	varying vec2 vSpecularColorMapUv;
#endif
#ifdef USE_SPECULAR_INTENSITYMAP
	varying vec2 vSpecularIntensityMapUv;
#endif
#ifdef USE_TRANSMISSIONMAP
	uniform mat3 transmissionMapTransform;
	varying vec2 vTransmissionMapUv;
#endif
#ifdef USE_THICKNESSMAP
	uniform mat3 thicknessMapTransform;
	varying vec2 vThicknessMapUv;
#endif`,ad=`#if defined( USE_UV ) || defined( USE_ANISOTROPY )
	varying vec2 vUv;
#endif
#ifdef USE_MAP
	uniform mat3 mapTransform;
	varying vec2 vMapUv;
#endif
#ifdef USE_ALPHAMAP
	uniform mat3 alphaMapTransform;
	varying vec2 vAlphaMapUv;
#endif
#ifdef USE_LIGHTMAP
	uniform mat3 lightMapTransform;
	varying vec2 vLightMapUv;
#endif
#ifdef USE_AOMAP
	uniform mat3 aoMapTransform;
	varying vec2 vAoMapUv;
#endif
#ifdef USE_BUMPMAP
	uniform mat3 bumpMapTransform;
	varying vec2 vBumpMapUv;
#endif
#ifdef USE_NORMALMAP
	uniform mat3 normalMapTransform;
	varying vec2 vNormalMapUv;
#endif
#ifdef USE_DISPLACEMENTMAP
	uniform mat3 displacementMapTransform;
	varying vec2 vDisplacementMapUv;
#endif
#ifdef USE_EMISSIVEMAP
	uniform mat3 emissiveMapTransform;
	varying vec2 vEmissiveMapUv;
#endif
#ifdef USE_METALNESSMAP
	uniform mat3 metalnessMapTransform;
	varying vec2 vMetalnessMapUv;
#endif
#ifdef USE_ROUGHNESSMAP
	uniform mat3 roughnessMapTransform;
	varying vec2 vRoughnessMapUv;
#endif
#ifdef USE_ANISOTROPYMAP
	uniform mat3 anisotropyMapTransform;
	varying vec2 vAnisotropyMapUv;
#endif
#ifdef USE_CLEARCOATMAP
	uniform mat3 clearcoatMapTransform;
	varying vec2 vClearcoatMapUv;
#endif
#ifdef USE_CLEARCOAT_NORMALMAP
	uniform mat3 clearcoatNormalMapTransform;
	varying vec2 vClearcoatNormalMapUv;
#endif
#ifdef USE_CLEARCOAT_ROUGHNESSMAP
	uniform mat3 clearcoatRoughnessMapTransform;
	varying vec2 vClearcoatRoughnessMapUv;
#endif
#ifdef USE_SHEEN_COLORMAP
	uniform mat3 sheenColorMapTransform;
	varying vec2 vSheenColorMapUv;
#endif
#ifdef USE_SHEEN_ROUGHNESSMAP
	uniform mat3 sheenRoughnessMapTransform;
	varying vec2 vSheenRoughnessMapUv;
#endif
#ifdef USE_IRIDESCENCEMAP
	uniform mat3 iridescenceMapTransform;
	varying vec2 vIridescenceMapUv;
#endif
#ifdef USE_IRIDESCENCE_THICKNESSMAP
	uniform mat3 iridescenceThicknessMapTransform;
	varying vec2 vIridescenceThicknessMapUv;
#endif
#ifdef USE_SPECULARMAP
	uniform mat3 specularMapTransform;
	varying vec2 vSpecularMapUv;
#endif
#ifdef USE_SPECULAR_COLORMAP
	uniform mat3 specularColorMapTransform;
	varying vec2 vSpecularColorMapUv;
#endif
#ifdef USE_SPECULAR_INTENSITYMAP
	uniform mat3 specularIntensityMapTransform;
	varying vec2 vSpecularIntensityMapUv;
#endif
#ifdef USE_TRANSMISSIONMAP
	uniform mat3 transmissionMapTransform;
	varying vec2 vTransmissionMapUv;
#endif
#ifdef USE_THICKNESSMAP
	uniform mat3 thicknessMapTransform;
	varying vec2 vThicknessMapUv;
#endif`,ld=`#if defined( USE_UV ) || defined( USE_ANISOTROPY )
	vUv = vec3( uv, 1 ).xy;
#endif
#ifdef USE_MAP
	vMapUv = ( mapTransform * vec3( MAP_UV, 1 ) ).xy;
#endif
#ifdef USE_ALPHAMAP
	vAlphaMapUv = ( alphaMapTransform * vec3( ALPHAMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_LIGHTMAP
	vLightMapUv = ( lightMapTransform * vec3( LIGHTMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_AOMAP
	vAoMapUv = ( aoMapTransform * vec3( AOMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_BUMPMAP
	vBumpMapUv = ( bumpMapTransform * vec3( BUMPMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_NORMALMAP
	vNormalMapUv = ( normalMapTransform * vec3( NORMALMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_DISPLACEMENTMAP
	vDisplacementMapUv = ( displacementMapTransform * vec3( DISPLACEMENTMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_EMISSIVEMAP
	vEmissiveMapUv = ( emissiveMapTransform * vec3( EMISSIVEMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_METALNESSMAP
	vMetalnessMapUv = ( metalnessMapTransform * vec3( METALNESSMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_ROUGHNESSMAP
	vRoughnessMapUv = ( roughnessMapTransform * vec3( ROUGHNESSMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_ANISOTROPYMAP
	vAnisotropyMapUv = ( anisotropyMapTransform * vec3( ANISOTROPYMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_CLEARCOATMAP
	vClearcoatMapUv = ( clearcoatMapTransform * vec3( CLEARCOATMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_CLEARCOAT_NORMALMAP
	vClearcoatNormalMapUv = ( clearcoatNormalMapTransform * vec3( CLEARCOAT_NORMALMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_CLEARCOAT_ROUGHNESSMAP
	vClearcoatRoughnessMapUv = ( clearcoatRoughnessMapTransform * vec3( CLEARCOAT_ROUGHNESSMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_IRIDESCENCEMAP
	vIridescenceMapUv = ( iridescenceMapTransform * vec3( IRIDESCENCEMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_IRIDESCENCE_THICKNESSMAP
	vIridescenceThicknessMapUv = ( iridescenceThicknessMapTransform * vec3( IRIDESCENCE_THICKNESSMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_SHEEN_COLORMAP
	vSheenColorMapUv = ( sheenColorMapTransform * vec3( SHEEN_COLORMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_SHEEN_ROUGHNESSMAP
	vSheenRoughnessMapUv = ( sheenRoughnessMapTransform * vec3( SHEEN_ROUGHNESSMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_SPECULARMAP
	vSpecularMapUv = ( specularMapTransform * vec3( SPECULARMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_SPECULAR_COLORMAP
	vSpecularColorMapUv = ( specularColorMapTransform * vec3( SPECULAR_COLORMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_SPECULAR_INTENSITYMAP
	vSpecularIntensityMapUv = ( specularIntensityMapTransform * vec3( SPECULAR_INTENSITYMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_TRANSMISSIONMAP
	vTransmissionMapUv = ( transmissionMapTransform * vec3( TRANSMISSIONMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_THICKNESSMAP
	vThicknessMapUv = ( thicknessMapTransform * vec3( THICKNESSMAP_UV, 1 ) ).xy;
#endif`,cd=`#if defined( USE_ENVMAP ) || defined( DISTANCE ) || defined ( USE_SHADOWMAP ) || defined ( USE_TRANSMISSION ) || NUM_SPOT_LIGHT_COORDS > 0
	vec4 worldPosition = vec4( transformed, 1.0 );
	#ifdef USE_BATCHING
		worldPosition = batchingMatrix * worldPosition;
	#endif
	#ifdef USE_INSTANCING
		worldPosition = instanceMatrix * worldPosition;
	#endif
	worldPosition = modelMatrix * worldPosition;
#endif`;const ud=`varying vec2 vUv;
uniform mat3 uvTransform;
void main() {
	vUv = ( uvTransform * vec3( uv, 1 ) ).xy;
	gl_Position = vec4( position.xy, 1.0, 1.0 );
}`,hd=`uniform sampler2D t2D;
uniform float backgroundIntensity;
varying vec2 vUv;
void main() {
	vec4 texColor = texture2D( t2D, vUv );
	#ifdef DECODE_VIDEO_TEXTURE
		texColor = vec4( mix( pow( texColor.rgb * 0.9478672986 + vec3( 0.0521327014 ), vec3( 2.4 ) ), texColor.rgb * 0.0773993808, vec3( lessThanEqual( texColor.rgb, vec3( 0.04045 ) ) ) ), texColor.w );
	#endif
	texColor.rgb *= backgroundIntensity;
	gl_FragColor = texColor;
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
}`,fd=`varying vec3 vWorldDirection;
#include <common>
void main() {
	vWorldDirection = transformDirection( position, modelMatrix );
	#include <begin_vertex>
	#include <project_vertex>
	gl_Position.z = gl_Position.w;
}`,dd=`#ifdef ENVMAP_TYPE_CUBE
	uniform samplerCube envMap;
#elif defined( ENVMAP_TYPE_CUBE_UV )
	uniform sampler2D envMap;
#endif
uniform float flipEnvMap;
uniform float backgroundBlurriness;
uniform float backgroundIntensity;
uniform mat3 backgroundRotation;
varying vec3 vWorldDirection;
#include <cube_uv_reflection_fragment>
void main() {
	#ifdef ENVMAP_TYPE_CUBE
		vec4 texColor = textureCube( envMap, backgroundRotation * vec3( flipEnvMap * vWorldDirection.x, vWorldDirection.yz ) );
	#elif defined( ENVMAP_TYPE_CUBE_UV )
		vec4 texColor = textureCubeUV( envMap, backgroundRotation * vWorldDirection, backgroundBlurriness );
	#else
		vec4 texColor = vec4( 0.0, 0.0, 0.0, 1.0 );
	#endif
	texColor.rgb *= backgroundIntensity;
	gl_FragColor = texColor;
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
}`,pd=`varying vec3 vWorldDirection;
#include <common>
void main() {
	vWorldDirection = transformDirection( position, modelMatrix );
	#include <begin_vertex>
	#include <project_vertex>
	gl_Position.z = gl_Position.w;
}`,md=`uniform samplerCube tCube;
uniform float tFlip;
uniform float opacity;
varying vec3 vWorldDirection;
void main() {
	vec4 texColor = textureCube( tCube, vec3( tFlip * vWorldDirection.x, vWorldDirection.yz ) );
	gl_FragColor = texColor;
	gl_FragColor.a *= opacity;
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
}`,gd=`#include <common>
#include <batching_pars_vertex>
#include <uv_pars_vertex>
#include <displacementmap_pars_vertex>
#include <morphtarget_pars_vertex>
#include <skinning_pars_vertex>
#include <logdepthbuf_pars_vertex>
#include <clipping_planes_pars_vertex>
varying vec2 vHighPrecisionZW;
void main() {
	#include <uv_vertex>
	#include <batching_vertex>
	#include <skinbase_vertex>
	#include <morphinstance_vertex>
	#ifdef USE_DISPLACEMENTMAP
		#include <beginnormal_vertex>
		#include <morphnormal_vertex>
		#include <skinnormal_vertex>
	#endif
	#include <begin_vertex>
	#include <morphtarget_vertex>
	#include <skinning_vertex>
	#include <displacementmap_vertex>
	#include <project_vertex>
	#include <logdepthbuf_vertex>
	#include <clipping_planes_vertex>
	vHighPrecisionZW = gl_Position.zw;
}`,vd=`#if DEPTH_PACKING == 3200
	uniform float opacity;
#endif
#include <common>
#include <packing>
#include <uv_pars_fragment>
#include <map_pars_fragment>
#include <alphamap_pars_fragment>
#include <alphatest_pars_fragment>
#include <alphahash_pars_fragment>
#include <logdepthbuf_pars_fragment>
#include <clipping_planes_pars_fragment>
varying vec2 vHighPrecisionZW;
void main() {
	vec4 diffuseColor = vec4( 1.0 );
	#include <clipping_planes_fragment>
	#if DEPTH_PACKING == 3200
		diffuseColor.a = opacity;
	#endif
	#include <map_fragment>
	#include <alphamap_fragment>
	#include <alphatest_fragment>
	#include <alphahash_fragment>
	#include <logdepthbuf_fragment>
	float fragCoordZ = 0.5 * vHighPrecisionZW[0] / vHighPrecisionZW[1] + 0.5;
	#if DEPTH_PACKING == 3200
		gl_FragColor = vec4( vec3( 1.0 - fragCoordZ ), opacity );
	#elif DEPTH_PACKING == 3201
		gl_FragColor = packDepthToRGBA( fragCoordZ );
	#elif DEPTH_PACKING == 3202
		gl_FragColor = vec4( packDepthToRGB( fragCoordZ ), 1.0 );
	#elif DEPTH_PACKING == 3203
		gl_FragColor = vec4( packDepthToRG( fragCoordZ ), 0.0, 1.0 );
	#endif
}`,_d=`#define DISTANCE
varying vec3 vWorldPosition;
#include <common>
#include <batching_pars_vertex>
#include <uv_pars_vertex>
#include <displacementmap_pars_vertex>
#include <morphtarget_pars_vertex>
#include <skinning_pars_vertex>
#include <clipping_planes_pars_vertex>
void main() {
	#include <uv_vertex>
	#include <batching_vertex>
	#include <skinbase_vertex>
	#include <morphinstance_vertex>
	#ifdef USE_DISPLACEMENTMAP
		#include <beginnormal_vertex>
		#include <morphnormal_vertex>
		#include <skinnormal_vertex>
	#endif
	#include <begin_vertex>
	#include <morphtarget_vertex>
	#include <skinning_vertex>
	#include <displacementmap_vertex>
	#include <project_vertex>
	#include <worldpos_vertex>
	#include <clipping_planes_vertex>
	vWorldPosition = worldPosition.xyz;
}`,xd=`#define DISTANCE
uniform vec3 referencePosition;
uniform float nearDistance;
uniform float farDistance;
varying vec3 vWorldPosition;
#include <common>
#include <packing>
#include <uv_pars_fragment>
#include <map_pars_fragment>
#include <alphamap_pars_fragment>
#include <alphatest_pars_fragment>
#include <alphahash_pars_fragment>
#include <clipping_planes_pars_fragment>
void main () {
	vec4 diffuseColor = vec4( 1.0 );
	#include <clipping_planes_fragment>
	#include <map_fragment>
	#include <alphamap_fragment>
	#include <alphatest_fragment>
	#include <alphahash_fragment>
	float dist = length( vWorldPosition - referencePosition );
	dist = ( dist - nearDistance ) / ( farDistance - nearDistance );
	dist = saturate( dist );
	gl_FragColor = packDepthToRGBA( dist );
}`,Md=`varying vec3 vWorldDirection;
#include <common>
void main() {
	vWorldDirection = transformDirection( position, modelMatrix );
	#include <begin_vertex>
	#include <project_vertex>
}`,Sd=`uniform sampler2D tEquirect;
varying vec3 vWorldDirection;
#include <common>
void main() {
	vec3 direction = normalize( vWorldDirection );
	vec2 sampleUV = equirectUv( direction );
	gl_FragColor = texture2D( tEquirect, sampleUV );
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
}`,yd=`uniform float scale;
attribute float lineDistance;
varying float vLineDistance;
#include <common>
#include <uv_pars_vertex>
#include <color_pars_vertex>
#include <fog_pars_vertex>
#include <morphtarget_pars_vertex>
#include <logdepthbuf_pars_vertex>
#include <clipping_planes_pars_vertex>
void main() {
	vLineDistance = scale * lineDistance;
	#include <uv_vertex>
	#include <color_vertex>
	#include <morphinstance_vertex>
	#include <morphcolor_vertex>
	#include <begin_vertex>
	#include <morphtarget_vertex>
	#include <project_vertex>
	#include <logdepthbuf_vertex>
	#include <clipping_planes_vertex>
	#include <fog_vertex>
}`,Ed=`uniform vec3 diffuse;
uniform float opacity;
uniform float dashSize;
uniform float totalSize;
varying float vLineDistance;
#include <common>
#include <color_pars_fragment>
#include <uv_pars_fragment>
#include <map_pars_fragment>
#include <fog_pars_fragment>
#include <logdepthbuf_pars_fragment>
#include <clipping_planes_pars_fragment>
void main() {
	vec4 diffuseColor = vec4( diffuse, opacity );
	#include <clipping_planes_fragment>
	if ( mod( vLineDistance, totalSize ) > dashSize ) {
		discard;
	}
	vec3 outgoingLight = vec3( 0.0 );
	#include <logdepthbuf_fragment>
	#include <map_fragment>
	#include <color_fragment>
	outgoingLight = diffuseColor.rgb;
	#include <opaque_fragment>
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
	#include <fog_fragment>
	#include <premultiplied_alpha_fragment>
}`,wd=`#include <common>
#include <batching_pars_vertex>
#include <uv_pars_vertex>
#include <envmap_pars_vertex>
#include <color_pars_vertex>
#include <fog_pars_vertex>
#include <morphtarget_pars_vertex>
#include <skinning_pars_vertex>
#include <logdepthbuf_pars_vertex>
#include <clipping_planes_pars_vertex>
void main() {
	#include <uv_vertex>
	#include <color_vertex>
	#include <morphinstance_vertex>
	#include <morphcolor_vertex>
	#include <batching_vertex>
	#if defined ( USE_ENVMAP ) || defined ( USE_SKINNING )
		#include <beginnormal_vertex>
		#include <morphnormal_vertex>
		#include <skinbase_vertex>
		#include <skinnormal_vertex>
		#include <defaultnormal_vertex>
	#endif
	#include <begin_vertex>
	#include <morphtarget_vertex>
	#include <skinning_vertex>
	#include <project_vertex>
	#include <logdepthbuf_vertex>
	#include <clipping_planes_vertex>
	#include <worldpos_vertex>
	#include <envmap_vertex>
	#include <fog_vertex>
}`,Td=`uniform vec3 diffuse;
uniform float opacity;
#ifndef FLAT_SHADED
	varying vec3 vNormal;
#endif
#include <common>
#include <dithering_pars_fragment>
#include <color_pars_fragment>
#include <uv_pars_fragment>
#include <map_pars_fragment>
#include <alphamap_pars_fragment>
#include <alphatest_pars_fragment>
#include <alphahash_pars_fragment>
#include <aomap_pars_fragment>
#include <lightmap_pars_fragment>
#include <envmap_common_pars_fragment>
#include <envmap_pars_fragment>
#include <fog_pars_fragment>
#include <specularmap_pars_fragment>
#include <logdepthbuf_pars_fragment>
#include <clipping_planes_pars_fragment>
void main() {
	vec4 diffuseColor = vec4( diffuse, opacity );
	#include <clipping_planes_fragment>
	#include <logdepthbuf_fragment>
	#include <map_fragment>
	#include <color_fragment>
	#include <alphamap_fragment>
	#include <alphatest_fragment>
	#include <alphahash_fragment>
	#include <specularmap_fragment>
	ReflectedLight reflectedLight = ReflectedLight( vec3( 0.0 ), vec3( 0.0 ), vec3( 0.0 ), vec3( 0.0 ) );
	#ifdef USE_LIGHTMAP
		vec4 lightMapTexel = texture2D( lightMap, vLightMapUv );
		reflectedLight.indirectDiffuse += lightMapTexel.rgb * lightMapIntensity * RECIPROCAL_PI;
	#else
		reflectedLight.indirectDiffuse += vec3( 1.0 );
	#endif
	#include <aomap_fragment>
	reflectedLight.indirectDiffuse *= diffuseColor.rgb;
	vec3 outgoingLight = reflectedLight.indirectDiffuse;
	#include <envmap_fragment>
	#include <opaque_fragment>
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
	#include <fog_fragment>
	#include <premultiplied_alpha_fragment>
	#include <dithering_fragment>
}`,bd=`#define LAMBERT
varying vec3 vViewPosition;
#include <common>
#include <batching_pars_vertex>
#include <uv_pars_vertex>
#include <displacementmap_pars_vertex>
#include <envmap_pars_vertex>
#include <color_pars_vertex>
#include <fog_pars_vertex>
#include <normal_pars_vertex>
#include <morphtarget_pars_vertex>
#include <skinning_pars_vertex>
#include <shadowmap_pars_vertex>
#include <logdepthbuf_pars_vertex>
#include <clipping_planes_pars_vertex>
void main() {
	#include <uv_vertex>
	#include <color_vertex>
	#include <morphinstance_vertex>
	#include <morphcolor_vertex>
	#include <batching_vertex>
	#include <beginnormal_vertex>
	#include <morphnormal_vertex>
	#include <skinbase_vertex>
	#include <skinnormal_vertex>
	#include <defaultnormal_vertex>
	#include <normal_vertex>
	#include <begin_vertex>
	#include <morphtarget_vertex>
	#include <skinning_vertex>
	#include <displacementmap_vertex>
	#include <project_vertex>
	#include <logdepthbuf_vertex>
	#include <clipping_planes_vertex>
	vViewPosition = - mvPosition.xyz;
	#include <worldpos_vertex>
	#include <envmap_vertex>
	#include <shadowmap_vertex>
	#include <fog_vertex>
}`,Ad=`#define LAMBERT
uniform vec3 diffuse;
uniform vec3 emissive;
uniform float opacity;
#include <common>
#include <packing>
#include <dithering_pars_fragment>
#include <color_pars_fragment>
#include <uv_pars_fragment>
#include <map_pars_fragment>
#include <alphamap_pars_fragment>
#include <alphatest_pars_fragment>
#include <alphahash_pars_fragment>
#include <aomap_pars_fragment>
#include <lightmap_pars_fragment>
#include <emissivemap_pars_fragment>
#include <envmap_common_pars_fragment>
#include <envmap_pars_fragment>
#include <fog_pars_fragment>
#include <bsdfs>
#include <lights_pars_begin>
#include <normal_pars_fragment>
#include <lights_lambert_pars_fragment>
#include <shadowmap_pars_fragment>
#include <bumpmap_pars_fragment>
#include <normalmap_pars_fragment>
#include <specularmap_pars_fragment>
#include <logdepthbuf_pars_fragment>
#include <clipping_planes_pars_fragment>
void main() {
	vec4 diffuseColor = vec4( diffuse, opacity );
	#include <clipping_planes_fragment>
	ReflectedLight reflectedLight = ReflectedLight( vec3( 0.0 ), vec3( 0.0 ), vec3( 0.0 ), vec3( 0.0 ) );
	vec3 totalEmissiveRadiance = emissive;
	#include <logdepthbuf_fragment>
	#include <map_fragment>
	#include <color_fragment>
	#include <alphamap_fragment>
	#include <alphatest_fragment>
	#include <alphahash_fragment>
	#include <specularmap_fragment>
	#include <normal_fragment_begin>
	#include <normal_fragment_maps>
	#include <emissivemap_fragment>
	#include <lights_lambert_fragment>
	#include <lights_fragment_begin>
	#include <lights_fragment_maps>
	#include <lights_fragment_end>
	#include <aomap_fragment>
	vec3 outgoingLight = reflectedLight.directDiffuse + reflectedLight.indirectDiffuse + totalEmissiveRadiance;
	#include <envmap_fragment>
	#include <opaque_fragment>
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
	#include <fog_fragment>
	#include <premultiplied_alpha_fragment>
	#include <dithering_fragment>
}`,Rd=`#define MATCAP
varying vec3 vViewPosition;
#include <common>
#include <batching_pars_vertex>
#include <uv_pars_vertex>
#include <color_pars_vertex>
#include <displacementmap_pars_vertex>
#include <fog_pars_vertex>
#include <normal_pars_vertex>
#include <morphtarget_pars_vertex>
#include <skinning_pars_vertex>
#include <logdepthbuf_pars_vertex>
#include <clipping_planes_pars_vertex>
void main() {
	#include <uv_vertex>
	#include <color_vertex>
	#include <morphinstance_vertex>
	#include <morphcolor_vertex>
	#include <batching_vertex>
	#include <beginnormal_vertex>
	#include <morphnormal_vertex>
	#include <skinbase_vertex>
	#include <skinnormal_vertex>
	#include <defaultnormal_vertex>
	#include <normal_vertex>
	#include <begin_vertex>
	#include <morphtarget_vertex>
	#include <skinning_vertex>
	#include <displacementmap_vertex>
	#include <project_vertex>
	#include <logdepthbuf_vertex>
	#include <clipping_planes_vertex>
	#include <fog_vertex>
	vViewPosition = - mvPosition.xyz;
}`,Cd=`#define MATCAP
uniform vec3 diffuse;
uniform float opacity;
uniform sampler2D matcap;
varying vec3 vViewPosition;
#include <common>
#include <dithering_pars_fragment>
#include <color_pars_fragment>
#include <uv_pars_fragment>
#include <map_pars_fragment>
#include <alphamap_pars_fragment>
#include <alphatest_pars_fragment>
#include <alphahash_pars_fragment>
#include <fog_pars_fragment>
#include <normal_pars_fragment>
#include <bumpmap_pars_fragment>
#include <normalmap_pars_fragment>
#include <logdepthbuf_pars_fragment>
#include <clipping_planes_pars_fragment>
void main() {
	vec4 diffuseColor = vec4( diffuse, opacity );
	#include <clipping_planes_fragment>
	#include <logdepthbuf_fragment>
	#include <map_fragment>
	#include <color_fragment>
	#include <alphamap_fragment>
	#include <alphatest_fragment>
	#include <alphahash_fragment>
	#include <normal_fragment_begin>
	#include <normal_fragment_maps>
	vec3 viewDir = normalize( vViewPosition );
	vec3 x = normalize( vec3( viewDir.z, 0.0, - viewDir.x ) );
	vec3 y = cross( viewDir, x );
	vec2 uv = vec2( dot( x, normal ), dot( y, normal ) ) * 0.495 + 0.5;
	#ifdef USE_MATCAP
		vec4 matcapColor = texture2D( matcap, uv );
	#else
		vec4 matcapColor = vec4( vec3( mix( 0.2, 0.8, uv.y ) ), 1.0 );
	#endif
	vec3 outgoingLight = diffuseColor.rgb * matcapColor.rgb;
	#include <opaque_fragment>
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
	#include <fog_fragment>
	#include <premultiplied_alpha_fragment>
	#include <dithering_fragment>
}`,Pd=`#define NORMAL
#if defined( FLAT_SHADED ) || defined( USE_BUMPMAP ) || defined( USE_NORMALMAP_TANGENTSPACE )
	varying vec3 vViewPosition;
#endif
#include <common>
#include <batching_pars_vertex>
#include <uv_pars_vertex>
#include <displacementmap_pars_vertex>
#include <normal_pars_vertex>
#include <morphtarget_pars_vertex>
#include <skinning_pars_vertex>
#include <logdepthbuf_pars_vertex>
#include <clipping_planes_pars_vertex>
void main() {
	#include <uv_vertex>
	#include <batching_vertex>
	#include <beginnormal_vertex>
	#include <morphinstance_vertex>
	#include <morphnormal_vertex>
	#include <skinbase_vertex>
	#include <skinnormal_vertex>
	#include <defaultnormal_vertex>
	#include <normal_vertex>
	#include <begin_vertex>
	#include <morphtarget_vertex>
	#include <skinning_vertex>
	#include <displacementmap_vertex>
	#include <project_vertex>
	#include <logdepthbuf_vertex>
	#include <clipping_planes_vertex>
#if defined( FLAT_SHADED ) || defined( USE_BUMPMAP ) || defined( USE_NORMALMAP_TANGENTSPACE )
	vViewPosition = - mvPosition.xyz;
#endif
}`,Ld=`#define NORMAL
uniform float opacity;
#if defined( FLAT_SHADED ) || defined( USE_BUMPMAP ) || defined( USE_NORMALMAP_TANGENTSPACE )
	varying vec3 vViewPosition;
#endif
#include <packing>
#include <uv_pars_fragment>
#include <normal_pars_fragment>
#include <bumpmap_pars_fragment>
#include <normalmap_pars_fragment>
#include <logdepthbuf_pars_fragment>
#include <clipping_planes_pars_fragment>
void main() {
	vec4 diffuseColor = vec4( 0.0, 0.0, 0.0, opacity );
	#include <clipping_planes_fragment>
	#include <logdepthbuf_fragment>
	#include <normal_fragment_begin>
	#include <normal_fragment_maps>
	gl_FragColor = vec4( packNormalToRGB( normal ), diffuseColor.a );
	#ifdef OPAQUE
		gl_FragColor.a = 1.0;
	#endif
}`,Dd=`#define PHONG
varying vec3 vViewPosition;
#include <common>
#include <batching_pars_vertex>
#include <uv_pars_vertex>
#include <displacementmap_pars_vertex>
#include <envmap_pars_vertex>
#include <color_pars_vertex>
#include <fog_pars_vertex>
#include <normal_pars_vertex>
#include <morphtarget_pars_vertex>
#include <skinning_pars_vertex>
#include <shadowmap_pars_vertex>
#include <logdepthbuf_pars_vertex>
#include <clipping_planes_pars_vertex>
void main() {
	#include <uv_vertex>
	#include <color_vertex>
	#include <morphcolor_vertex>
	#include <batching_vertex>
	#include <beginnormal_vertex>
	#include <morphinstance_vertex>
	#include <morphnormal_vertex>
	#include <skinbase_vertex>
	#include <skinnormal_vertex>
	#include <defaultnormal_vertex>
	#include <normal_vertex>
	#include <begin_vertex>
	#include <morphtarget_vertex>
	#include <skinning_vertex>
	#include <displacementmap_vertex>
	#include <project_vertex>
	#include <logdepthbuf_vertex>
	#include <clipping_planes_vertex>
	vViewPosition = - mvPosition.xyz;
	#include <worldpos_vertex>
	#include <envmap_vertex>
	#include <shadowmap_vertex>
	#include <fog_vertex>
}`,Id=`#define PHONG
uniform vec3 diffuse;
uniform vec3 emissive;
uniform vec3 specular;
uniform float shininess;
uniform float opacity;
#include <common>
#include <packing>
#include <dithering_pars_fragment>
#include <color_pars_fragment>
#include <uv_pars_fragment>
#include <map_pars_fragment>
#include <alphamap_pars_fragment>
#include <alphatest_pars_fragment>
#include <alphahash_pars_fragment>
#include <aomap_pars_fragment>
#include <lightmap_pars_fragment>
#include <emissivemap_pars_fragment>
#include <envmap_common_pars_fragment>
#include <envmap_pars_fragment>
#include <fog_pars_fragment>
#include <bsdfs>
#include <lights_pars_begin>
#include <normal_pars_fragment>
#include <lights_phong_pars_fragment>
#include <shadowmap_pars_fragment>
#include <bumpmap_pars_fragment>
#include <normalmap_pars_fragment>
#include <specularmap_pars_fragment>
#include <logdepthbuf_pars_fragment>
#include <clipping_planes_pars_fragment>
void main() {
	vec4 diffuseColor = vec4( diffuse, opacity );
	#include <clipping_planes_fragment>
	ReflectedLight reflectedLight = ReflectedLight( vec3( 0.0 ), vec3( 0.0 ), vec3( 0.0 ), vec3( 0.0 ) );
	vec3 totalEmissiveRadiance = emissive;
	#include <logdepthbuf_fragment>
	#include <map_fragment>
	#include <color_fragment>
	#include <alphamap_fragment>
	#include <alphatest_fragment>
	#include <alphahash_fragment>
	#include <specularmap_fragment>
	#include <normal_fragment_begin>
	#include <normal_fragment_maps>
	#include <emissivemap_fragment>
	#include <lights_phong_fragment>
	#include <lights_fragment_begin>
	#include <lights_fragment_maps>
	#include <lights_fragment_end>
	#include <aomap_fragment>
	vec3 outgoingLight = reflectedLight.directDiffuse + reflectedLight.indirectDiffuse + reflectedLight.directSpecular + reflectedLight.indirectSpecular + totalEmissiveRadiance;
	#include <envmap_fragment>
	#include <opaque_fragment>
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
	#include <fog_fragment>
	#include <premultiplied_alpha_fragment>
	#include <dithering_fragment>
}`,Ud=`#define STANDARD
varying vec3 vViewPosition;
#ifdef USE_TRANSMISSION
	varying vec3 vWorldPosition;
#endif
#include <common>
#include <batching_pars_vertex>
#include <uv_pars_vertex>
#include <displacementmap_pars_vertex>
#include <color_pars_vertex>
#include <fog_pars_vertex>
#include <normal_pars_vertex>
#include <morphtarget_pars_vertex>
#include <skinning_pars_vertex>
#include <shadowmap_pars_vertex>
#include <logdepthbuf_pars_vertex>
#include <clipping_planes_pars_vertex>
void main() {
	#include <uv_vertex>
	#include <color_vertex>
	#include <morphinstance_vertex>
	#include <morphcolor_vertex>
	#include <batching_vertex>
	#include <beginnormal_vertex>
	#include <morphnormal_vertex>
	#include <skinbase_vertex>
	#include <skinnormal_vertex>
	#include <defaultnormal_vertex>
	#include <normal_vertex>
	#include <begin_vertex>
	#include <morphtarget_vertex>
	#include <skinning_vertex>
	#include <displacementmap_vertex>
	#include <project_vertex>
	#include <logdepthbuf_vertex>
	#include <clipping_planes_vertex>
	vViewPosition = - mvPosition.xyz;
	#include <worldpos_vertex>
	#include <shadowmap_vertex>
	#include <fog_vertex>
#ifdef USE_TRANSMISSION
	vWorldPosition = worldPosition.xyz;
#endif
}`,Fd=`#define STANDARD
#ifdef PHYSICAL
	#define IOR
	#define USE_SPECULAR
#endif
uniform vec3 diffuse;
uniform vec3 emissive;
uniform float roughness;
uniform float metalness;
uniform float opacity;
#ifdef IOR
	uniform float ior;
#endif
#ifdef USE_SPECULAR
	uniform float specularIntensity;
	uniform vec3 specularColor;
	#ifdef USE_SPECULAR_COLORMAP
		uniform sampler2D specularColorMap;
	#endif
	#ifdef USE_SPECULAR_INTENSITYMAP
		uniform sampler2D specularIntensityMap;
	#endif
#endif
#ifdef USE_CLEARCOAT
	uniform float clearcoat;
	uniform float clearcoatRoughness;
#endif
#ifdef USE_DISPERSION
	uniform float dispersion;
#endif
#ifdef USE_IRIDESCENCE
	uniform float iridescence;
	uniform float iridescenceIOR;
	uniform float iridescenceThicknessMinimum;
	uniform float iridescenceThicknessMaximum;
#endif
#ifdef USE_SHEEN
	uniform vec3 sheenColor;
	uniform float sheenRoughness;
	#ifdef USE_SHEEN_COLORMAP
		uniform sampler2D sheenColorMap;
	#endif
	#ifdef USE_SHEEN_ROUGHNESSMAP
		uniform sampler2D sheenRoughnessMap;
	#endif
#endif
#ifdef USE_ANISOTROPY
	uniform vec2 anisotropyVector;
	#ifdef USE_ANISOTROPYMAP
		uniform sampler2D anisotropyMap;
	#endif
#endif
varying vec3 vViewPosition;
#include <common>
#include <packing>
#include <dithering_pars_fragment>
#include <color_pars_fragment>
#include <uv_pars_fragment>
#include <map_pars_fragment>
#include <alphamap_pars_fragment>
#include <alphatest_pars_fragment>
#include <alphahash_pars_fragment>
#include <aomap_pars_fragment>
#include <lightmap_pars_fragment>
#include <emissivemap_pars_fragment>
#include <iridescence_fragment>
#include <cube_uv_reflection_fragment>
#include <envmap_common_pars_fragment>
#include <envmap_physical_pars_fragment>
#include <fog_pars_fragment>
#include <lights_pars_begin>
#include <normal_pars_fragment>
#include <lights_physical_pars_fragment>
#include <transmission_pars_fragment>
#include <shadowmap_pars_fragment>
#include <bumpmap_pars_fragment>
#include <normalmap_pars_fragment>
#include <clearcoat_pars_fragment>
#include <iridescence_pars_fragment>
#include <roughnessmap_pars_fragment>
#include <metalnessmap_pars_fragment>
#include <logdepthbuf_pars_fragment>
#include <clipping_planes_pars_fragment>
void main() {
	vec4 diffuseColor = vec4( diffuse, opacity );
	#include <clipping_planes_fragment>
	ReflectedLight reflectedLight = ReflectedLight( vec3( 0.0 ), vec3( 0.0 ), vec3( 0.0 ), vec3( 0.0 ) );
	vec3 totalEmissiveRadiance = emissive;
	#include <logdepthbuf_fragment>
	#include <map_fragment>
	#include <color_fragment>
	#include <alphamap_fragment>
	#include <alphatest_fragment>
	#include <alphahash_fragment>
	#include <roughnessmap_fragment>
	#include <metalnessmap_fragment>
	#include <normal_fragment_begin>
	#include <normal_fragment_maps>
	#include <clearcoat_normal_fragment_begin>
	#include <clearcoat_normal_fragment_maps>
	#include <emissivemap_fragment>
	#include <lights_physical_fragment>
	#include <lights_fragment_begin>
	#include <lights_fragment_maps>
	#include <lights_fragment_end>
	#include <aomap_fragment>
	vec3 totalDiffuse = reflectedLight.directDiffuse + reflectedLight.indirectDiffuse;
	vec3 totalSpecular = reflectedLight.directSpecular + reflectedLight.indirectSpecular;
	#include <transmission_fragment>
	vec3 outgoingLight = totalDiffuse + totalSpecular + totalEmissiveRadiance;
	#ifdef USE_SHEEN
		float sheenEnergyComp = 1.0 - 0.157 * max3( material.sheenColor );
		outgoingLight = outgoingLight * sheenEnergyComp + sheenSpecularDirect + sheenSpecularIndirect;
	#endif
	#ifdef USE_CLEARCOAT
		float dotNVcc = saturate( dot( geometryClearcoatNormal, geometryViewDir ) );
		vec3 Fcc = F_Schlick( material.clearcoatF0, material.clearcoatF90, dotNVcc );
		outgoingLight = outgoingLight * ( 1.0 - material.clearcoat * Fcc ) + ( clearcoatSpecularDirect + clearcoatSpecularIndirect ) * material.clearcoat;
	#endif
	#include <opaque_fragment>
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
	#include <fog_fragment>
	#include <premultiplied_alpha_fragment>
	#include <dithering_fragment>
}`,Nd=`#define TOON
varying vec3 vViewPosition;
#include <common>
#include <batching_pars_vertex>
#include <uv_pars_vertex>
#include <displacementmap_pars_vertex>
#include <color_pars_vertex>
#include <fog_pars_vertex>
#include <normal_pars_vertex>
#include <morphtarget_pars_vertex>
#include <skinning_pars_vertex>
#include <shadowmap_pars_vertex>
#include <logdepthbuf_pars_vertex>
#include <clipping_planes_pars_vertex>
void main() {
	#include <uv_vertex>
	#include <color_vertex>
	#include <morphinstance_vertex>
	#include <morphcolor_vertex>
	#include <batching_vertex>
	#include <beginnormal_vertex>
	#include <morphnormal_vertex>
	#include <skinbase_vertex>
	#include <skinnormal_vertex>
	#include <defaultnormal_vertex>
	#include <normal_vertex>
	#include <begin_vertex>
	#include <morphtarget_vertex>
	#include <skinning_vertex>
	#include <displacementmap_vertex>
	#include <project_vertex>
	#include <logdepthbuf_vertex>
	#include <clipping_planes_vertex>
	vViewPosition = - mvPosition.xyz;
	#include <worldpos_vertex>
	#include <shadowmap_vertex>
	#include <fog_vertex>
}`,Od=`#define TOON
uniform vec3 diffuse;
uniform vec3 emissive;
uniform float opacity;
#include <common>
#include <packing>
#include <dithering_pars_fragment>
#include <color_pars_fragment>
#include <uv_pars_fragment>
#include <map_pars_fragment>
#include <alphamap_pars_fragment>
#include <alphatest_pars_fragment>
#include <alphahash_pars_fragment>
#include <aomap_pars_fragment>
#include <lightmap_pars_fragment>
#include <emissivemap_pars_fragment>
#include <gradientmap_pars_fragment>
#include <fog_pars_fragment>
#include <bsdfs>
#include <lights_pars_begin>
#include <normal_pars_fragment>
#include <lights_toon_pars_fragment>
#include <shadowmap_pars_fragment>
#include <bumpmap_pars_fragment>
#include <normalmap_pars_fragment>
#include <logdepthbuf_pars_fragment>
#include <clipping_planes_pars_fragment>
void main() {
	vec4 diffuseColor = vec4( diffuse, opacity );
	#include <clipping_planes_fragment>
	ReflectedLight reflectedLight = ReflectedLight( vec3( 0.0 ), vec3( 0.0 ), vec3( 0.0 ), vec3( 0.0 ) );
	vec3 totalEmissiveRadiance = emissive;
	#include <logdepthbuf_fragment>
	#include <map_fragment>
	#include <color_fragment>
	#include <alphamap_fragment>
	#include <alphatest_fragment>
	#include <alphahash_fragment>
	#include <normal_fragment_begin>
	#include <normal_fragment_maps>
	#include <emissivemap_fragment>
	#include <lights_toon_fragment>
	#include <lights_fragment_begin>
	#include <lights_fragment_maps>
	#include <lights_fragment_end>
	#include <aomap_fragment>
	vec3 outgoingLight = reflectedLight.directDiffuse + reflectedLight.indirectDiffuse + totalEmissiveRadiance;
	#include <opaque_fragment>
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
	#include <fog_fragment>
	#include <premultiplied_alpha_fragment>
	#include <dithering_fragment>
}`,Bd=`uniform float size;
uniform float scale;
#include <common>
#include <color_pars_vertex>
#include <fog_pars_vertex>
#include <morphtarget_pars_vertex>
#include <logdepthbuf_pars_vertex>
#include <clipping_planes_pars_vertex>
#ifdef USE_POINTS_UV
	varying vec2 vUv;
	uniform mat3 uvTransform;
#endif
void main() {
	#ifdef USE_POINTS_UV
		vUv = ( uvTransform * vec3( uv, 1 ) ).xy;
	#endif
	#include <color_vertex>
	#include <morphinstance_vertex>
	#include <morphcolor_vertex>
	#include <begin_vertex>
	#include <morphtarget_vertex>
	#include <project_vertex>
	gl_PointSize = size;
	#ifdef USE_SIZEATTENUATION
		bool isPerspective = isPerspectiveMatrix( projectionMatrix );
		if ( isPerspective ) gl_PointSize *= ( scale / - mvPosition.z );
	#endif
	#include <logdepthbuf_vertex>
	#include <clipping_planes_vertex>
	#include <worldpos_vertex>
	#include <fog_vertex>
}`,kd=`uniform vec3 diffuse;
uniform float opacity;
#include <common>
#include <color_pars_fragment>
#include <map_particle_pars_fragment>
#include <alphatest_pars_fragment>
#include <alphahash_pars_fragment>
#include <fog_pars_fragment>
#include <logdepthbuf_pars_fragment>
#include <clipping_planes_pars_fragment>
void main() {
	vec4 diffuseColor = vec4( diffuse, opacity );
	#include <clipping_planes_fragment>
	vec3 outgoingLight = vec3( 0.0 );
	#include <logdepthbuf_fragment>
	#include <map_particle_fragment>
	#include <color_fragment>
	#include <alphatest_fragment>
	#include <alphahash_fragment>
	outgoingLight = diffuseColor.rgb;
	#include <opaque_fragment>
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
	#include <fog_fragment>
	#include <premultiplied_alpha_fragment>
}`,zd=`#include <common>
#include <batching_pars_vertex>
#include <fog_pars_vertex>
#include <morphtarget_pars_vertex>
#include <skinning_pars_vertex>
#include <logdepthbuf_pars_vertex>
#include <shadowmap_pars_vertex>
void main() {
	#include <batching_vertex>
	#include <beginnormal_vertex>
	#include <morphinstance_vertex>
	#include <morphnormal_vertex>
	#include <skinbase_vertex>
	#include <skinnormal_vertex>
	#include <defaultnormal_vertex>
	#include <begin_vertex>
	#include <morphtarget_vertex>
	#include <skinning_vertex>
	#include <project_vertex>
	#include <logdepthbuf_vertex>
	#include <worldpos_vertex>
	#include <shadowmap_vertex>
	#include <fog_vertex>
}`,Hd=`uniform vec3 color;
uniform float opacity;
#include <common>
#include <packing>
#include <fog_pars_fragment>
#include <bsdfs>
#include <lights_pars_begin>
#include <logdepthbuf_pars_fragment>
#include <shadowmap_pars_fragment>
#include <shadowmask_pars_fragment>
void main() {
	#include <logdepthbuf_fragment>
	gl_FragColor = vec4( color, opacity * ( 1.0 - getShadowMask() ) );
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
	#include <fog_fragment>
}`,Gd=`uniform float rotation;
uniform vec2 center;
#include <common>
#include <uv_pars_vertex>
#include <fog_pars_vertex>
#include <logdepthbuf_pars_vertex>
#include <clipping_planes_pars_vertex>
void main() {
	#include <uv_vertex>
	vec4 mvPosition = modelViewMatrix[ 3 ];
	vec2 scale = vec2( length( modelMatrix[ 0 ].xyz ), length( modelMatrix[ 1 ].xyz ) );
	#ifndef USE_SIZEATTENUATION
		bool isPerspective = isPerspectiveMatrix( projectionMatrix );
		if ( isPerspective ) scale *= - mvPosition.z;
	#endif
	vec2 alignedPosition = ( position.xy - ( center - vec2( 0.5 ) ) ) * scale;
	vec2 rotatedPosition;
	rotatedPosition.x = cos( rotation ) * alignedPosition.x - sin( rotation ) * alignedPosition.y;
	rotatedPosition.y = sin( rotation ) * alignedPosition.x + cos( rotation ) * alignedPosition.y;
	mvPosition.xy += rotatedPosition;
	gl_Position = projectionMatrix * mvPosition;
	#include <logdepthbuf_vertex>
	#include <clipping_planes_vertex>
	#include <fog_vertex>
}`,Vd=`uniform vec3 diffuse;
uniform float opacity;
#include <common>
#include <uv_pars_fragment>
#include <map_pars_fragment>
#include <alphamap_pars_fragment>
#include <alphatest_pars_fragment>
#include <alphahash_pars_fragment>
#include <fog_pars_fragment>
#include <logdepthbuf_pars_fragment>
#include <clipping_planes_pars_fragment>
void main() {
	vec4 diffuseColor = vec4( diffuse, opacity );
	#include <clipping_planes_fragment>
	vec3 outgoingLight = vec3( 0.0 );
	#include <logdepthbuf_fragment>
	#include <map_fragment>
	#include <alphamap_fragment>
	#include <alphatest_fragment>
	#include <alphahash_fragment>
	outgoingLight = diffuseColor.rgb;
	#include <opaque_fragment>
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
	#include <fog_fragment>
}`,$e={alphahash_fragment:uh,alphahash_pars_fragment:hh,alphamap_fragment:fh,alphamap_pars_fragment:dh,alphatest_fragment:ph,alphatest_pars_fragment:mh,aomap_fragment:gh,aomap_pars_fragment:vh,batching_pars_vertex:_h,batching_vertex:xh,begin_vertex:Mh,beginnormal_vertex:Sh,bsdfs:yh,iridescence_fragment:Eh,bumpmap_pars_fragment:wh,clipping_planes_fragment:Th,clipping_planes_pars_fragment:bh,clipping_planes_pars_vertex:Ah,clipping_planes_vertex:Rh,color_fragment:Ch,color_pars_fragment:Ph,color_pars_vertex:Lh,color_vertex:Dh,common:Ih,cube_uv_reflection_fragment:Uh,defaultnormal_vertex:Fh,displacementmap_pars_vertex:Nh,displacementmap_vertex:Oh,emissivemap_fragment:Bh,emissivemap_pars_fragment:kh,colorspace_fragment:zh,colorspace_pars_fragment:Hh,envmap_fragment:Gh,envmap_common_pars_fragment:Vh,envmap_pars_fragment:Wh,envmap_pars_vertex:Xh,envmap_physical_pars_fragment:nf,envmap_vertex:qh,fog_vertex:Yh,fog_pars_vertex:Kh,fog_fragment:$h,fog_pars_fragment:jh,gradientmap_pars_fragment:Zh,lightmap_pars_fragment:Jh,lights_lambert_fragment:Qh,lights_lambert_pars_fragment:ef,lights_pars_begin:tf,lights_toon_fragment:rf,lights_toon_pars_fragment:sf,lights_phong_fragment:of,lights_phong_pars_fragment:af,lights_physical_fragment:lf,lights_physical_pars_fragment:cf,lights_fragment_begin:uf,lights_fragment_maps:hf,lights_fragment_end:ff,logdepthbuf_fragment:df,logdepthbuf_pars_fragment:pf,logdepthbuf_pars_vertex:mf,logdepthbuf_vertex:gf,map_fragment:vf,map_pars_fragment:_f,map_particle_fragment:xf,map_particle_pars_fragment:Mf,metalnessmap_fragment:Sf,metalnessmap_pars_fragment:yf,morphinstance_vertex:Ef,morphcolor_vertex:wf,morphnormal_vertex:Tf,morphtarget_pars_vertex:bf,morphtarget_vertex:Af,normal_fragment_begin:Rf,normal_fragment_maps:Cf,normal_pars_fragment:Pf,normal_pars_vertex:Lf,normal_vertex:Df,normalmap_pars_fragment:If,clearcoat_normal_fragment_begin:Uf,clearcoat_normal_fragment_maps:Ff,clearcoat_pars_fragment:Nf,iridescence_pars_fragment:Of,opaque_fragment:Bf,packing:kf,premultiplied_alpha_fragment:zf,project_vertex:Hf,dithering_fragment:Gf,dithering_pars_fragment:Vf,roughnessmap_fragment:Wf,roughnessmap_pars_fragment:Xf,shadowmap_pars_fragment:qf,shadowmap_pars_vertex:Yf,shadowmap_vertex:Kf,shadowmask_pars_fragment:$f,skinbase_vertex:jf,skinning_pars_vertex:Zf,skinning_vertex:Jf,skinnormal_vertex:Qf,specularmap_fragment:ed,specularmap_pars_fragment:td,tonemapping_fragment:nd,tonemapping_pars_fragment:id,transmission_fragment:rd,transmission_pars_fragment:sd,uv_pars_fragment:od,uv_pars_vertex:ad,uv_vertex:ld,worldpos_vertex:cd,background_vert:ud,background_frag:hd,backgroundCube_vert:fd,backgroundCube_frag:dd,cube_vert:pd,cube_frag:md,depth_vert:gd,depth_frag:vd,distanceRGBA_vert:_d,distanceRGBA_frag:xd,equirect_vert:Md,equirect_frag:Sd,linedashed_vert:yd,linedashed_frag:Ed,meshbasic_vert:wd,meshbasic_frag:Td,meshlambert_vert:bd,meshlambert_frag:Ad,meshmatcap_vert:Rd,meshmatcap_frag:Cd,meshnormal_vert:Pd,meshnormal_frag:Ld,meshphong_vert:Dd,meshphong_frag:Id,meshphysical_vert:Ud,meshphysical_frag:Fd,meshtoon_vert:Nd,meshtoon_frag:Od,points_vert:Bd,points_frag:kd,shadow_vert:zd,shadow_frag:Hd,sprite_vert:Gd,sprite_frag:Vd},ve={common:{diffuse:{value:new ut(16777215)},opacity:{value:1},map:{value:null},mapTransform:{value:new qe},alphaMap:{value:null},alphaMapTransform:{value:new qe},alphaTest:{value:0}},specularmap:{specularMap:{value:null},specularMapTransform:{value:new qe}},envmap:{envMap:{value:null},envMapRotation:{value:new qe},flipEnvMap:{value:-1},reflectivity:{value:1},ior:{value:1.5},refractionRatio:{value:.98}},aomap:{aoMap:{value:null},aoMapIntensity:{value:1},aoMapTransform:{value:new qe}},lightmap:{lightMap:{value:null},lightMapIntensity:{value:1},lightMapTransform:{value:new qe}},bumpmap:{bumpMap:{value:null},bumpMapTransform:{value:new qe},bumpScale:{value:1}},normalmap:{normalMap:{value:null},normalMapTransform:{value:new qe},normalScale:{value:new it(1,1)}},displacementmap:{displacementMap:{value:null},displacementMapTransform:{value:new qe},displacementScale:{value:1},displacementBias:{value:0}},emissivemap:{emissiveMap:{value:null},emissiveMapTransform:{value:new qe}},metalnessmap:{metalnessMap:{value:null},metalnessMapTransform:{value:new qe}},roughnessmap:{roughnessMap:{value:null},roughnessMapTransform:{value:new qe}},gradientmap:{gradientMap:{value:null}},fog:{fogDensity:{value:25e-5},fogNear:{value:1},fogFar:{value:2e3},fogColor:{value:new ut(16777215)}},lights:{ambientLightColor:{value:[]},lightProbe:{value:[]},directionalLights:{value:[],properties:{direction:{},color:{}}},directionalLightShadows:{value:[],properties:{shadowIntensity:1,shadowBias:{},shadowNormalBias:{},shadowRadius:{},shadowMapSize:{}}},directionalShadowMap:{value:[]},directionalShadowMatrix:{value:[]},spotLights:{value:[],properties:{color:{},position:{},direction:{},distance:{},coneCos:{},penumbraCos:{},decay:{}}},spotLightShadows:{value:[],properties:{shadowIntensity:1,shadowBias:{},shadowNormalBias:{},shadowRadius:{},shadowMapSize:{}}},spotLightMap:{value:[]},spotShadowMap:{value:[]},spotLightMatrix:{value:[]},pointLights:{value:[],properties:{color:{},position:{},decay:{},distance:{}}},pointLightShadows:{value:[],properties:{shadowIntensity:1,shadowBias:{},shadowNormalBias:{},shadowRadius:{},shadowMapSize:{},shadowCameraNear:{},shadowCameraFar:{}}},pointShadowMap:{value:[]},pointShadowMatrix:{value:[]},hemisphereLights:{value:[],properties:{direction:{},skyColor:{},groundColor:{}}},rectAreaLights:{value:[],properties:{color:{},position:{},width:{},height:{}}},ltc_1:{value:null},ltc_2:{value:null}},points:{diffuse:{value:new ut(16777215)},opacity:{value:1},size:{value:1},scale:{value:1},map:{value:null},alphaMap:{value:null},alphaMapTransform:{value:new qe},alphaTest:{value:0},uvTransform:{value:new qe}},sprite:{diffuse:{value:new ut(16777215)},opacity:{value:1},center:{value:new it(.5,.5)},rotation:{value:0},map:{value:null},mapTransform:{value:new qe},alphaMap:{value:null},alphaMapTransform:{value:new qe},alphaTest:{value:0}}},_n={basic:{uniforms:kt([ve.common,ve.specularmap,ve.envmap,ve.aomap,ve.lightmap,ve.fog]),vertexShader:$e.meshbasic_vert,fragmentShader:$e.meshbasic_frag},lambert:{uniforms:kt([ve.common,ve.specularmap,ve.envmap,ve.aomap,ve.lightmap,ve.emissivemap,ve.bumpmap,ve.normalmap,ve.displacementmap,ve.fog,ve.lights,{emissive:{value:new ut(0)}}]),vertexShader:$e.meshlambert_vert,fragmentShader:$e.meshlambert_frag},phong:{uniforms:kt([ve.common,ve.specularmap,ve.envmap,ve.aomap,ve.lightmap,ve.emissivemap,ve.bumpmap,ve.normalmap,ve.displacementmap,ve.fog,ve.lights,{emissive:{value:new ut(0)},specular:{value:new ut(1118481)},shininess:{value:30}}]),vertexShader:$e.meshphong_vert,fragmentShader:$e.meshphong_frag},standard:{uniforms:kt([ve.common,ve.envmap,ve.aomap,ve.lightmap,ve.emissivemap,ve.bumpmap,ve.normalmap,ve.displacementmap,ve.roughnessmap,ve.metalnessmap,ve.fog,ve.lights,{emissive:{value:new ut(0)},roughness:{value:1},metalness:{value:0},envMapIntensity:{value:1}}]),vertexShader:$e.meshphysical_vert,fragmentShader:$e.meshphysical_frag},toon:{uniforms:kt([ve.common,ve.aomap,ve.lightmap,ve.emissivemap,ve.bumpmap,ve.normalmap,ve.displacementmap,ve.gradientmap,ve.fog,ve.lights,{emissive:{value:new ut(0)}}]),vertexShader:$e.meshtoon_vert,fragmentShader:$e.meshtoon_frag},matcap:{uniforms:kt([ve.common,ve.bumpmap,ve.normalmap,ve.displacementmap,ve.fog,{matcap:{value:null}}]),vertexShader:$e.meshmatcap_vert,fragmentShader:$e.meshmatcap_frag},points:{uniforms:kt([ve.points,ve.fog]),vertexShader:$e.points_vert,fragmentShader:$e.points_frag},dashed:{uniforms:kt([ve.common,ve.fog,{scale:{value:1},dashSize:{value:1},totalSize:{value:2}}]),vertexShader:$e.linedashed_vert,fragmentShader:$e.linedashed_frag},depth:{uniforms:kt([ve.common,ve.displacementmap]),vertexShader:$e.depth_vert,fragmentShader:$e.depth_frag},normal:{uniforms:kt([ve.common,ve.bumpmap,ve.normalmap,ve.displacementmap,{opacity:{value:1}}]),vertexShader:$e.meshnormal_vert,fragmentShader:$e.meshnormal_frag},sprite:{uniforms:kt([ve.sprite,ve.fog]),vertexShader:$e.sprite_vert,fragmentShader:$e.sprite_frag},background:{uniforms:{uvTransform:{value:new qe},t2D:{value:null},backgroundIntensity:{value:1}},vertexShader:$e.background_vert,fragmentShader:$e.background_frag},backgroundCube:{uniforms:{envMap:{value:null},flipEnvMap:{value:-1},backgroundBlurriness:{value:0},backgroundIntensity:{value:1},backgroundRotation:{value:new qe}},vertexShader:$e.backgroundCube_vert,fragmentShader:$e.backgroundCube_frag},cube:{uniforms:{tCube:{value:null},tFlip:{value:-1},opacity:{value:1}},vertexShader:$e.cube_vert,fragmentShader:$e.cube_frag},equirect:{uniforms:{tEquirect:{value:null}},vertexShader:$e.equirect_vert,fragmentShader:$e.equirect_frag},distanceRGBA:{uniforms:kt([ve.common,ve.displacementmap,{referencePosition:{value:new X},nearDistance:{value:1},farDistance:{value:1e3}}]),vertexShader:$e.distanceRGBA_vert,fragmentShader:$e.distanceRGBA_frag},shadow:{uniforms:kt([ve.lights,ve.fog,{color:{value:new ut(0)},opacity:{value:1}}]),vertexShader:$e.shadow_vert,fragmentShader:$e.shadow_frag}};_n.physical={uniforms:kt([_n.standard.uniforms,{clearcoat:{value:0},clearcoatMap:{value:null},clearcoatMapTransform:{value:new qe},clearcoatNormalMap:{value:null},clearcoatNormalMapTransform:{value:new qe},clearcoatNormalScale:{value:new it(1,1)},clearcoatRoughness:{value:0},clearcoatRoughnessMap:{value:null},clearcoatRoughnessMapTransform:{value:new qe},dispersion:{value:0},iridescence:{value:0},iridescenceMap:{value:null},iridescenceMapTransform:{value:new qe},iridescenceIOR:{value:1.3},iridescenceThicknessMinimum:{value:100},iridescenceThicknessMaximum:{value:400},iridescenceThicknessMap:{value:null},iridescenceThicknessMapTransform:{value:new qe},sheen:{value:0},sheenColor:{value:new ut(0)},sheenColorMap:{value:null},sheenColorMapTransform:{value:new qe},sheenRoughness:{value:1},sheenRoughnessMap:{value:null},sheenRoughnessMapTransform:{value:new qe},transmission:{value:0},transmissionMap:{value:null},transmissionMapTransform:{value:new qe},transmissionSamplerSize:{value:new it},transmissionSamplerMap:{value:null},thickness:{value:0},thicknessMap:{value:null},thicknessMapTransform:{value:new qe},attenuationDistance:{value:0},attenuationColor:{value:new ut(0)},specularColor:{value:new ut(1,1,1)},specularColorMap:{value:null},specularColorMapTransform:{value:new qe},specularIntensity:{value:1},specularIntensityMap:{value:null},specularIntensityMapTransform:{value:new qe},anisotropyVector:{value:new it},anisotropyMap:{value:null},anisotropyMapTransform:{value:new qe}}]),vertexShader:$e.meshphysical_vert,fragmentShader:$e.meshphysical_frag};const kr={r:0,b:0,g:0},ii=new yn,Wd=new je;function Xd(i,e,t,n,r,s,o){const a=new ut(0);let l=s===!0?0:1,u,c,h=null,d=0,m=null;function _(w){let x=w.isScene===!0?w.background:null;return x&&x.isTexture&&(x=(w.backgroundBlurriness>0?t:e).get(x)),x}function M(w){let x=!1;const L=_(w);L===null?f(a,l):L&&L.isColor&&(f(L,1),x=!0);const C=i.xr.getEnvironmentBlendMode();C==="additive"?n.buffers.color.setClear(0,0,0,1,o):C==="alpha-blend"&&n.buffers.color.setClear(0,0,0,0,o),(i.autoClear||x)&&(n.buffers.depth.setTest(!0),n.buffers.depth.setMask(!0),n.buffers.color.setMask(!0),i.clear(i.autoClearColor,i.autoClearDepth,i.autoClearStencil))}function p(w,x){const L=_(x);L&&(L.isCubeTexture||L.mapping===ls)?(c===void 0&&(c=new zt(new ft(1,1,1),new At({name:"BackgroundCubeMaterial",uniforms:Wi(_n.backgroundCube.uniforms),vertexShader:_n.backgroundCube.vertexShader,fragmentShader:_n.backgroundCube.fragmentShader,side:$t,depthTest:!1,depthWrite:!1,fog:!1})),c.geometry.deleteAttribute("normal"),c.geometry.deleteAttribute("uv"),c.onBeforeRender=function(C,b,A){this.matrixWorld.copyPosition(A.matrixWorld)},Object.defineProperty(c.material,"envMap",{get:function(){return this.uniforms.envMap.value}}),r.update(c)),ii.copy(x.backgroundRotation),ii.x*=-1,ii.y*=-1,ii.z*=-1,L.isCubeTexture&&L.isRenderTargetTexture===!1&&(ii.y*=-1,ii.z*=-1),c.material.uniforms.envMap.value=L,c.material.uniforms.flipEnvMap.value=L.isCubeTexture&&L.isRenderTargetTexture===!1?-1:1,c.material.uniforms.backgroundBlurriness.value=x.backgroundBlurriness,c.material.uniforms.backgroundIntensity.value=x.backgroundIntensity,c.material.uniforms.backgroundRotation.value.setFromMatrix4(Wd.makeRotationFromEuler(ii)),c.material.toneMapped=nt.getTransfer(L.colorSpace)!==ht,(h!==L||d!==L.version||m!==i.toneMapping)&&(c.material.needsUpdate=!0,h=L,d=L.version,m=i.toneMapping),c.layers.enableAll(),w.unshift(c,c.geometry,c.material,0,0,null)):L&&L.isTexture&&(u===void 0&&(u=new zt(new Ki(2,2),new At({name:"BackgroundMaterial",uniforms:Wi(_n.background.uniforms),vertexShader:_n.background.vertexShader,fragmentShader:_n.background.fragmentShader,side:On,depthTest:!1,depthWrite:!1,fog:!1})),u.geometry.deleteAttribute("normal"),Object.defineProperty(u.material,"map",{get:function(){return this.uniforms.t2D.value}}),r.update(u)),u.material.uniforms.t2D.value=L,u.material.uniforms.backgroundIntensity.value=x.backgroundIntensity,u.material.toneMapped=nt.getTransfer(L.colorSpace)!==ht,L.matrixAutoUpdate===!0&&L.updateMatrix(),u.material.uniforms.uvTransform.value.copy(L.matrix),(h!==L||d!==L.version||m!==i.toneMapping)&&(u.material.needsUpdate=!0,h=L,d=L.version,m=i.toneMapping),u.layers.enableAll(),w.unshift(u,u.geometry,u.material,0,0,null))}function f(w,x){w.getRGB(kr,Nl(i)),n.buffers.color.setClear(kr.r,kr.g,kr.b,x,o)}function T(){c!==void 0&&(c.geometry.dispose(),c.material.dispose()),u!==void 0&&(u.geometry.dispose(),u.material.dispose())}return{getClearColor:function(){return a},setClearColor:function(w,x=1){a.set(w),l=x,f(a,l)},getClearAlpha:function(){return l},setClearAlpha:function(w){l=w,f(a,l)},render:M,addToRenderList:p,dispose:T}}function qd(i,e){const t=i.getParameter(i.MAX_VERTEX_ATTRIBS),n={},r=d(null);let s=r,o=!1;function a(g,y,P,U,B){let V=!1;const W=h(U,P,y);s!==W&&(s=W,u(s.object)),V=m(g,U,P,B),V&&_(g,U,P,B),B!==null&&e.update(B,i.ELEMENT_ARRAY_BUFFER),(V||o)&&(o=!1,x(g,y,P,U),B!==null&&i.bindBuffer(i.ELEMENT_ARRAY_BUFFER,e.get(B).buffer))}function l(){return i.createVertexArray()}function u(g){return i.bindVertexArray(g)}function c(g){return i.deleteVertexArray(g)}function h(g,y,P){const U=P.wireframe===!0;let B=n[g.id];B===void 0&&(B={},n[g.id]=B);let V=B[y.id];V===void 0&&(V={},B[y.id]=V);let W=V[U];return W===void 0&&(W=d(l()),V[U]=W),W}function d(g){const y=[],P=[],U=[];for(let B=0;B<t;B++)y[B]=0,P[B]=0,U[B]=0;return{geometry:null,program:null,wireframe:!1,newAttributes:y,enabledAttributes:P,attributeDivisors:U,object:g,attributes:{},index:null}}function m(g,y,P,U){const B=s.attributes,V=y.attributes;let W=0;const oe=P.getAttributes();for(const D in oe)if(oe[D].location>=0){const $=B[D];let Z=V[D];if(Z===void 0&&(D==="instanceMatrix"&&g.instanceMatrix&&(Z=g.instanceMatrix),D==="instanceColor"&&g.instanceColor&&(Z=g.instanceColor)),$===void 0||$.attribute!==Z||Z&&$.data!==Z.data)return!0;W++}return s.attributesNum!==W||s.index!==U}function _(g,y,P,U){const B={},V=y.attributes;let W=0;const oe=P.getAttributes();for(const D in oe)if(oe[D].location>=0){let $=V[D];$===void 0&&(D==="instanceMatrix"&&g.instanceMatrix&&($=g.instanceMatrix),D==="instanceColor"&&g.instanceColor&&($=g.instanceColor));const Z={};Z.attribute=$,$&&$.data&&(Z.data=$.data),B[D]=Z,W++}s.attributes=B,s.attributesNum=W,s.index=U}function M(){const g=s.newAttributes;for(let y=0,P=g.length;y<P;y++)g[y]=0}function p(g){f(g,0)}function f(g,y){const P=s.newAttributes,U=s.enabledAttributes,B=s.attributeDivisors;P[g]=1,U[g]===0&&(i.enableVertexAttribArray(g),U[g]=1),B[g]!==y&&(i.vertexAttribDivisor(g,y),B[g]=y)}function T(){const g=s.newAttributes,y=s.enabledAttributes;for(let P=0,U=y.length;P<U;P++)y[P]!==g[P]&&(i.disableVertexAttribArray(P),y[P]=0)}function w(g,y,P,U,B,V,W){W===!0?i.vertexAttribIPointer(g,y,P,B,V):i.vertexAttribPointer(g,y,P,U,B,V)}function x(g,y,P,U){M();const B=U.attributes,V=P.getAttributes(),W=y.defaultAttributeValues;for(const oe in V){const D=V[oe];if(D.location>=0){let N=B[oe];if(N===void 0&&(oe==="instanceMatrix"&&g.instanceMatrix&&(N=g.instanceMatrix),oe==="instanceColor"&&g.instanceColor&&(N=g.instanceColor)),N!==void 0){const $=N.normalized,Z=N.itemSize,G=e.get(N);if(G===void 0)continue;const ne=G.buffer,F=G.type,j=G.bytesPerElement,le=F===i.INT||F===i.UNSIGNED_INT||N.gpuType===Go;if(N.isInterleavedBufferAttribute){const ce=N.data,pe=ce.stride,ye=N.offset;if(ce.isInstancedInterleavedBuffer){for(let Q=0;Q<D.locationSize;Q++)f(D.location+Q,ce.meshPerAttribute);g.isInstancedMesh!==!0&&U._maxInstanceCount===void 0&&(U._maxInstanceCount=ce.meshPerAttribute*ce.count)}else for(let Q=0;Q<D.locationSize;Q++)p(D.location+Q);i.bindBuffer(i.ARRAY_BUFFER,ne);for(let Q=0;Q<D.locationSize;Q++)w(D.location+Q,Z/D.locationSize,F,$,pe*j,(ye+Z/D.locationSize*Q)*j,le)}else{if(N.isInstancedBufferAttribute){for(let ce=0;ce<D.locationSize;ce++)f(D.location+ce,N.meshPerAttribute);g.isInstancedMesh!==!0&&U._maxInstanceCount===void 0&&(U._maxInstanceCount=N.meshPerAttribute*N.count)}else for(let ce=0;ce<D.locationSize;ce++)p(D.location+ce);i.bindBuffer(i.ARRAY_BUFFER,ne);for(let ce=0;ce<D.locationSize;ce++)w(D.location+ce,Z/D.locationSize,F,$,Z*j,Z/D.locationSize*ce*j,le)}}else if(W!==void 0){const $=W[oe];if($!==void 0)switch($.length){case 2:i.vertexAttrib2fv(D.location,$);break;case 3:i.vertexAttrib3fv(D.location,$);break;case 4:i.vertexAttrib4fv(D.location,$);break;default:i.vertexAttrib1fv(D.location,$)}}}}T()}function L(){A();for(const g in n){const y=n[g];for(const P in y){const U=y[P];for(const B in U)c(U[B].object),delete U[B];delete y[P]}delete n[g]}}function C(g){if(n[g.id]===void 0)return;const y=n[g.id];for(const P in y){const U=y[P];for(const B in U)c(U[B].object),delete U[B];delete y[P]}delete n[g.id]}function b(g){for(const y in n){const P=n[y];if(P[g.id]===void 0)continue;const U=P[g.id];for(const B in U)c(U[B].object),delete U[B];delete P[g.id]}}function A(){v(),o=!0,s!==r&&(s=r,u(s.object))}function v(){r.geometry=null,r.program=null,r.wireframe=!1}return{setup:a,reset:A,resetDefaultState:v,dispose:L,releaseStatesOfGeometry:C,releaseStatesOfProgram:b,initAttributes:M,enableAttribute:p,disableUnusedAttributes:T}}function Yd(i,e,t){let n;function r(u){n=u}function s(u,c){i.drawArrays(n,u,c),t.update(c,n,1)}function o(u,c,h){h!==0&&(i.drawArraysInstanced(n,u,c,h),t.update(c,n,h))}function a(u,c,h){if(h===0)return;e.get("WEBGL_multi_draw").multiDrawArraysWEBGL(n,u,0,c,0,h);let m=0;for(let _=0;_<h;_++)m+=c[_];t.update(m,n,1)}function l(u,c,h,d){if(h===0)return;const m=e.get("WEBGL_multi_draw");if(m===null)for(let _=0;_<u.length;_++)o(u[_],c[_],d[_]);else{m.multiDrawArraysInstancedWEBGL(n,u,0,c,0,d,0,h);let _=0;for(let M=0;M<h;M++)_+=c[M]*d[M];t.update(_,n,1)}}this.setMode=r,this.render=s,this.renderInstances=o,this.renderMultiDraw=a,this.renderMultiDrawInstances=l}function Kd(i,e,t,n){let r;function s(){if(r!==void 0)return r;if(e.has("EXT_texture_filter_anisotropic")===!0){const b=e.get("EXT_texture_filter_anisotropic");r=i.getParameter(b.MAX_TEXTURE_MAX_ANISOTROPY_EXT)}else r=0;return r}function o(b){return!(b!==tn&&n.convert(b)!==i.getParameter(i.IMPLEMENTATION_COLOR_READ_FORMAT))}function a(b){const A=b===mr&&(e.has("EXT_color_buffer_half_float")||e.has("EXT_color_buffer_float"));return!(b!==Sn&&n.convert(b)!==i.getParameter(i.IMPLEMENTATION_COLOR_READ_TYPE)&&b!==gn&&!A)}function l(b){if(b==="highp"){if(i.getShaderPrecisionFormat(i.VERTEX_SHADER,i.HIGH_FLOAT).precision>0&&i.getShaderPrecisionFormat(i.FRAGMENT_SHADER,i.HIGH_FLOAT).precision>0)return"highp";b="mediump"}return b==="mediump"&&i.getShaderPrecisionFormat(i.VERTEX_SHADER,i.MEDIUM_FLOAT).precision>0&&i.getShaderPrecisionFormat(i.FRAGMENT_SHADER,i.MEDIUM_FLOAT).precision>0?"mediump":"lowp"}let u=t.precision!==void 0?t.precision:"highp";const c=l(u);c!==u&&(console.warn("THREE.WebGLRenderer:",u,"not supported, using",c,"instead."),u=c);const h=t.logarithmicDepthBuffer===!0,d=t.reverseDepthBuffer===!0&&e.has("EXT_clip_control"),m=i.getParameter(i.MAX_TEXTURE_IMAGE_UNITS),_=i.getParameter(i.MAX_VERTEX_TEXTURE_IMAGE_UNITS),M=i.getParameter(i.MAX_TEXTURE_SIZE),p=i.getParameter(i.MAX_CUBE_MAP_TEXTURE_SIZE),f=i.getParameter(i.MAX_VERTEX_ATTRIBS),T=i.getParameter(i.MAX_VERTEX_UNIFORM_VECTORS),w=i.getParameter(i.MAX_VARYING_VECTORS),x=i.getParameter(i.MAX_FRAGMENT_UNIFORM_VECTORS),L=_>0,C=i.getParameter(i.MAX_SAMPLES);return{isWebGL2:!0,getMaxAnisotropy:s,getMaxPrecision:l,textureFormatReadable:o,textureTypeReadable:a,precision:u,logarithmicDepthBuffer:h,reverseDepthBuffer:d,maxTextures:m,maxVertexTextures:_,maxTextureSize:M,maxCubemapSize:p,maxAttributes:f,maxVertexUniforms:T,maxVaryings:w,maxFragmentUniforms:x,vertexTextures:L,maxSamples:C}}function $d(i){const e=this;let t=null,n=0,r=!1,s=!1;const o=new oi,a=new qe,l={value:null,needsUpdate:!1};this.uniform=l,this.numPlanes=0,this.numIntersection=0,this.init=function(h,d){const m=h.length!==0||d||n!==0||r;return r=d,n=h.length,m},this.beginShadows=function(){s=!0,c(null)},this.endShadows=function(){s=!1},this.setGlobalState=function(h,d){t=c(h,d,0)},this.setState=function(h,d,m){const _=h.clippingPlanes,M=h.clipIntersection,p=h.clipShadows,f=i.get(h);if(!r||_===null||_.length===0||s&&!p)s?c(null):u();else{const T=s?0:n,w=T*4;let x=f.clippingState||null;l.value=x,x=c(_,d,w,m);for(let L=0;L!==w;++L)x[L]=t[L];f.clippingState=x,this.numIntersection=M?this.numPlanes:0,this.numPlanes+=T}};function u(){l.value!==t&&(l.value=t,l.needsUpdate=n>0),e.numPlanes=n,e.numIntersection=0}function c(h,d,m,_){const M=h!==null?h.length:0;let p=null;if(M!==0){if(p=l.value,_!==!0||p===null){const f=m+M*4,T=d.matrixWorldInverse;a.getNormalMatrix(T),(p===null||p.length<f)&&(p=new Float32Array(f));for(let w=0,x=m;w!==M;++w,x+=4)o.copy(h[w]).applyMatrix4(T,a),o.normal.toArray(p,x),p[x+3]=o.constant}l.value=p,l.needsUpdate=!0}return e.numPlanes=M,e.numIntersection=0,p}}function jd(i){let e=new WeakMap;function t(o,a){return a===io?o.mapping=ki:a===ro&&(o.mapping=zi),o}function n(o){if(o&&o.isTexture){const a=o.mapping;if(a===io||a===ro)if(e.has(o)){const l=e.get(o).texture;return t(l,o.mapping)}else{const l=o.image;if(l&&l.height>0){const u=new Qu(l.height);return u.fromEquirectangularTexture(i,o),e.set(o,u),o.addEventListener("dispose",r),t(u.texture,o.mapping)}else return null}}return o}function r(o){const a=o.target;a.removeEventListener("dispose",r);const l=e.get(a);l!==void 0&&(e.delete(a),l.dispose())}function s(){e=new WeakMap}return{get:n,dispose:s}}const Ui=4,Ca=[.125,.215,.35,.446,.526,.582],ui=20,ks=new oh,Pa=new ut;let zs=null,Hs=0,Gs=0,Vs=!1;const ai=(1+Math.sqrt(5))/2,Pi=1/ai,La=[new X(-ai,Pi,0),new X(ai,Pi,0),new X(-Pi,0,ai),new X(Pi,0,ai),new X(0,ai,-Pi),new X(0,ai,Pi),new X(-1,1,-1),new X(1,1,-1),new X(-1,1,1),new X(1,1,1)];class Da{constructor(e){this._renderer=e,this._pingPongRenderTarget=null,this._lodMax=0,this._cubeSize=0,this._lodPlanes=[],this._sizeLods=[],this._sigmas=[],this._blurMaterial=null,this._cubemapMaterial=null,this._equirectMaterial=null,this._compileMaterial(this._blurMaterial)}fromScene(e,t=0,n=.1,r=100){zs=this._renderer.getRenderTarget(),Hs=this._renderer.getActiveCubeFace(),Gs=this._renderer.getActiveMipmapLevel(),Vs=this._renderer.xr.enabled,this._renderer.xr.enabled=!1,this._setSize(256);const s=this._allocateTargets();return s.depthBuffer=!0,this._sceneToCubeUV(e,n,r,s),t>0&&this._blur(s,0,0,t),this._applyPMREM(s),this._cleanup(s),s}fromEquirectangular(e,t=null){return this._fromTexture(e,t)}fromCubemap(e,t=null){return this._fromTexture(e,t)}compileCubemapShader(){this._cubemapMaterial===null&&(this._cubemapMaterial=Fa(),this._compileMaterial(this._cubemapMaterial))}compileEquirectangularShader(){this._equirectMaterial===null&&(this._equirectMaterial=Ua(),this._compileMaterial(this._equirectMaterial))}dispose(){this._dispose(),this._cubemapMaterial!==null&&this._cubemapMaterial.dispose(),this._equirectMaterial!==null&&this._equirectMaterial.dispose()}_setSize(e){this._lodMax=Math.floor(Math.log2(e)),this._cubeSize=Math.pow(2,this._lodMax)}_dispose(){this._blurMaterial!==null&&this._blurMaterial.dispose(),this._pingPongRenderTarget!==null&&this._pingPongRenderTarget.dispose();for(let e=0;e<this._lodPlanes.length;e++)this._lodPlanes[e].dispose()}_cleanup(e){this._renderer.setRenderTarget(zs,Hs,Gs),this._renderer.xr.enabled=Vs,e.scissorTest=!1,zr(e,0,0,e.width,e.height)}_fromTexture(e,t){e.mapping===ki||e.mapping===zi?this._setSize(e.image.length===0?16:e.image[0].width||e.image[0].image.width):this._setSize(e.image.width/4),zs=this._renderer.getRenderTarget(),Hs=this._renderer.getActiveCubeFace(),Gs=this._renderer.getActiveMipmapLevel(),Vs=this._renderer.xr.enabled,this._renderer.xr.enabled=!1;const n=t||this._allocateTargets();return this._textureToCubeUV(e,n),this._applyPMREM(n),this._cleanup(n),n}_allocateTargets(){const e=3*Math.max(this._cubeSize,112),t=4*this._cubeSize,n={magFilter:cn,minFilter:cn,generateMipmaps:!1,type:mr,format:tn,colorSpace:Vi,depthBuffer:!1},r=Ia(e,t,n);if(this._pingPongRenderTarget===null||this._pingPongRenderTarget.width!==e||this._pingPongRenderTarget.height!==t){this._pingPongRenderTarget!==null&&this._dispose(),this._pingPongRenderTarget=Ia(e,t,n);const{_lodMax:s}=this;({sizeLods:this._sizeLods,lodPlanes:this._lodPlanes,sigmas:this._sigmas}=Zd(s)),this._blurMaterial=Jd(s,e,t)}return r}_compileMaterial(e){const t=new zt(this._lodPlanes[0],e);this._renderer.compile(t,ks)}_sceneToCubeUV(e,t,n,r){const a=new ln(90,1,t,n),l=[1,-1,1,1,1,1],u=[1,1,1,-1,-1,-1],c=this._renderer,h=c.autoClear,d=c.toneMapping;c.getClearColor(Pa),c.toneMapping=Fn,c.autoClear=!1;const m=new Il({name:"PMREM.Background",side:$t,depthWrite:!1,depthTest:!1}),_=new zt(new ft,m);let M=!1;const p=e.background;p?p.isColor&&(m.color.copy(p),e.background=null,M=!0):(m.color.copy(Pa),M=!0);for(let f=0;f<6;f++){const T=f%3;T===0?(a.up.set(0,l[f],0),a.lookAt(u[f],0,0)):T===1?(a.up.set(0,0,l[f]),a.lookAt(0,u[f],0)):(a.up.set(0,l[f],0),a.lookAt(0,0,u[f]));const w=this._cubeSize;zr(r,T*w,f>2?w:0,w,w),c.setRenderTarget(r),M&&c.render(_,a),c.render(e,a)}_.geometry.dispose(),_.material.dispose(),c.toneMapping=d,c.autoClear=h,e.background=p}_textureToCubeUV(e,t){const n=this._renderer,r=e.mapping===ki||e.mapping===zi;r?(this._cubemapMaterial===null&&(this._cubemapMaterial=Fa()),this._cubemapMaterial.uniforms.flipEnvMap.value=e.isRenderTargetTexture===!1?-1:1):this._equirectMaterial===null&&(this._equirectMaterial=Ua());const s=r?this._cubemapMaterial:this._equirectMaterial,o=new zt(this._lodPlanes[0],s),a=s.uniforms;a.envMap.value=e;const l=this._cubeSize;zr(t,0,0,3*l,2*l),n.setRenderTarget(t),n.render(o,ks)}_applyPMREM(e){const t=this._renderer,n=t.autoClear;t.autoClear=!1;const r=this._lodPlanes.length;for(let s=1;s<r;s++){const o=Math.sqrt(this._sigmas[s]*this._sigmas[s]-this._sigmas[s-1]*this._sigmas[s-1]),a=La[(r-s-1)%La.length];this._blur(e,s-1,s,o,a)}t.autoClear=n}_blur(e,t,n,r,s){const o=this._pingPongRenderTarget;this._halfBlur(e,o,t,n,r,"latitudinal",s),this._halfBlur(o,e,n,n,r,"longitudinal",s)}_halfBlur(e,t,n,r,s,o,a){const l=this._renderer,u=this._blurMaterial;o!=="latitudinal"&&o!=="longitudinal"&&console.error("blur direction must be either latitudinal or longitudinal!");const c=3,h=new zt(this._lodPlanes[r],u),d=u.uniforms,m=this._sizeLods[n]-1,_=isFinite(s)?Math.PI/(2*m):2*Math.PI/(2*ui-1),M=s/_,p=isFinite(s)?1+Math.floor(c*M):ui;p>ui&&console.warn(`sigmaRadians, ${s}, is too large and will clip, as it requested ${p} samples when the maximum is set to ${ui}`);const f=[];let T=0;for(let b=0;b<ui;++b){const A=b/M,v=Math.exp(-A*A/2);f.push(v),b===0?T+=v:b<p&&(T+=2*v)}for(let b=0;b<f.length;b++)f[b]=f[b]/T;d.envMap.value=e.texture,d.samples.value=p,d.weights.value=f,d.latitudinal.value=o==="latitudinal",a&&(d.poleAxis.value=a);const{_lodMax:w}=this;d.dTheta.value=_,d.mipInt.value=w-n;const x=this._sizeLods[r],L=3*x*(r>w-Ui?r-w+Ui:0),C=4*(this._cubeSize-x);zr(t,L,C,3*x,2*x),l.setRenderTarget(t),l.render(h,ks)}}function Zd(i){const e=[],t=[],n=[];let r=i;const s=i-Ui+1+Ca.length;for(let o=0;o<s;o++){const a=Math.pow(2,r);t.push(a);let l=1/a;o>i-Ui?l=Ca[o-i+Ui-1]:o===0&&(l=0),n.push(l);const u=1/(a-2),c=-u,h=1+u,d=[c,c,h,c,h,h,c,c,h,h,c,h],m=6,_=6,M=3,p=2,f=1,T=new Float32Array(M*_*m),w=new Float32Array(p*_*m),x=new Float32Array(f*_*m);for(let C=0;C<m;C++){const b=C%3*2/3-1,A=C>2?0:-1,v=[b,A,0,b+2/3,A,0,b+2/3,A+1,0,b,A,0,b+2/3,A+1,0,b,A+1,0];T.set(v,M*_*C),w.set(d,p*_*C);const g=[C,C,C,C,C,C];x.set(g,f*_*C)}const L=new Tt;L.setAttribute("position",new wt(T,M)),L.setAttribute("uv",new wt(w,p)),L.setAttribute("faceIndex",new wt(x,f)),e.push(L),r>Ui&&r--}return{lodPlanes:e,sizeLods:t,sigmas:n}}function Ia(i,e,t){const n=new fi(i,e,t);return n.texture.mapping=ls,n.texture.name="PMREM.cubeUv",n.scissorTest=!0,n}function zr(i,e,t,n,r){i.viewport.set(e,t,n,r),i.scissor.set(e,t,n,r)}function Jd(i,e,t){const n=new Float32Array(ui),r=new X(0,1,0);return new At({name:"SphericalGaussianBlur",defines:{n:ui,CUBEUV_TEXEL_WIDTH:1/e,CUBEUV_TEXEL_HEIGHT:1/t,CUBEUV_MAX_MIP:`${i}.0`},uniforms:{envMap:{value:null},samples:{value:1},weights:{value:n},latitudinal:{value:!1},dTheta:{value:0},mipInt:{value:0},poleAxis:{value:r}},vertexShader:Zo(),fragmentShader:`

			precision mediump float;
			precision mediump int;

			varying vec3 vOutputDirection;

			uniform sampler2D envMap;
			uniform int samples;
			uniform float weights[ n ];
			uniform bool latitudinal;
			uniform float dTheta;
			uniform float mipInt;
			uniform vec3 poleAxis;

			#define ENVMAP_TYPE_CUBE_UV
			#include <cube_uv_reflection_fragment>

			vec3 getSample( float theta, vec3 axis ) {

				float cosTheta = cos( theta );
				// Rodrigues' axis-angle rotation
				vec3 sampleDirection = vOutputDirection * cosTheta
					+ cross( axis, vOutputDirection ) * sin( theta )
					+ axis * dot( axis, vOutputDirection ) * ( 1.0 - cosTheta );

				return bilinearCubeUV( envMap, sampleDirection, mipInt );

			}

			void main() {

				vec3 axis = latitudinal ? poleAxis : cross( poleAxis, vOutputDirection );

				if ( all( equal( axis, vec3( 0.0 ) ) ) ) {

					axis = vec3( vOutputDirection.z, 0.0, - vOutputDirection.x );

				}

				axis = normalize( axis );

				gl_FragColor = vec4( 0.0, 0.0, 0.0, 1.0 );
				gl_FragColor.rgb += weights[ 0 ] * getSample( 0.0, axis );

				for ( int i = 1; i < n; i++ ) {

					if ( i >= samples ) {

						break;

					}

					float theta = dTheta * float( i );
					gl_FragColor.rgb += weights[ i ] * getSample( -1.0 * theta, axis );
					gl_FragColor.rgb += weights[ i ] * getSample( theta, axis );

				}

			}
		`,blending:jn,depthTest:!1,depthWrite:!1})}function Ua(){return new At({name:"EquirectangularToCubeUV",uniforms:{envMap:{value:null}},vertexShader:Zo(),fragmentShader:`

			precision mediump float;
			precision mediump int;

			varying vec3 vOutputDirection;

			uniform sampler2D envMap;

			#include <common>

			void main() {

				vec3 outputDirection = normalize( vOutputDirection );
				vec2 uv = equirectUv( outputDirection );

				gl_FragColor = vec4( texture2D ( envMap, uv ).rgb, 1.0 );

			}
		`,blending:jn,depthTest:!1,depthWrite:!1})}function Fa(){return new At({name:"CubemapToCubeUV",uniforms:{envMap:{value:null},flipEnvMap:{value:-1}},vertexShader:Zo(),fragmentShader:`

			precision mediump float;
			precision mediump int;

			uniform float flipEnvMap;

			varying vec3 vOutputDirection;

			uniform samplerCube envMap;

			void main() {

				gl_FragColor = textureCube( envMap, vec3( flipEnvMap * vOutputDirection.x, vOutputDirection.yz ) );

			}
		`,blending:jn,depthTest:!1,depthWrite:!1})}function Zo(){return`

		precision mediump float;
		precision mediump int;

		attribute float faceIndex;

		varying vec3 vOutputDirection;

		// RH coordinate system; PMREM face-indexing convention
		vec3 getDirection( vec2 uv, float face ) {

			uv = 2.0 * uv - 1.0;

			vec3 direction = vec3( uv, 1.0 );

			if ( face == 0.0 ) {

				direction = direction.zyx; // ( 1, v, u ) pos x

			} else if ( face == 1.0 ) {

				direction = direction.xzy;
				direction.xz *= -1.0; // ( -u, 1, -v ) pos y

			} else if ( face == 2.0 ) {

				direction.x *= -1.0; // ( -u, v, 1 ) pos z

			} else if ( face == 3.0 ) {

				direction = direction.zyx;
				direction.xz *= -1.0; // ( -1, v, -u ) neg x

			} else if ( face == 4.0 ) {

				direction = direction.xzy;
				direction.xy *= -1.0; // ( -u, -1, v ) neg y

			} else if ( face == 5.0 ) {

				direction.z *= -1.0; // ( u, v, -1 ) neg z

			}

			return direction;

		}

		void main() {

			vOutputDirection = getDirection( uv, faceIndex );
			gl_Position = vec4( position, 1.0 );

		}
	`}function Qd(i){let e=new WeakMap,t=null;function n(a){if(a&&a.isTexture){const l=a.mapping,u=l===io||l===ro,c=l===ki||l===zi;if(u||c){let h=e.get(a);const d=h!==void 0?h.texture.pmremVersion:0;if(a.isRenderTargetTexture&&a.pmremVersion!==d)return t===null&&(t=new Da(i)),h=u?t.fromEquirectangular(a,h):t.fromCubemap(a,h),h.texture.pmremVersion=a.pmremVersion,e.set(a,h),h.texture;if(h!==void 0)return h.texture;{const m=a.image;return u&&m&&m.height>0||c&&m&&r(m)?(t===null&&(t=new Da(i)),h=u?t.fromEquirectangular(a):t.fromCubemap(a),h.texture.pmremVersion=a.pmremVersion,e.set(a,h),a.addEventListener("dispose",s),h.texture):null}}}return a}function r(a){let l=0;const u=6;for(let c=0;c<u;c++)a[c]!==void 0&&l++;return l===u}function s(a){const l=a.target;l.removeEventListener("dispose",s);const u=e.get(l);u!==void 0&&(e.delete(l),u.dispose())}function o(){e=new WeakMap,t!==null&&(t.dispose(),t=null)}return{get:n,dispose:o}}function ep(i){const e={};function t(n){if(e[n]!==void 0)return e[n];let r;switch(n){case"WEBGL_depth_texture":r=i.getExtension("WEBGL_depth_texture")||i.getExtension("MOZ_WEBGL_depth_texture")||i.getExtension("WEBKIT_WEBGL_depth_texture");break;case"EXT_texture_filter_anisotropic":r=i.getExtension("EXT_texture_filter_anisotropic")||i.getExtension("MOZ_EXT_texture_filter_anisotropic")||i.getExtension("WEBKIT_EXT_texture_filter_anisotropic");break;case"WEBGL_compressed_texture_s3tc":r=i.getExtension("WEBGL_compressed_texture_s3tc")||i.getExtension("MOZ_WEBGL_compressed_texture_s3tc")||i.getExtension("WEBKIT_WEBGL_compressed_texture_s3tc");break;case"WEBGL_compressed_texture_pvrtc":r=i.getExtension("WEBGL_compressed_texture_pvrtc")||i.getExtension("WEBKIT_WEBGL_compressed_texture_pvrtc");break;default:r=i.getExtension(n)}return e[n]=r,r}return{has:function(n){return t(n)!==null},init:function(){t("EXT_color_buffer_float"),t("WEBGL_clip_cull_distance"),t("OES_texture_float_linear"),t("EXT_color_buffer_half_float"),t("WEBGL_multisampled_render_to_texture"),t("WEBGL_render_shared_exponent")},get:function(n){const r=t(n);return r===null&&Ii("THREE.WebGLRenderer: "+n+" extension not supported."),r}}}function tp(i,e,t,n){const r={},s=new WeakMap;function o(h){const d=h.target;d.index!==null&&e.remove(d.index);for(const _ in d.attributes)e.remove(d.attributes[_]);d.removeEventListener("dispose",o),delete r[d.id];const m=s.get(d);m&&(e.remove(m),s.delete(d)),n.releaseStatesOfGeometry(d),d.isInstancedBufferGeometry===!0&&delete d._maxInstanceCount,t.memory.geometries--}function a(h,d){return r[d.id]===!0||(d.addEventListener("dispose",o),r[d.id]=!0,t.memory.geometries++),d}function l(h){const d=h.attributes;for(const m in d)e.update(d[m],i.ARRAY_BUFFER)}function u(h){const d=[],m=h.index,_=h.attributes.position;let M=0;if(m!==null){const T=m.array;M=m.version;for(let w=0,x=T.length;w<x;w+=3){const L=T[w+0],C=T[w+1],b=T[w+2];d.push(L,C,C,b,b,L)}}else if(_!==void 0){const T=_.array;M=_.version;for(let w=0,x=T.length/3-1;w<x;w+=3){const L=w+0,C=w+1,b=w+2;d.push(L,C,C,b,b,L)}}else return;const p=new(Rl(d)?Fl:Ul)(d,1);p.version=M;const f=s.get(h);f&&e.remove(f),s.set(h,p)}function c(h){const d=s.get(h);if(d){const m=h.index;m!==null&&d.version<m.version&&u(h)}else u(h);return s.get(h)}return{get:a,update:l,getWireframeAttribute:c}}function np(i,e,t){let n;function r(d){n=d}let s,o;function a(d){s=d.type,o=d.bytesPerElement}function l(d,m){i.drawElements(n,m,s,d*o),t.update(m,n,1)}function u(d,m,_){_!==0&&(i.drawElementsInstanced(n,m,s,d*o,_),t.update(m,n,_))}function c(d,m,_){if(_===0)return;e.get("WEBGL_multi_draw").multiDrawElementsWEBGL(n,m,0,s,d,0,_);let p=0;for(let f=0;f<_;f++)p+=m[f];t.update(p,n,1)}function h(d,m,_,M){if(_===0)return;const p=e.get("WEBGL_multi_draw");if(p===null)for(let f=0;f<d.length;f++)u(d[f]/o,m[f],M[f]);else{p.multiDrawElementsInstancedWEBGL(n,m,0,s,d,0,M,0,_);let f=0;for(let T=0;T<_;T++)f+=m[T]*M[T];t.update(f,n,1)}}this.setMode=r,this.setIndex=a,this.render=l,this.renderInstances=u,this.renderMultiDraw=c,this.renderMultiDrawInstances=h}function ip(i){const e={geometries:0,textures:0},t={frame:0,calls:0,triangles:0,points:0,lines:0};function n(s,o,a){switch(t.calls++,o){case i.TRIANGLES:t.triangles+=a*(s/3);break;case i.LINES:t.lines+=a*(s/2);break;case i.LINE_STRIP:t.lines+=a*(s-1);break;case i.LINE_LOOP:t.lines+=a*s;break;case i.POINTS:t.points+=a*s;break;default:console.error("THREE.WebGLInfo: Unknown draw mode:",o);break}}function r(){t.calls=0,t.triangles=0,t.points=0,t.lines=0}return{memory:e,render:t,programs:null,autoReset:!0,reset:r,update:n}}function rp(i,e,t){const n=new WeakMap,r=new St;function s(o,a,l){const u=o.morphTargetInfluences,c=a.morphAttributes.position||a.morphAttributes.normal||a.morphAttributes.color,h=c!==void 0?c.length:0;let d=n.get(a);if(d===void 0||d.count!==h){let v=function(){b.dispose(),n.delete(a),a.removeEventListener("dispose",v)};d!==void 0&&d.texture.dispose();const m=a.morphAttributes.position!==void 0,_=a.morphAttributes.normal!==void 0,M=a.morphAttributes.color!==void 0,p=a.morphAttributes.position||[],f=a.morphAttributes.normal||[],T=a.morphAttributes.color||[];let w=0;m===!0&&(w=1),_===!0&&(w=2),M===!0&&(w=3);let x=a.attributes.position.count*w,L=1;x>e.maxTextureSize&&(L=Math.ceil(x/e.maxTextureSize),x=e.maxTextureSize);const C=new Float32Array(x*L*4*h),b=new Pl(C,x,L,h);b.type=gn,b.needsUpdate=!0;const A=w*4;for(let g=0;g<h;g++){const y=p[g],P=f[g],U=T[g],B=x*L*4*g;for(let V=0;V<y.count;V++){const W=V*A;m===!0&&(r.fromBufferAttribute(y,V),C[B+W+0]=r.x,C[B+W+1]=r.y,C[B+W+2]=r.z,C[B+W+3]=0),_===!0&&(r.fromBufferAttribute(P,V),C[B+W+4]=r.x,C[B+W+5]=r.y,C[B+W+6]=r.z,C[B+W+7]=0),M===!0&&(r.fromBufferAttribute(U,V),C[B+W+8]=r.x,C[B+W+9]=r.y,C[B+W+10]=r.z,C[B+W+11]=U.itemSize===4?r.w:1)}}d={count:h,texture:b,size:new it(x,L)},n.set(a,d),a.addEventListener("dispose",v)}if(o.isInstancedMesh===!0&&o.morphTexture!==null)l.getUniforms().setValue(i,"morphTexture",o.morphTexture,t);else{let m=0;for(let M=0;M<u.length;M++)m+=u[M];const _=a.morphTargetsRelative?1:1-m;l.getUniforms().setValue(i,"morphTargetBaseInfluence",_),l.getUniforms().setValue(i,"morphTargetInfluences",u)}l.getUniforms().setValue(i,"morphTargetsTexture",d.texture,t),l.getUniforms().setValue(i,"morphTargetsTextureSize",d.size)}return{update:s}}function sp(i,e,t,n){let r=new WeakMap;function s(l){const u=n.render.frame,c=l.geometry,h=e.get(l,c);if(r.get(h)!==u&&(e.update(h),r.set(h,u)),l.isInstancedMesh&&(l.hasEventListener("dispose",a)===!1&&l.addEventListener("dispose",a),r.get(l)!==u&&(t.update(l.instanceMatrix,i.ARRAY_BUFFER),l.instanceColor!==null&&t.update(l.instanceColor,i.ARRAY_BUFFER),r.set(l,u))),l.isSkinnedMesh){const d=l.skeleton;r.get(d)!==u&&(d.update(),r.set(d,u))}return h}function o(){r=new WeakMap}function a(l){const u=l.target;u.removeEventListener("dispose",a),t.remove(u.instanceMatrix),u.instanceColor!==null&&t.remove(u.instanceColor)}return{update:s,dispose:o}}const Gl=new Gt,Na=new zl(1,1),Vl=new Pl,Wl=new Nu,Xl=new Bl,Oa=[],Ba=[],ka=new Float32Array(16),za=new Float32Array(9),Ha=new Float32Array(4);function $i(i,e,t){const n=i[0];if(n<=0||n>0)return i;const r=e*t;let s=Oa[r];if(s===void 0&&(s=new Float32Array(r),Oa[r]=s),e!==0){n.toArray(s,0);for(let o=1,a=0;o!==e;++o)a+=t,i[o].toArray(s,a)}return s}function Rt(i,e){if(i.length!==e.length)return!1;for(let t=0,n=i.length;t<n;t++)if(i[t]!==e[t])return!1;return!0}function Ct(i,e){for(let t=0,n=e.length;t<n;t++)i[t]=e[t]}function hs(i,e){let t=Ba[e];t===void 0&&(t=new Int32Array(e),Ba[e]=t);for(let n=0;n!==e;++n)t[n]=i.allocateTextureUnit();return t}function op(i,e){const t=this.cache;t[0]!==e&&(i.uniform1f(this.addr,e),t[0]=e)}function ap(i,e){const t=this.cache;if(e.x!==void 0)(t[0]!==e.x||t[1]!==e.y)&&(i.uniform2f(this.addr,e.x,e.y),t[0]=e.x,t[1]=e.y);else{if(Rt(t,e))return;i.uniform2fv(this.addr,e),Ct(t,e)}}function lp(i,e){const t=this.cache;if(e.x!==void 0)(t[0]!==e.x||t[1]!==e.y||t[2]!==e.z)&&(i.uniform3f(this.addr,e.x,e.y,e.z),t[0]=e.x,t[1]=e.y,t[2]=e.z);else if(e.r!==void 0)(t[0]!==e.r||t[1]!==e.g||t[2]!==e.b)&&(i.uniform3f(this.addr,e.r,e.g,e.b),t[0]=e.r,t[1]=e.g,t[2]=e.b);else{if(Rt(t,e))return;i.uniform3fv(this.addr,e),Ct(t,e)}}function cp(i,e){const t=this.cache;if(e.x!==void 0)(t[0]!==e.x||t[1]!==e.y||t[2]!==e.z||t[3]!==e.w)&&(i.uniform4f(this.addr,e.x,e.y,e.z,e.w),t[0]=e.x,t[1]=e.y,t[2]=e.z,t[3]=e.w);else{if(Rt(t,e))return;i.uniform4fv(this.addr,e),Ct(t,e)}}function up(i,e){const t=this.cache,n=e.elements;if(n===void 0){if(Rt(t,e))return;i.uniformMatrix2fv(this.addr,!1,e),Ct(t,e)}else{if(Rt(t,n))return;Ha.set(n),i.uniformMatrix2fv(this.addr,!1,Ha),Ct(t,n)}}function hp(i,e){const t=this.cache,n=e.elements;if(n===void 0){if(Rt(t,e))return;i.uniformMatrix3fv(this.addr,!1,e),Ct(t,e)}else{if(Rt(t,n))return;za.set(n),i.uniformMatrix3fv(this.addr,!1,za),Ct(t,n)}}function fp(i,e){const t=this.cache,n=e.elements;if(n===void 0){if(Rt(t,e))return;i.uniformMatrix4fv(this.addr,!1,e),Ct(t,e)}else{if(Rt(t,n))return;ka.set(n),i.uniformMatrix4fv(this.addr,!1,ka),Ct(t,n)}}function dp(i,e){const t=this.cache;t[0]!==e&&(i.uniform1i(this.addr,e),t[0]=e)}function pp(i,e){const t=this.cache;if(e.x!==void 0)(t[0]!==e.x||t[1]!==e.y)&&(i.uniform2i(this.addr,e.x,e.y),t[0]=e.x,t[1]=e.y);else{if(Rt(t,e))return;i.uniform2iv(this.addr,e),Ct(t,e)}}function mp(i,e){const t=this.cache;if(e.x!==void 0)(t[0]!==e.x||t[1]!==e.y||t[2]!==e.z)&&(i.uniform3i(this.addr,e.x,e.y,e.z),t[0]=e.x,t[1]=e.y,t[2]=e.z);else{if(Rt(t,e))return;i.uniform3iv(this.addr,e),Ct(t,e)}}function gp(i,e){const t=this.cache;if(e.x!==void 0)(t[0]!==e.x||t[1]!==e.y||t[2]!==e.z||t[3]!==e.w)&&(i.uniform4i(this.addr,e.x,e.y,e.z,e.w),t[0]=e.x,t[1]=e.y,t[2]=e.z,t[3]=e.w);else{if(Rt(t,e))return;i.uniform4iv(this.addr,e),Ct(t,e)}}function vp(i,e){const t=this.cache;t[0]!==e&&(i.uniform1ui(this.addr,e),t[0]=e)}function _p(i,e){const t=this.cache;if(e.x!==void 0)(t[0]!==e.x||t[1]!==e.y)&&(i.uniform2ui(this.addr,e.x,e.y),t[0]=e.x,t[1]=e.y);else{if(Rt(t,e))return;i.uniform2uiv(this.addr,e),Ct(t,e)}}function xp(i,e){const t=this.cache;if(e.x!==void 0)(t[0]!==e.x||t[1]!==e.y||t[2]!==e.z)&&(i.uniform3ui(this.addr,e.x,e.y,e.z),t[0]=e.x,t[1]=e.y,t[2]=e.z);else{if(Rt(t,e))return;i.uniform3uiv(this.addr,e),Ct(t,e)}}function Mp(i,e){const t=this.cache;if(e.x!==void 0)(t[0]!==e.x||t[1]!==e.y||t[2]!==e.z||t[3]!==e.w)&&(i.uniform4ui(this.addr,e.x,e.y,e.z,e.w),t[0]=e.x,t[1]=e.y,t[2]=e.z,t[3]=e.w);else{if(Rt(t,e))return;i.uniform4uiv(this.addr,e),Ct(t,e)}}function Sp(i,e,t){const n=this.cache,r=t.allocateTextureUnit();n[0]!==r&&(i.uniform1i(this.addr,r),n[0]=r);let s;this.type===i.SAMPLER_2D_SHADOW?(Na.compareFunction=Al,s=Na):s=Gl,t.setTexture2D(e||s,r)}function yp(i,e,t){const n=this.cache,r=t.allocateTextureUnit();n[0]!==r&&(i.uniform1i(this.addr,r),n[0]=r),t.setTexture3D(e||Wl,r)}function Ep(i,e,t){const n=this.cache,r=t.allocateTextureUnit();n[0]!==r&&(i.uniform1i(this.addr,r),n[0]=r),t.setTextureCube(e||Xl,r)}function wp(i,e,t){const n=this.cache,r=t.allocateTextureUnit();n[0]!==r&&(i.uniform1i(this.addr,r),n[0]=r),t.setTexture2DArray(e||Vl,r)}function Tp(i){switch(i){case 5126:return op;case 35664:return ap;case 35665:return lp;case 35666:return cp;case 35674:return up;case 35675:return hp;case 35676:return fp;case 5124:case 35670:return dp;case 35667:case 35671:return pp;case 35668:case 35672:return mp;case 35669:case 35673:return gp;case 5125:return vp;case 36294:return _p;case 36295:return xp;case 36296:return Mp;case 35678:case 36198:case 36298:case 36306:case 35682:return Sp;case 35679:case 36299:case 36307:return yp;case 35680:case 36300:case 36308:case 36293:return Ep;case 36289:case 36303:case 36311:case 36292:return wp}}function bp(i,e){i.uniform1fv(this.addr,e)}function Ap(i,e){const t=$i(e,this.size,2);i.uniform2fv(this.addr,t)}function Rp(i,e){const t=$i(e,this.size,3);i.uniform3fv(this.addr,t)}function Cp(i,e){const t=$i(e,this.size,4);i.uniform4fv(this.addr,t)}function Pp(i,e){const t=$i(e,this.size,4);i.uniformMatrix2fv(this.addr,!1,t)}function Lp(i,e){const t=$i(e,this.size,9);i.uniformMatrix3fv(this.addr,!1,t)}function Dp(i,e){const t=$i(e,this.size,16);i.uniformMatrix4fv(this.addr,!1,t)}function Ip(i,e){i.uniform1iv(this.addr,e)}function Up(i,e){i.uniform2iv(this.addr,e)}function Fp(i,e){i.uniform3iv(this.addr,e)}function Np(i,e){i.uniform4iv(this.addr,e)}function Op(i,e){i.uniform1uiv(this.addr,e)}function Bp(i,e){i.uniform2uiv(this.addr,e)}function kp(i,e){i.uniform3uiv(this.addr,e)}function zp(i,e){i.uniform4uiv(this.addr,e)}function Hp(i,e,t){const n=this.cache,r=e.length,s=hs(t,r);Rt(n,s)||(i.uniform1iv(this.addr,s),Ct(n,s));for(let o=0;o!==r;++o)t.setTexture2D(e[o]||Gl,s[o])}function Gp(i,e,t){const n=this.cache,r=e.length,s=hs(t,r);Rt(n,s)||(i.uniform1iv(this.addr,s),Ct(n,s));for(let o=0;o!==r;++o)t.setTexture3D(e[o]||Wl,s[o])}function Vp(i,e,t){const n=this.cache,r=e.length,s=hs(t,r);Rt(n,s)||(i.uniform1iv(this.addr,s),Ct(n,s));for(let o=0;o!==r;++o)t.setTextureCube(e[o]||Xl,s[o])}function Wp(i,e,t){const n=this.cache,r=e.length,s=hs(t,r);Rt(n,s)||(i.uniform1iv(this.addr,s),Ct(n,s));for(let o=0;o!==r;++o)t.setTexture2DArray(e[o]||Vl,s[o])}function Xp(i){switch(i){case 5126:return bp;case 35664:return Ap;case 35665:return Rp;case 35666:return Cp;case 35674:return Pp;case 35675:return Lp;case 35676:return Dp;case 5124:case 35670:return Ip;case 35667:case 35671:return Up;case 35668:case 35672:return Fp;case 35669:case 35673:return Np;case 5125:return Op;case 36294:return Bp;case 36295:return kp;case 36296:return zp;case 35678:case 36198:case 36298:case 36306:case 35682:return Hp;case 35679:case 36299:case 36307:return Gp;case 35680:case 36300:case 36308:case 36293:return Vp;case 36289:case 36303:case 36311:case 36292:return Wp}}class qp{constructor(e,t,n){this.id=e,this.addr=n,this.cache=[],this.type=t.type,this.setValue=Tp(t.type)}}class Yp{constructor(e,t,n){this.id=e,this.addr=n,this.cache=[],this.type=t.type,this.size=t.size,this.setValue=Xp(t.type)}}class Kp{constructor(e){this.id=e,this.seq=[],this.map={}}setValue(e,t,n){const r=this.seq;for(let s=0,o=r.length;s!==o;++s){const a=r[s];a.setValue(e,t[a.id],n)}}}const Ws=/(\w+)(\])?(\[|\.)?/g;function Ga(i,e){i.seq.push(e),i.map[e.id]=e}function $p(i,e,t){const n=i.name,r=n.length;for(Ws.lastIndex=0;;){const s=Ws.exec(n),o=Ws.lastIndex;let a=s[1];const l=s[2]==="]",u=s[3];if(l&&(a=a|0),u===void 0||u==="["&&o+2===r){Ga(t,u===void 0?new qp(a,i,e):new Yp(a,i,e));break}else{let h=t.map[a];h===void 0&&(h=new Kp(a),Ga(t,h)),t=h}}}class es{constructor(e,t){this.seq=[],this.map={};const n=e.getProgramParameter(t,e.ACTIVE_UNIFORMS);for(let r=0;r<n;++r){const s=e.getActiveUniform(t,r),o=e.getUniformLocation(t,s.name);$p(s,o,this)}}setValue(e,t,n,r){const s=this.map[t];s!==void 0&&s.setValue(e,n,r)}setOptional(e,t,n){const r=t[n];r!==void 0&&this.setValue(e,n,r)}static upload(e,t,n,r){for(let s=0,o=t.length;s!==o;++s){const a=t[s],l=n[a.id];l.needsUpdate!==!1&&a.setValue(e,l.value,r)}}static seqWithValue(e,t){const n=[];for(let r=0,s=e.length;r!==s;++r){const o=e[r];o.id in t&&n.push(o)}return n}}function Va(i,e,t){const n=i.createShader(e);return i.shaderSource(n,t),i.compileShader(n),n}const jp=37297;let Zp=0;function Jp(i,e){const t=i.split(`
`),n=[],r=Math.max(e-6,0),s=Math.min(e+6,t.length);for(let o=r;o<s;o++){const a=o+1;n.push(`${a===e?">":" "} ${a}: ${t[o]}`)}return n.join(`
`)}const Wa=new qe;function Qp(i){nt._getMatrix(Wa,nt.workingColorSpace,i);const e=`mat3( ${Wa.elements.map(t=>t.toFixed(4))} )`;switch(nt.getTransfer(i)){case rs:return[e,"LinearTransferOETF"];case ht:return[e,"sRGBTransferOETF"];default:return console.warn("THREE.WebGLProgram: Unsupported color space: ",i),[e,"LinearTransferOETF"]}}function Xa(i,e,t){const n=i.getShaderParameter(e,i.COMPILE_STATUS),r=i.getShaderInfoLog(e).trim();if(n&&r==="")return"";const s=/ERROR: 0:(\d+)/.exec(r);if(s){const o=parseInt(s[1]);return t.toUpperCase()+`

`+r+`

`+Jp(i.getShaderSource(e),o)}else return r}function em(i,e){const t=Qp(e);return[`vec4 ${i}( vec4 value ) {`,`	return ${t[1]}( vec4( value.rgb * ${t[0]}, value.a ) );`,"}"].join(`
`)}function tm(i,e){let t;switch(e){case au:t="Linear";break;case lu:t="Reinhard";break;case cu:t="Cineon";break;case uu:t="ACESFilmic";break;case fu:t="AgX";break;case du:t="Neutral";break;case hu:t="Custom";break;default:console.warn("THREE.WebGLProgram: Unsupported toneMapping:",e),t="Linear"}return"vec3 "+i+"( vec3 color ) { return "+t+"ToneMapping( color ); }"}const Hr=new X;function nm(){nt.getLuminanceCoefficients(Hr);const i=Hr.x.toFixed(4),e=Hr.y.toFixed(4),t=Hr.z.toFixed(4);return["float luminance( const in vec3 rgb ) {",`	const vec3 weights = vec3( ${i}, ${e}, ${t} );`,"	return dot( weights, rgb );","}"].join(`
`)}function im(i){return[i.extensionClipCullDistance?"#extension GL_ANGLE_clip_cull_distance : require":"",i.extensionMultiDraw?"#extension GL_ANGLE_multi_draw : require":""].filter(ur).join(`
`)}function rm(i){const e=[];for(const t in i){const n=i[t];n!==!1&&e.push("#define "+t+" "+n)}return e.join(`
`)}function sm(i,e){const t={},n=i.getProgramParameter(e,i.ACTIVE_ATTRIBUTES);for(let r=0;r<n;r++){const s=i.getActiveAttrib(e,r),o=s.name;let a=1;s.type===i.FLOAT_MAT2&&(a=2),s.type===i.FLOAT_MAT3&&(a=3),s.type===i.FLOAT_MAT4&&(a=4),t[o]={type:s.type,location:i.getAttribLocation(e,o),locationSize:a}}return t}function ur(i){return i!==""}function qa(i,e){const t=e.numSpotLightShadows+e.numSpotLightMaps-e.numSpotLightShadowsWithMaps;return i.replace(/NUM_DIR_LIGHTS/g,e.numDirLights).replace(/NUM_SPOT_LIGHTS/g,e.numSpotLights).replace(/NUM_SPOT_LIGHT_MAPS/g,e.numSpotLightMaps).replace(/NUM_SPOT_LIGHT_COORDS/g,t).replace(/NUM_RECT_AREA_LIGHTS/g,e.numRectAreaLights).replace(/NUM_POINT_LIGHTS/g,e.numPointLights).replace(/NUM_HEMI_LIGHTS/g,e.numHemiLights).replace(/NUM_DIR_LIGHT_SHADOWS/g,e.numDirLightShadows).replace(/NUM_SPOT_LIGHT_SHADOWS_WITH_MAPS/g,e.numSpotLightShadowsWithMaps).replace(/NUM_SPOT_LIGHT_SHADOWS/g,e.numSpotLightShadows).replace(/NUM_POINT_LIGHT_SHADOWS/g,e.numPointLightShadows)}function Ya(i,e){return i.replace(/NUM_CLIPPING_PLANES/g,e.numClippingPlanes).replace(/UNION_CLIPPING_PLANES/g,e.numClippingPlanes-e.numClipIntersection)}const om=/^[ \t]*#include +<([\w\d./]+)>/gm;function Fo(i){return i.replace(om,lm)}const am=new Map;function lm(i,e){let t=$e[e];if(t===void 0){const n=am.get(e);if(n!==void 0)t=$e[n],console.warn('THREE.WebGLRenderer: Shader chunk "%s" has been deprecated. Use "%s" instead.',e,n);else throw new Error("Can not resolve #include <"+e+">")}return Fo(t)}const cm=/#pragma unroll_loop_start\s+for\s*\(\s*int\s+i\s*=\s*(\d+)\s*;\s*i\s*<\s*(\d+)\s*;\s*i\s*\+\+\s*\)\s*{([\s\S]+?)}\s+#pragma unroll_loop_end/g;function Ka(i){return i.replace(cm,um)}function um(i,e,t,n){let r="";for(let s=parseInt(e);s<parseInt(t);s++)r+=n.replace(/\[\s*i\s*\]/g,"[ "+s+" ]").replace(/UNROLLED_LOOP_INDEX/g,s);return r}function $a(i){let e=`precision ${i.precision} float;
	precision ${i.precision} int;
	precision ${i.precision} sampler2D;
	precision ${i.precision} samplerCube;
	precision ${i.precision} sampler3D;
	precision ${i.precision} sampler2DArray;
	precision ${i.precision} sampler2DShadow;
	precision ${i.precision} samplerCubeShadow;
	precision ${i.precision} sampler2DArrayShadow;
	precision ${i.precision} isampler2D;
	precision ${i.precision} isampler3D;
	precision ${i.precision} isamplerCube;
	precision ${i.precision} isampler2DArray;
	precision ${i.precision} usampler2D;
	precision ${i.precision} usampler3D;
	precision ${i.precision} usamplerCube;
	precision ${i.precision} usampler2DArray;
	`;return i.precision==="highp"?e+=`
#define HIGH_PRECISION`:i.precision==="mediump"?e+=`
#define MEDIUM_PRECISION`:i.precision==="lowp"&&(e+=`
#define LOW_PRECISION`),e}function hm(i){let e="SHADOWMAP_TYPE_BASIC";return i.shadowMapType===ml?e="SHADOWMAP_TYPE_PCF":i.shadowMapType===zc?e="SHADOWMAP_TYPE_PCF_SOFT":i.shadowMapType===Dn&&(e="SHADOWMAP_TYPE_VSM"),e}function fm(i){let e="ENVMAP_TYPE_CUBE";if(i.envMap)switch(i.envMapMode){case ki:case zi:e="ENVMAP_TYPE_CUBE";break;case ls:e="ENVMAP_TYPE_CUBE_UV";break}return e}function dm(i){let e="ENVMAP_MODE_REFLECTION";if(i.envMap)switch(i.envMapMode){case zi:e="ENVMAP_MODE_REFRACTION";break}return e}function pm(i){let e="ENVMAP_BLENDING_NONE";if(i.envMap)switch(i.combine){case gl:e="ENVMAP_BLENDING_MULTIPLY";break;case su:e="ENVMAP_BLENDING_MIX";break;case ou:e="ENVMAP_BLENDING_ADD";break}return e}function mm(i){const e=i.envMapCubeUVHeight;if(e===null)return null;const t=Math.log2(e)-2,n=1/e;return{texelWidth:1/(3*Math.max(Math.pow(2,t),7*16)),texelHeight:n,maxMip:t}}function gm(i,e,t,n){const r=i.getContext(),s=t.defines;let o=t.vertexShader,a=t.fragmentShader;const l=hm(t),u=fm(t),c=dm(t),h=pm(t),d=mm(t),m=im(t),_=rm(s),M=r.createProgram();let p,f,T=t.glslVersion?"#version "+t.glslVersion+`
`:"";t.isRawShaderMaterial?(p=["#define SHADER_TYPE "+t.shaderType,"#define SHADER_NAME "+t.shaderName,_].filter(ur).join(`
`),p.length>0&&(p+=`
`),f=["#define SHADER_TYPE "+t.shaderType,"#define SHADER_NAME "+t.shaderName,_].filter(ur).join(`
`),f.length>0&&(f+=`
`)):(p=[$a(t),"#define SHADER_TYPE "+t.shaderType,"#define SHADER_NAME "+t.shaderName,_,t.extensionClipCullDistance?"#define USE_CLIP_DISTANCE":"",t.batching?"#define USE_BATCHING":"",t.batchingColor?"#define USE_BATCHING_COLOR":"",t.instancing?"#define USE_INSTANCING":"",t.instancingColor?"#define USE_INSTANCING_COLOR":"",t.instancingMorph?"#define USE_INSTANCING_MORPH":"",t.useFog&&t.fog?"#define USE_FOG":"",t.useFog&&t.fogExp2?"#define FOG_EXP2":"",t.map?"#define USE_MAP":"",t.envMap?"#define USE_ENVMAP":"",t.envMap?"#define "+c:"",t.lightMap?"#define USE_LIGHTMAP":"",t.aoMap?"#define USE_AOMAP":"",t.bumpMap?"#define USE_BUMPMAP":"",t.normalMap?"#define USE_NORMALMAP":"",t.normalMapObjectSpace?"#define USE_NORMALMAP_OBJECTSPACE":"",t.normalMapTangentSpace?"#define USE_NORMALMAP_TANGENTSPACE":"",t.displacementMap?"#define USE_DISPLACEMENTMAP":"",t.emissiveMap?"#define USE_EMISSIVEMAP":"",t.anisotropy?"#define USE_ANISOTROPY":"",t.anisotropyMap?"#define USE_ANISOTROPYMAP":"",t.clearcoatMap?"#define USE_CLEARCOATMAP":"",t.clearcoatRoughnessMap?"#define USE_CLEARCOAT_ROUGHNESSMAP":"",t.clearcoatNormalMap?"#define USE_CLEARCOAT_NORMALMAP":"",t.iridescenceMap?"#define USE_IRIDESCENCEMAP":"",t.iridescenceThicknessMap?"#define USE_IRIDESCENCE_THICKNESSMAP":"",t.specularMap?"#define USE_SPECULARMAP":"",t.specularColorMap?"#define USE_SPECULAR_COLORMAP":"",t.specularIntensityMap?"#define USE_SPECULAR_INTENSITYMAP":"",t.roughnessMap?"#define USE_ROUGHNESSMAP":"",t.metalnessMap?"#define USE_METALNESSMAP":"",t.alphaMap?"#define USE_ALPHAMAP":"",t.alphaHash?"#define USE_ALPHAHASH":"",t.transmission?"#define USE_TRANSMISSION":"",t.transmissionMap?"#define USE_TRANSMISSIONMAP":"",t.thicknessMap?"#define USE_THICKNESSMAP":"",t.sheenColorMap?"#define USE_SHEEN_COLORMAP":"",t.sheenRoughnessMap?"#define USE_SHEEN_ROUGHNESSMAP":"",t.mapUv?"#define MAP_UV "+t.mapUv:"",t.alphaMapUv?"#define ALPHAMAP_UV "+t.alphaMapUv:"",t.lightMapUv?"#define LIGHTMAP_UV "+t.lightMapUv:"",t.aoMapUv?"#define AOMAP_UV "+t.aoMapUv:"",t.emissiveMapUv?"#define EMISSIVEMAP_UV "+t.emissiveMapUv:"",t.bumpMapUv?"#define BUMPMAP_UV "+t.bumpMapUv:"",t.normalMapUv?"#define NORMALMAP_UV "+t.normalMapUv:"",t.displacementMapUv?"#define DISPLACEMENTMAP_UV "+t.displacementMapUv:"",t.metalnessMapUv?"#define METALNESSMAP_UV "+t.metalnessMapUv:"",t.roughnessMapUv?"#define ROUGHNESSMAP_UV "+t.roughnessMapUv:"",t.anisotropyMapUv?"#define ANISOTROPYMAP_UV "+t.anisotropyMapUv:"",t.clearcoatMapUv?"#define CLEARCOATMAP_UV "+t.clearcoatMapUv:"",t.clearcoatNormalMapUv?"#define CLEARCOAT_NORMALMAP_UV "+t.clearcoatNormalMapUv:"",t.clearcoatRoughnessMapUv?"#define CLEARCOAT_ROUGHNESSMAP_UV "+t.clearcoatRoughnessMapUv:"",t.iridescenceMapUv?"#define IRIDESCENCEMAP_UV "+t.iridescenceMapUv:"",t.iridescenceThicknessMapUv?"#define IRIDESCENCE_THICKNESSMAP_UV "+t.iridescenceThicknessMapUv:"",t.sheenColorMapUv?"#define SHEEN_COLORMAP_UV "+t.sheenColorMapUv:"",t.sheenRoughnessMapUv?"#define SHEEN_ROUGHNESSMAP_UV "+t.sheenRoughnessMapUv:"",t.specularMapUv?"#define SPECULARMAP_UV "+t.specularMapUv:"",t.specularColorMapUv?"#define SPECULAR_COLORMAP_UV "+t.specularColorMapUv:"",t.specularIntensityMapUv?"#define SPECULAR_INTENSITYMAP_UV "+t.specularIntensityMapUv:"",t.transmissionMapUv?"#define TRANSMISSIONMAP_UV "+t.transmissionMapUv:"",t.thicknessMapUv?"#define THICKNESSMAP_UV "+t.thicknessMapUv:"",t.vertexTangents&&t.flatShading===!1?"#define USE_TANGENT":"",t.vertexColors?"#define USE_COLOR":"",t.vertexAlphas?"#define USE_COLOR_ALPHA":"",t.vertexUv1s?"#define USE_UV1":"",t.vertexUv2s?"#define USE_UV2":"",t.vertexUv3s?"#define USE_UV3":"",t.pointsUvs?"#define USE_POINTS_UV":"",t.flatShading?"#define FLAT_SHADED":"",t.skinning?"#define USE_SKINNING":"",t.morphTargets?"#define USE_MORPHTARGETS":"",t.morphNormals&&t.flatShading===!1?"#define USE_MORPHNORMALS":"",t.morphColors?"#define USE_MORPHCOLORS":"",t.morphTargetsCount>0?"#define MORPHTARGETS_TEXTURE_STRIDE "+t.morphTextureStride:"",t.morphTargetsCount>0?"#define MORPHTARGETS_COUNT "+t.morphTargetsCount:"",t.doubleSided?"#define DOUBLE_SIDED":"",t.flipSided?"#define FLIP_SIDED":"",t.shadowMapEnabled?"#define USE_SHADOWMAP":"",t.shadowMapEnabled?"#define "+l:"",t.sizeAttenuation?"#define USE_SIZEATTENUATION":"",t.numLightProbes>0?"#define USE_LIGHT_PROBES":"",t.logarithmicDepthBuffer?"#define USE_LOGDEPTHBUF":"",t.reverseDepthBuffer?"#define USE_REVERSEDEPTHBUF":"","uniform mat4 modelMatrix;","uniform mat4 modelViewMatrix;","uniform mat4 projectionMatrix;","uniform mat4 viewMatrix;","uniform mat3 normalMatrix;","uniform vec3 cameraPosition;","uniform bool isOrthographic;","#ifdef USE_INSTANCING","	attribute mat4 instanceMatrix;","#endif","#ifdef USE_INSTANCING_COLOR","	attribute vec3 instanceColor;","#endif","#ifdef USE_INSTANCING_MORPH","	uniform sampler2D morphTexture;","#endif","attribute vec3 position;","attribute vec3 normal;","attribute vec2 uv;","#ifdef USE_UV1","	attribute vec2 uv1;","#endif","#ifdef USE_UV2","	attribute vec2 uv2;","#endif","#ifdef USE_UV3","	attribute vec2 uv3;","#endif","#ifdef USE_TANGENT","	attribute vec4 tangent;","#endif","#if defined( USE_COLOR_ALPHA )","	attribute vec4 color;","#elif defined( USE_COLOR )","	attribute vec3 color;","#endif","#ifdef USE_SKINNING","	attribute vec4 skinIndex;","	attribute vec4 skinWeight;","#endif",`
`].filter(ur).join(`
`),f=[$a(t),"#define SHADER_TYPE "+t.shaderType,"#define SHADER_NAME "+t.shaderName,_,t.useFog&&t.fog?"#define USE_FOG":"",t.useFog&&t.fogExp2?"#define FOG_EXP2":"",t.alphaToCoverage?"#define ALPHA_TO_COVERAGE":"",t.map?"#define USE_MAP":"",t.matcap?"#define USE_MATCAP":"",t.envMap?"#define USE_ENVMAP":"",t.envMap?"#define "+u:"",t.envMap?"#define "+c:"",t.envMap?"#define "+h:"",d?"#define CUBEUV_TEXEL_WIDTH "+d.texelWidth:"",d?"#define CUBEUV_TEXEL_HEIGHT "+d.texelHeight:"",d?"#define CUBEUV_MAX_MIP "+d.maxMip+".0":"",t.lightMap?"#define USE_LIGHTMAP":"",t.aoMap?"#define USE_AOMAP":"",t.bumpMap?"#define USE_BUMPMAP":"",t.normalMap?"#define USE_NORMALMAP":"",t.normalMapObjectSpace?"#define USE_NORMALMAP_OBJECTSPACE":"",t.normalMapTangentSpace?"#define USE_NORMALMAP_TANGENTSPACE":"",t.emissiveMap?"#define USE_EMISSIVEMAP":"",t.anisotropy?"#define USE_ANISOTROPY":"",t.anisotropyMap?"#define USE_ANISOTROPYMAP":"",t.clearcoat?"#define USE_CLEARCOAT":"",t.clearcoatMap?"#define USE_CLEARCOATMAP":"",t.clearcoatRoughnessMap?"#define USE_CLEARCOAT_ROUGHNESSMAP":"",t.clearcoatNormalMap?"#define USE_CLEARCOAT_NORMALMAP":"",t.dispersion?"#define USE_DISPERSION":"",t.iridescence?"#define USE_IRIDESCENCE":"",t.iridescenceMap?"#define USE_IRIDESCENCEMAP":"",t.iridescenceThicknessMap?"#define USE_IRIDESCENCE_THICKNESSMAP":"",t.specularMap?"#define USE_SPECULARMAP":"",t.specularColorMap?"#define USE_SPECULAR_COLORMAP":"",t.specularIntensityMap?"#define USE_SPECULAR_INTENSITYMAP":"",t.roughnessMap?"#define USE_ROUGHNESSMAP":"",t.metalnessMap?"#define USE_METALNESSMAP":"",t.alphaMap?"#define USE_ALPHAMAP":"",t.alphaTest?"#define USE_ALPHATEST":"",t.alphaHash?"#define USE_ALPHAHASH":"",t.sheen?"#define USE_SHEEN":"",t.sheenColorMap?"#define USE_SHEEN_COLORMAP":"",t.sheenRoughnessMap?"#define USE_SHEEN_ROUGHNESSMAP":"",t.transmission?"#define USE_TRANSMISSION":"",t.transmissionMap?"#define USE_TRANSMISSIONMAP":"",t.thicknessMap?"#define USE_THICKNESSMAP":"",t.vertexTangents&&t.flatShading===!1?"#define USE_TANGENT":"",t.vertexColors||t.instancingColor||t.batchingColor?"#define USE_COLOR":"",t.vertexAlphas?"#define USE_COLOR_ALPHA":"",t.vertexUv1s?"#define USE_UV1":"",t.vertexUv2s?"#define USE_UV2":"",t.vertexUv3s?"#define USE_UV3":"",t.pointsUvs?"#define USE_POINTS_UV":"",t.gradientMap?"#define USE_GRADIENTMAP":"",t.flatShading?"#define FLAT_SHADED":"",t.doubleSided?"#define DOUBLE_SIDED":"",t.flipSided?"#define FLIP_SIDED":"",t.shadowMapEnabled?"#define USE_SHADOWMAP":"",t.shadowMapEnabled?"#define "+l:"",t.premultipliedAlpha?"#define PREMULTIPLIED_ALPHA":"",t.numLightProbes>0?"#define USE_LIGHT_PROBES":"",t.decodeVideoTexture?"#define DECODE_VIDEO_TEXTURE":"",t.decodeVideoTextureEmissive?"#define DECODE_VIDEO_TEXTURE_EMISSIVE":"",t.logarithmicDepthBuffer?"#define USE_LOGDEPTHBUF":"",t.reverseDepthBuffer?"#define USE_REVERSEDEPTHBUF":"","uniform mat4 viewMatrix;","uniform vec3 cameraPosition;","uniform bool isOrthographic;",t.toneMapping!==Fn?"#define TONE_MAPPING":"",t.toneMapping!==Fn?$e.tonemapping_pars_fragment:"",t.toneMapping!==Fn?tm("toneMapping",t.toneMapping):"",t.dithering?"#define DITHERING":"",t.opaque?"#define OPAQUE":"",$e.colorspace_pars_fragment,em("linearToOutputTexel",t.outputColorSpace),nm(),t.useDepthPacking?"#define DEPTH_PACKING "+t.depthPacking:"",`
`].filter(ur).join(`
`)),o=Fo(o),o=qa(o,t),o=Ya(o,t),a=Fo(a),a=qa(a,t),a=Ya(a,t),o=Ka(o),a=Ka(a),t.isRawShaderMaterial!==!0&&(T=`#version 300 es
`,p=[m,"#define attribute in","#define varying out","#define texture2D texture"].join(`
`)+`
`+p,f=["#define varying in",t.glslVersion===la?"":"layout(location = 0) out highp vec4 pc_fragColor;",t.glslVersion===la?"":"#define gl_FragColor pc_fragColor","#define gl_FragDepthEXT gl_FragDepth","#define texture2D texture","#define textureCube texture","#define texture2DProj textureProj","#define texture2DLodEXT textureLod","#define texture2DProjLodEXT textureProjLod","#define textureCubeLodEXT textureLod","#define texture2DGradEXT textureGrad","#define texture2DProjGradEXT textureProjGrad","#define textureCubeGradEXT textureGrad"].join(`
`)+`
`+f);const w=T+p+o,x=T+f+a,L=Va(r,r.VERTEX_SHADER,w),C=Va(r,r.FRAGMENT_SHADER,x);r.attachShader(M,L),r.attachShader(M,C),t.index0AttributeName!==void 0?r.bindAttribLocation(M,0,t.index0AttributeName):t.morphTargets===!0&&r.bindAttribLocation(M,0,"position"),r.linkProgram(M);function b(y){if(i.debug.checkShaderErrors){const P=r.getProgramInfoLog(M).trim(),U=r.getShaderInfoLog(L).trim(),B=r.getShaderInfoLog(C).trim();let V=!0,W=!0;if(r.getProgramParameter(M,r.LINK_STATUS)===!1)if(V=!1,typeof i.debug.onShaderError=="function")i.debug.onShaderError(r,M,L,C);else{const oe=Xa(r,L,"vertex"),D=Xa(r,C,"fragment");console.error("THREE.WebGLProgram: Shader Error "+r.getError()+" - VALIDATE_STATUS "+r.getProgramParameter(M,r.VALIDATE_STATUS)+`

Material Name: `+y.name+`
Material Type: `+y.type+`

Program Info Log: `+P+`
`+oe+`
`+D)}else P!==""?console.warn("THREE.WebGLProgram: Program Info Log:",P):(U===""||B==="")&&(W=!1);W&&(y.diagnostics={runnable:V,programLog:P,vertexShader:{log:U,prefix:p},fragmentShader:{log:B,prefix:f}})}r.deleteShader(L),r.deleteShader(C),A=new es(r,M),v=sm(r,M)}let A;this.getUniforms=function(){return A===void 0&&b(this),A};let v;this.getAttributes=function(){return v===void 0&&b(this),v};let g=t.rendererExtensionParallelShaderCompile===!1;return this.isReady=function(){return g===!1&&(g=r.getProgramParameter(M,jp)),g},this.destroy=function(){n.releaseStatesOfProgram(this),r.deleteProgram(M),this.program=void 0},this.type=t.shaderType,this.name=t.shaderName,this.id=Zp++,this.cacheKey=e,this.usedTimes=1,this.program=M,this.vertexShader=L,this.fragmentShader=C,this}let vm=0;class _m{constructor(){this.shaderCache=new Map,this.materialCache=new Map}update(e){const t=e.vertexShader,n=e.fragmentShader,r=this._getShaderStage(t),s=this._getShaderStage(n),o=this._getShaderCacheForMaterial(e);return o.has(r)===!1&&(o.add(r),r.usedTimes++),o.has(s)===!1&&(o.add(s),s.usedTimes++),this}remove(e){const t=this.materialCache.get(e);for(const n of t)n.usedTimes--,n.usedTimes===0&&this.shaderCache.delete(n.code);return this.materialCache.delete(e),this}getVertexShaderID(e){return this._getShaderStage(e.vertexShader).id}getFragmentShaderID(e){return this._getShaderStage(e.fragmentShader).id}dispose(){this.shaderCache.clear(),this.materialCache.clear()}_getShaderCacheForMaterial(e){const t=this.materialCache;let n=t.get(e);return n===void 0&&(n=new Set,t.set(e,n)),n}_getShaderStage(e){const t=this.shaderCache;let n=t.get(e);return n===void 0&&(n=new xm(e),t.set(e,n)),n}}class xm{constructor(e){this.id=vm++,this.code=e,this.usedTimes=0}}function Mm(i,e,t,n,r,s,o){const a=new Ll,l=new _m,u=new Set,c=[],h=r.logarithmicDepthBuffer,d=r.vertexTextures;let m=r.precision;const _={MeshDepthMaterial:"depth",MeshDistanceMaterial:"distanceRGBA",MeshNormalMaterial:"normal",MeshBasicMaterial:"basic",MeshLambertMaterial:"lambert",MeshPhongMaterial:"phong",MeshToonMaterial:"toon",MeshStandardMaterial:"physical",MeshPhysicalMaterial:"physical",MeshMatcapMaterial:"matcap",LineBasicMaterial:"basic",LineDashedMaterial:"dashed",PointsMaterial:"points",ShadowMaterial:"shadow",SpriteMaterial:"sprite"};function M(v){return u.add(v),v===0?"uv":`uv${v}`}function p(v,g,y,P,U){const B=P.fog,V=U.geometry,W=v.isMeshStandardMaterial?P.environment:null,oe=(v.isMeshStandardMaterial?t:e).get(v.envMap||W),D=oe&&oe.mapping===ls?oe.image.height:null,N=_[v.type];v.precision!==null&&(m=r.getMaxPrecision(v.precision),m!==v.precision&&console.warn("THREE.WebGLProgram.getParameters:",v.precision,"not supported, using",m,"instead."));const $=V.morphAttributes.position||V.morphAttributes.normal||V.morphAttributes.color,Z=$!==void 0?$.length:0;let G=0;V.morphAttributes.position!==void 0&&(G=1),V.morphAttributes.normal!==void 0&&(G=2),V.morphAttributes.color!==void 0&&(G=3);let ne,F,j,le;if(N){const et=_n[N];ne=et.vertexShader,F=et.fragmentShader}else ne=v.vertexShader,F=v.fragmentShader,l.update(v),j=l.getVertexShaderID(v),le=l.getFragmentShaderID(v);const ce=i.getRenderTarget(),pe=i.state.buffers.depth.getReversed(),ye=U.isInstancedMesh===!0,Q=U.isBatchedMesh===!0,Ne=!!v.map,Re=!!v.matcap,te=!!oe,I=!!v.aoMap,fe=!!v.lightMap,be=!!v.bumpMap,_e=!!v.normalMap,xe=!!v.displacementMap,Me=!!v.emissiveMap,ae=!!v.metalnessMap,R=!!v.roughnessMap,S=v.anisotropy>0,H=v.clearcoat>0,ie=v.dispersion>0,re=v.iridescence>0,ee=v.sheen>0,Ie=v.transmission>0,de=S&&!!v.anisotropyMap,me=H&&!!v.clearcoatMap,Ve=H&&!!v.clearcoatNormalMap,ue=H&&!!v.clearcoatRoughnessMap,Ae=re&&!!v.iridescenceMap,Le=re&&!!v.iridescenceThicknessMap,De=ee&&!!v.sheenColorMap,Ee=ee&&!!v.sheenRoughnessMap,Ke=!!v.specularMap,We=!!v.specularColorMap,ct=!!v.specularIntensityMap,O=Ie&&!!v.transmissionMap,ge=Ie&&!!v.thicknessMap,J=!!v.gradientMap,se=!!v.alphaMap,we=v.alphaTest>0,Se=!!v.alphaHash,He=!!v.extensions;let pt=Fn;v.toneMapped&&(ce===null||ce.isXRRenderTarget===!0)&&(pt=i.toneMapping);const bt={shaderID:N,shaderType:v.type,shaderName:v.name,vertexShader:ne,fragmentShader:F,defines:v.defines,customVertexShaderID:j,customFragmentShaderID:le,isRawShaderMaterial:v.isRawShaderMaterial===!0,glslVersion:v.glslVersion,precision:m,batching:Q,batchingColor:Q&&U._colorsTexture!==null,instancing:ye,instancingColor:ye&&U.instanceColor!==null,instancingMorph:ye&&U.morphTexture!==null,supportsVertexTextures:d,outputColorSpace:ce===null?i.outputColorSpace:ce.isXRRenderTarget===!0?ce.texture.colorSpace:Vi,alphaToCoverage:!!v.alphaToCoverage,map:Ne,matcap:Re,envMap:te,envMapMode:te&&oe.mapping,envMapCubeUVHeight:D,aoMap:I,lightMap:fe,bumpMap:be,normalMap:_e,displacementMap:d&&xe,emissiveMap:Me,normalMapObjectSpace:_e&&v.normalMapType===_u,normalMapTangentSpace:_e&&v.normalMapType===vu,metalnessMap:ae,roughnessMap:R,anisotropy:S,anisotropyMap:de,clearcoat:H,clearcoatMap:me,clearcoatNormalMap:Ve,clearcoatRoughnessMap:ue,dispersion:ie,iridescence:re,iridescenceMap:Ae,iridescenceThicknessMap:Le,sheen:ee,sheenColorMap:De,sheenRoughnessMap:Ee,specularMap:Ke,specularColorMap:We,specularIntensityMap:ct,transmission:Ie,transmissionMap:O,thicknessMap:ge,gradientMap:J,opaque:v.transparent===!1&&v.blending===Fi&&v.alphaToCoverage===!1,alphaMap:se,alphaTest:we,alphaHash:Se,combine:v.combine,mapUv:Ne&&M(v.map.channel),aoMapUv:I&&M(v.aoMap.channel),lightMapUv:fe&&M(v.lightMap.channel),bumpMapUv:be&&M(v.bumpMap.channel),normalMapUv:_e&&M(v.normalMap.channel),displacementMapUv:xe&&M(v.displacementMap.channel),emissiveMapUv:Me&&M(v.emissiveMap.channel),metalnessMapUv:ae&&M(v.metalnessMap.channel),roughnessMapUv:R&&M(v.roughnessMap.channel),anisotropyMapUv:de&&M(v.anisotropyMap.channel),clearcoatMapUv:me&&M(v.clearcoatMap.channel),clearcoatNormalMapUv:Ve&&M(v.clearcoatNormalMap.channel),clearcoatRoughnessMapUv:ue&&M(v.clearcoatRoughnessMap.channel),iridescenceMapUv:Ae&&M(v.iridescenceMap.channel),iridescenceThicknessMapUv:Le&&M(v.iridescenceThicknessMap.channel),sheenColorMapUv:De&&M(v.sheenColorMap.channel),sheenRoughnessMapUv:Ee&&M(v.sheenRoughnessMap.channel),specularMapUv:Ke&&M(v.specularMap.channel),specularColorMapUv:We&&M(v.specularColorMap.channel),specularIntensityMapUv:ct&&M(v.specularIntensityMap.channel),transmissionMapUv:O&&M(v.transmissionMap.channel),thicknessMapUv:ge&&M(v.thicknessMap.channel),alphaMapUv:se&&M(v.alphaMap.channel),vertexTangents:!!V.attributes.tangent&&(_e||S),vertexColors:v.vertexColors,vertexAlphas:v.vertexColors===!0&&!!V.attributes.color&&V.attributes.color.itemSize===4,pointsUvs:U.isPoints===!0&&!!V.attributes.uv&&(Ne||se),fog:!!B,useFog:v.fog===!0,fogExp2:!!B&&B.isFogExp2,flatShading:v.flatShading===!0,sizeAttenuation:v.sizeAttenuation===!0,logarithmicDepthBuffer:h,reverseDepthBuffer:pe,skinning:U.isSkinnedMesh===!0,morphTargets:V.morphAttributes.position!==void 0,morphNormals:V.morphAttributes.normal!==void 0,morphColors:V.morphAttributes.color!==void 0,morphTargetsCount:Z,morphTextureStride:G,numDirLights:g.directional.length,numPointLights:g.point.length,numSpotLights:g.spot.length,numSpotLightMaps:g.spotLightMap.length,numRectAreaLights:g.rectArea.length,numHemiLights:g.hemi.length,numDirLightShadows:g.directionalShadowMap.length,numPointLightShadows:g.pointShadowMap.length,numSpotLightShadows:g.spotShadowMap.length,numSpotLightShadowsWithMaps:g.numSpotLightShadowsWithMaps,numLightProbes:g.numLightProbes,numClippingPlanes:o.numPlanes,numClipIntersection:o.numIntersection,dithering:v.dithering,shadowMapEnabled:i.shadowMap.enabled&&y.length>0,shadowMapType:i.shadowMap.type,toneMapping:pt,decodeVideoTexture:Ne&&v.map.isVideoTexture===!0&&nt.getTransfer(v.map.colorSpace)===ht,decodeVideoTextureEmissive:Me&&v.emissiveMap.isVideoTexture===!0&&nt.getTransfer(v.emissiveMap.colorSpace)===ht,premultipliedAlpha:v.premultipliedAlpha,doubleSided:v.side===pn,flipSided:v.side===$t,useDepthPacking:v.depthPacking>=0,depthPacking:v.depthPacking||0,index0AttributeName:v.index0AttributeName,extensionClipCullDistance:He&&v.extensions.clipCullDistance===!0&&n.has("WEBGL_clip_cull_distance"),extensionMultiDraw:(He&&v.extensions.multiDraw===!0||Q)&&n.has("WEBGL_multi_draw"),rendererExtensionParallelShaderCompile:n.has("KHR_parallel_shader_compile"),customProgramCacheKey:v.customProgramCacheKey()};return bt.vertexUv1s=u.has(1),bt.vertexUv2s=u.has(2),bt.vertexUv3s=u.has(3),u.clear(),bt}function f(v){const g=[];if(v.shaderID?g.push(v.shaderID):(g.push(v.customVertexShaderID),g.push(v.customFragmentShaderID)),v.defines!==void 0)for(const y in v.defines)g.push(y),g.push(v.defines[y]);return v.isRawShaderMaterial===!1&&(T(g,v),w(g,v),g.push(i.outputColorSpace)),g.push(v.customProgramCacheKey),g.join()}function T(v,g){v.push(g.precision),v.push(g.outputColorSpace),v.push(g.envMapMode),v.push(g.envMapCubeUVHeight),v.push(g.mapUv),v.push(g.alphaMapUv),v.push(g.lightMapUv),v.push(g.aoMapUv),v.push(g.bumpMapUv),v.push(g.normalMapUv),v.push(g.displacementMapUv),v.push(g.emissiveMapUv),v.push(g.metalnessMapUv),v.push(g.roughnessMapUv),v.push(g.anisotropyMapUv),v.push(g.clearcoatMapUv),v.push(g.clearcoatNormalMapUv),v.push(g.clearcoatRoughnessMapUv),v.push(g.iridescenceMapUv),v.push(g.iridescenceThicknessMapUv),v.push(g.sheenColorMapUv),v.push(g.sheenRoughnessMapUv),v.push(g.specularMapUv),v.push(g.specularColorMapUv),v.push(g.specularIntensityMapUv),v.push(g.transmissionMapUv),v.push(g.thicknessMapUv),v.push(g.combine),v.push(g.fogExp2),v.push(g.sizeAttenuation),v.push(g.morphTargetsCount),v.push(g.morphAttributeCount),v.push(g.numDirLights),v.push(g.numPointLights),v.push(g.numSpotLights),v.push(g.numSpotLightMaps),v.push(g.numHemiLights),v.push(g.numRectAreaLights),v.push(g.numDirLightShadows),v.push(g.numPointLightShadows),v.push(g.numSpotLightShadows),v.push(g.numSpotLightShadowsWithMaps),v.push(g.numLightProbes),v.push(g.shadowMapType),v.push(g.toneMapping),v.push(g.numClippingPlanes),v.push(g.numClipIntersection),v.push(g.depthPacking)}function w(v,g){a.disableAll(),g.supportsVertexTextures&&a.enable(0),g.instancing&&a.enable(1),g.instancingColor&&a.enable(2),g.instancingMorph&&a.enable(3),g.matcap&&a.enable(4),g.envMap&&a.enable(5),g.normalMapObjectSpace&&a.enable(6),g.normalMapTangentSpace&&a.enable(7),g.clearcoat&&a.enable(8),g.iridescence&&a.enable(9),g.alphaTest&&a.enable(10),g.vertexColors&&a.enable(11),g.vertexAlphas&&a.enable(12),g.vertexUv1s&&a.enable(13),g.vertexUv2s&&a.enable(14),g.vertexUv3s&&a.enable(15),g.vertexTangents&&a.enable(16),g.anisotropy&&a.enable(17),g.alphaHash&&a.enable(18),g.batching&&a.enable(19),g.dispersion&&a.enable(20),g.batchingColor&&a.enable(21),v.push(a.mask),a.disableAll(),g.fog&&a.enable(0),g.useFog&&a.enable(1),g.flatShading&&a.enable(2),g.logarithmicDepthBuffer&&a.enable(3),g.reverseDepthBuffer&&a.enable(4),g.skinning&&a.enable(5),g.morphTargets&&a.enable(6),g.morphNormals&&a.enable(7),g.morphColors&&a.enable(8),g.premultipliedAlpha&&a.enable(9),g.shadowMapEnabled&&a.enable(10),g.doubleSided&&a.enable(11),g.flipSided&&a.enable(12),g.useDepthPacking&&a.enable(13),g.dithering&&a.enable(14),g.transmission&&a.enable(15),g.sheen&&a.enable(16),g.opaque&&a.enable(17),g.pointsUvs&&a.enable(18),g.decodeVideoTexture&&a.enable(19),g.decodeVideoTextureEmissive&&a.enable(20),g.alphaToCoverage&&a.enable(21),v.push(a.mask)}function x(v){const g=_[v.type];let y;if(g){const P=_n[g];y=$u.clone(P.uniforms)}else y=v.uniforms;return y}function L(v,g){let y;for(let P=0,U=c.length;P<U;P++){const B=c[P];if(B.cacheKey===g){y=B,++y.usedTimes;break}}return y===void 0&&(y=new gm(i,g,v,s),c.push(y)),y}function C(v){if(--v.usedTimes===0){const g=c.indexOf(v);c[g]=c[c.length-1],c.pop(),v.destroy()}}function b(v){l.remove(v)}function A(){l.dispose()}return{getParameters:p,getProgramCacheKey:f,getUniforms:x,acquireProgram:L,releaseProgram:C,releaseShaderCache:b,programs:c,dispose:A}}function Sm(){let i=new WeakMap;function e(o){return i.has(o)}function t(o){let a=i.get(o);return a===void 0&&(a={},i.set(o,a)),a}function n(o){i.delete(o)}function r(o,a,l){i.get(o)[a]=l}function s(){i=new WeakMap}return{has:e,get:t,remove:n,update:r,dispose:s}}function ym(i,e){return i.groupOrder!==e.groupOrder?i.groupOrder-e.groupOrder:i.renderOrder!==e.renderOrder?i.renderOrder-e.renderOrder:i.material.id!==e.material.id?i.material.id-e.material.id:i.z!==e.z?i.z-e.z:i.id-e.id}function ja(i,e){return i.groupOrder!==e.groupOrder?i.groupOrder-e.groupOrder:i.renderOrder!==e.renderOrder?i.renderOrder-e.renderOrder:i.z!==e.z?e.z-i.z:i.id-e.id}function Za(){const i=[];let e=0;const t=[],n=[],r=[];function s(){e=0,t.length=0,n.length=0,r.length=0}function o(h,d,m,_,M,p){let f=i[e];return f===void 0?(f={id:h.id,object:h,geometry:d,material:m,groupOrder:_,renderOrder:h.renderOrder,z:M,group:p},i[e]=f):(f.id=h.id,f.object=h,f.geometry=d,f.material=m,f.groupOrder=_,f.renderOrder=h.renderOrder,f.z=M,f.group=p),e++,f}function a(h,d,m,_,M,p){const f=o(h,d,m,_,M,p);m.transmission>0?n.push(f):m.transparent===!0?r.push(f):t.push(f)}function l(h,d,m,_,M,p){const f=o(h,d,m,_,M,p);m.transmission>0?n.unshift(f):m.transparent===!0?r.unshift(f):t.unshift(f)}function u(h,d){t.length>1&&t.sort(h||ym),n.length>1&&n.sort(d||ja),r.length>1&&r.sort(d||ja)}function c(){for(let h=e,d=i.length;h<d;h++){const m=i[h];if(m.id===null)break;m.id=null,m.object=null,m.geometry=null,m.material=null,m.group=null}}return{opaque:t,transmissive:n,transparent:r,init:s,push:a,unshift:l,finish:c,sort:u}}function Em(){let i=new WeakMap;function e(n,r){const s=i.get(n);let o;return s===void 0?(o=new Za,i.set(n,[o])):r>=s.length?(o=new Za,s.push(o)):o=s[r],o}function t(){i=new WeakMap}return{get:e,dispose:t}}function wm(){const i={};return{get:function(e){if(i[e.id]!==void 0)return i[e.id];let t;switch(e.type){case"DirectionalLight":t={direction:new X,color:new ut};break;case"SpotLight":t={position:new X,direction:new X,color:new ut,distance:0,coneCos:0,penumbraCos:0,decay:0};break;case"PointLight":t={position:new X,color:new ut,distance:0,decay:0};break;case"HemisphereLight":t={direction:new X,skyColor:new ut,groundColor:new ut};break;case"RectAreaLight":t={color:new ut,position:new X,halfWidth:new X,halfHeight:new X};break}return i[e.id]=t,t}}}function Tm(){const i={};return{get:function(e){if(i[e.id]!==void 0)return i[e.id];let t;switch(e.type){case"DirectionalLight":t={shadowIntensity:1,shadowBias:0,shadowNormalBias:0,shadowRadius:1,shadowMapSize:new it};break;case"SpotLight":t={shadowIntensity:1,shadowBias:0,shadowNormalBias:0,shadowRadius:1,shadowMapSize:new it};break;case"PointLight":t={shadowIntensity:1,shadowBias:0,shadowNormalBias:0,shadowRadius:1,shadowMapSize:new it,shadowCameraNear:1,shadowCameraFar:1e3};break}return i[e.id]=t,t}}}let bm=0;function Am(i,e){return(e.castShadow?2:0)-(i.castShadow?2:0)+(e.map?1:0)-(i.map?1:0)}function Rm(i){const e=new wm,t=Tm(),n={version:0,hash:{directionalLength:-1,pointLength:-1,spotLength:-1,rectAreaLength:-1,hemiLength:-1,numDirectionalShadows:-1,numPointShadows:-1,numSpotShadows:-1,numSpotMaps:-1,numLightProbes:-1},ambient:[0,0,0],probe:[],directional:[],directionalShadow:[],directionalShadowMap:[],directionalShadowMatrix:[],spot:[],spotLightMap:[],spotShadow:[],spotShadowMap:[],spotLightMatrix:[],rectArea:[],rectAreaLTC1:null,rectAreaLTC2:null,point:[],pointShadow:[],pointShadowMap:[],pointShadowMatrix:[],hemi:[],numSpotLightShadowsWithMaps:0,numLightProbes:0};for(let u=0;u<9;u++)n.probe.push(new X);const r=new X,s=new je,o=new je;function a(u){let c=0,h=0,d=0;for(let v=0;v<9;v++)n.probe[v].set(0,0,0);let m=0,_=0,M=0,p=0,f=0,T=0,w=0,x=0,L=0,C=0,b=0;u.sort(Am);for(let v=0,g=u.length;v<g;v++){const y=u[v],P=y.color,U=y.intensity,B=y.distance,V=y.shadow&&y.shadow.map?y.shadow.map.texture:null;if(y.isAmbientLight)c+=P.r*U,h+=P.g*U,d+=P.b*U;else if(y.isLightProbe){for(let W=0;W<9;W++)n.probe[W].addScaledVector(y.sh.coefficients[W],U);b++}else if(y.isDirectionalLight){const W=e.get(y);if(W.color.copy(y.color).multiplyScalar(y.intensity),y.castShadow){const oe=y.shadow,D=t.get(y);D.shadowIntensity=oe.intensity,D.shadowBias=oe.bias,D.shadowNormalBias=oe.normalBias,D.shadowRadius=oe.radius,D.shadowMapSize=oe.mapSize,n.directionalShadow[m]=D,n.directionalShadowMap[m]=V,n.directionalShadowMatrix[m]=y.shadow.matrix,T++}n.directional[m]=W,m++}else if(y.isSpotLight){const W=e.get(y);W.position.setFromMatrixPosition(y.matrixWorld),W.color.copy(P).multiplyScalar(U),W.distance=B,W.coneCos=Math.cos(y.angle),W.penumbraCos=Math.cos(y.angle*(1-y.penumbra)),W.decay=y.decay,n.spot[M]=W;const oe=y.shadow;if(y.map&&(n.spotLightMap[L]=y.map,L++,oe.updateMatrices(y),y.castShadow&&C++),n.spotLightMatrix[M]=oe.matrix,y.castShadow){const D=t.get(y);D.shadowIntensity=oe.intensity,D.shadowBias=oe.bias,D.shadowNormalBias=oe.normalBias,D.shadowRadius=oe.radius,D.shadowMapSize=oe.mapSize,n.spotShadow[M]=D,n.spotShadowMap[M]=V,x++}M++}else if(y.isRectAreaLight){const W=e.get(y);W.color.copy(P).multiplyScalar(U),W.halfWidth.set(y.width*.5,0,0),W.halfHeight.set(0,y.height*.5,0),n.rectArea[p]=W,p++}else if(y.isPointLight){const W=e.get(y);if(W.color.copy(y.color).multiplyScalar(y.intensity),W.distance=y.distance,W.decay=y.decay,y.castShadow){const oe=y.shadow,D=t.get(y);D.shadowIntensity=oe.intensity,D.shadowBias=oe.bias,D.shadowNormalBias=oe.normalBias,D.shadowRadius=oe.radius,D.shadowMapSize=oe.mapSize,D.shadowCameraNear=oe.camera.near,D.shadowCameraFar=oe.camera.far,n.pointShadow[_]=D,n.pointShadowMap[_]=V,n.pointShadowMatrix[_]=y.shadow.matrix,w++}n.point[_]=W,_++}else if(y.isHemisphereLight){const W=e.get(y);W.skyColor.copy(y.color).multiplyScalar(U),W.groundColor.copy(y.groundColor).multiplyScalar(U),n.hemi[f]=W,f++}}p>0&&(i.has("OES_texture_float_linear")===!0?(n.rectAreaLTC1=ve.LTC_FLOAT_1,n.rectAreaLTC2=ve.LTC_FLOAT_2):(n.rectAreaLTC1=ve.LTC_HALF_1,n.rectAreaLTC2=ve.LTC_HALF_2)),n.ambient[0]=c,n.ambient[1]=h,n.ambient[2]=d;const A=n.hash;(A.directionalLength!==m||A.pointLength!==_||A.spotLength!==M||A.rectAreaLength!==p||A.hemiLength!==f||A.numDirectionalShadows!==T||A.numPointShadows!==w||A.numSpotShadows!==x||A.numSpotMaps!==L||A.numLightProbes!==b)&&(n.directional.length=m,n.spot.length=M,n.rectArea.length=p,n.point.length=_,n.hemi.length=f,n.directionalShadow.length=T,n.directionalShadowMap.length=T,n.pointShadow.length=w,n.pointShadowMap.length=w,n.spotShadow.length=x,n.spotShadowMap.length=x,n.directionalShadowMatrix.length=T,n.pointShadowMatrix.length=w,n.spotLightMatrix.length=x+L-C,n.spotLightMap.length=L,n.numSpotLightShadowsWithMaps=C,n.numLightProbes=b,A.directionalLength=m,A.pointLength=_,A.spotLength=M,A.rectAreaLength=p,A.hemiLength=f,A.numDirectionalShadows=T,A.numPointShadows=w,A.numSpotShadows=x,A.numSpotMaps=L,A.numLightProbes=b,n.version=bm++)}function l(u,c){let h=0,d=0,m=0,_=0,M=0;const p=c.matrixWorldInverse;for(let f=0,T=u.length;f<T;f++){const w=u[f];if(w.isDirectionalLight){const x=n.directional[h];x.direction.setFromMatrixPosition(w.matrixWorld),r.setFromMatrixPosition(w.target.matrixWorld),x.direction.sub(r),x.direction.transformDirection(p),h++}else if(w.isSpotLight){const x=n.spot[m];x.position.setFromMatrixPosition(w.matrixWorld),x.position.applyMatrix4(p),x.direction.setFromMatrixPosition(w.matrixWorld),r.setFromMatrixPosition(w.target.matrixWorld),x.direction.sub(r),x.direction.transformDirection(p),m++}else if(w.isRectAreaLight){const x=n.rectArea[_];x.position.setFromMatrixPosition(w.matrixWorld),x.position.applyMatrix4(p),o.identity(),s.copy(w.matrixWorld),s.premultiply(p),o.extractRotation(s),x.halfWidth.set(w.width*.5,0,0),x.halfHeight.set(0,w.height*.5,0),x.halfWidth.applyMatrix4(o),x.halfHeight.applyMatrix4(o),_++}else if(w.isPointLight){const x=n.point[d];x.position.setFromMatrixPosition(w.matrixWorld),x.position.applyMatrix4(p),d++}else if(w.isHemisphereLight){const x=n.hemi[M];x.direction.setFromMatrixPosition(w.matrixWorld),x.direction.transformDirection(p),M++}}}return{setup:a,setupView:l,state:n}}function Ja(i){const e=new Rm(i),t=[],n=[];function r(c){u.camera=c,t.length=0,n.length=0}function s(c){t.push(c)}function o(c){n.push(c)}function a(){e.setup(t)}function l(c){e.setupView(t,c)}const u={lightsArray:t,shadowsArray:n,camera:null,lights:e,transmissionRenderTarget:{}};return{init:r,state:u,setupLights:a,setupLightsView:l,pushLight:s,pushShadow:o}}function Cm(i){let e=new WeakMap;function t(r,s=0){const o=e.get(r);let a;return o===void 0?(a=new Ja(i),e.set(r,[a])):s>=o.length?(a=new Ja(i),o.push(a)):a=o[s],a}function n(){e=new WeakMap}return{get:t,dispose:n}}const Pm=`void main() {
	gl_Position = vec4( position, 1.0 );
}`,Lm=`uniform sampler2D shadow_pass;
uniform vec2 resolution;
uniform float radius;
#include <packing>
void main() {
	const float samples = float( VSM_SAMPLES );
	float mean = 0.0;
	float squared_mean = 0.0;
	float uvStride = samples <= 1.0 ? 0.0 : 2.0 / ( samples - 1.0 );
	float uvStart = samples <= 1.0 ? 0.0 : - 1.0;
	for ( float i = 0.0; i < samples; i ++ ) {
		float uvOffset = uvStart + i * uvStride;
		#ifdef HORIZONTAL_PASS
			vec2 distribution = unpackRGBATo2Half( texture2D( shadow_pass, ( gl_FragCoord.xy + vec2( uvOffset, 0.0 ) * radius ) / resolution ) );
			mean += distribution.x;
			squared_mean += distribution.y * distribution.y + distribution.x * distribution.x;
		#else
			float depth = unpackRGBAToDepth( texture2D( shadow_pass, ( gl_FragCoord.xy + vec2( 0.0, uvOffset ) * radius ) / resolution ) );
			mean += depth;
			squared_mean += depth * depth;
		#endif
	}
	mean = mean / samples;
	squared_mean = squared_mean / samples;
	float std_dev = sqrt( squared_mean - mean * mean );
	gl_FragColor = pack2HalfToRGBA( vec2( mean, std_dev ) );
}`;function Dm(i,e,t){let n=new kl;const r=new it,s=new it,o=new St,a=new rh({depthPacking:gu}),l=new sh,u={},c=t.maxTextureSize,h={[On]:$t,[$t]:On,[pn]:pn},d=new At({defines:{VSM_SAMPLES:8},uniforms:{shadow_pass:{value:null},resolution:{value:new it},radius:{value:4}},vertexShader:Pm,fragmentShader:Lm}),m=d.clone();m.defines.HORIZONTAL_PASS=1;const _=new Tt;_.setAttribute("position",new wt(new Float32Array([-1,-1,.5,3,-1,.5,-1,3,.5]),3));const M=new zt(_,d),p=this;this.enabled=!1,this.autoUpdate=!0,this.needsUpdate=!1,this.type=ml;let f=this.type;this.render=function(C,b,A){if(p.enabled===!1||p.autoUpdate===!1&&p.needsUpdate===!1||C.length===0)return;const v=i.getRenderTarget(),g=i.getActiveCubeFace(),y=i.getActiveMipmapLevel(),P=i.state;P.setBlending(jn),P.buffers.color.setClear(1,1,1,1),P.buffers.depth.setTest(!0),P.setScissorTest(!1);const U=f!==Dn&&this.type===Dn,B=f===Dn&&this.type!==Dn;for(let V=0,W=C.length;V<W;V++){const oe=C[V],D=oe.shadow;if(D===void 0){console.warn("THREE.WebGLShadowMap:",oe,"has no shadow.");continue}if(D.autoUpdate===!1&&D.needsUpdate===!1)continue;r.copy(D.mapSize);const N=D.getFrameExtents();if(r.multiply(N),s.copy(D.mapSize),(r.x>c||r.y>c)&&(r.x>c&&(s.x=Math.floor(c/N.x),r.x=s.x*N.x,D.mapSize.x=s.x),r.y>c&&(s.y=Math.floor(c/N.y),r.y=s.y*N.y,D.mapSize.y=s.y)),D.map===null||U===!0||B===!0){const Z=this.type!==Dn?{minFilter:Dt,magFilter:Dt}:{};D.map!==null&&D.map.dispose(),D.map=new fi(r.x,r.y,Z),D.map.texture.name=oe.name+".shadowMap",D.camera.updateProjectionMatrix()}i.setRenderTarget(D.map),i.clear();const $=D.getViewportCount();for(let Z=0;Z<$;Z++){const G=D.getViewport(Z);o.set(s.x*G.x,s.y*G.y,s.x*G.z,s.y*G.w),P.viewport(o),D.updateMatrices(oe,Z),n=D.getFrustum(),x(b,A,D.camera,oe,this.type)}D.isPointLightShadow!==!0&&this.type===Dn&&T(D,A),D.needsUpdate=!1}f=this.type,p.needsUpdate=!1,i.setRenderTarget(v,g,y)};function T(C,b){const A=e.update(M);d.defines.VSM_SAMPLES!==C.blurSamples&&(d.defines.VSM_SAMPLES=C.blurSamples,m.defines.VSM_SAMPLES=C.blurSamples,d.needsUpdate=!0,m.needsUpdate=!0),C.mapPass===null&&(C.mapPass=new fi(r.x,r.y)),d.uniforms.shadow_pass.value=C.map.texture,d.uniforms.resolution.value=C.mapSize,d.uniforms.radius.value=C.radius,i.setRenderTarget(C.mapPass),i.clear(),i.renderBufferDirect(b,null,A,d,M,null),m.uniforms.shadow_pass.value=C.mapPass.texture,m.uniforms.resolution.value=C.mapSize,m.uniforms.radius.value=C.radius,i.setRenderTarget(C.map),i.clear(),i.renderBufferDirect(b,null,A,m,M,null)}function w(C,b,A,v){let g=null;const y=A.isPointLight===!0?C.customDistanceMaterial:C.customDepthMaterial;if(y!==void 0)g=y;else if(g=A.isPointLight===!0?l:a,i.localClippingEnabled&&b.clipShadows===!0&&Array.isArray(b.clippingPlanes)&&b.clippingPlanes.length!==0||b.displacementMap&&b.displacementScale!==0||b.alphaMap&&b.alphaTest>0||b.map&&b.alphaTest>0){const P=g.uuid,U=b.uuid;let B=u[P];B===void 0&&(B={},u[P]=B);let V=B[U];V===void 0&&(V=g.clone(),B[U]=V,b.addEventListener("dispose",L)),g=V}if(g.visible=b.visible,g.wireframe=b.wireframe,v===Dn?g.side=b.shadowSide!==null?b.shadowSide:b.side:g.side=b.shadowSide!==null?b.shadowSide:h[b.side],g.alphaMap=b.alphaMap,g.alphaTest=b.alphaTest,g.map=b.map,g.clipShadows=b.clipShadows,g.clippingPlanes=b.clippingPlanes,g.clipIntersection=b.clipIntersection,g.displacementMap=b.displacementMap,g.displacementScale=b.displacementScale,g.displacementBias=b.displacementBias,g.wireframeLinewidth=b.wireframeLinewidth,g.linewidth=b.linewidth,A.isPointLight===!0&&g.isMeshDistanceMaterial===!0){const P=i.properties.get(g);P.light=A}return g}function x(C,b,A,v,g){if(C.visible===!1)return;if(C.layers.test(b.layers)&&(C.isMesh||C.isLine||C.isPoints)&&(C.castShadow||C.receiveShadow&&g===Dn)&&(!C.frustumCulled||n.intersectsObject(C))){C.modelViewMatrix.multiplyMatrices(A.matrixWorldInverse,C.matrixWorld);const U=e.update(C),B=C.material;if(Array.isArray(B)){const V=U.groups;for(let W=0,oe=V.length;W<oe;W++){const D=V[W],N=B[D.materialIndex];if(N&&N.visible){const $=w(C,N,v,g);C.onBeforeShadow(i,C,b,A,U,$,D),i.renderBufferDirect(A,null,U,$,C,D),C.onAfterShadow(i,C,b,A,U,$,D)}}}else if(B.visible){const V=w(C,B,v,g);C.onBeforeShadow(i,C,b,A,U,V,null),i.renderBufferDirect(A,null,U,V,C,null),C.onAfterShadow(i,C,b,A,U,V,null)}}const P=C.children;for(let U=0,B=P.length;U<B;U++)x(P[U],b,A,v,g)}function L(C){C.target.removeEventListener("dispose",L);for(const A in u){const v=u[A],g=C.target.uuid;g in v&&(v[g].dispose(),delete v[g])}}}const Im={[js]:Zs,[Js]:to,[Qs]:no,[Bi]:eo,[Zs]:js,[to]:Js,[no]:Qs,[eo]:Bi};function Um(i,e){function t(){let O=!1;const ge=new St;let J=null;const se=new St(0,0,0,0);return{setMask:function(we){J!==we&&!O&&(i.colorMask(we,we,we,we),J=we)},setLocked:function(we){O=we},setClear:function(we,Se,He,pt,bt){bt===!0&&(we*=pt,Se*=pt,He*=pt),ge.set(we,Se,He,pt),se.equals(ge)===!1&&(i.clearColor(we,Se,He,pt),se.copy(ge))},reset:function(){O=!1,J=null,se.set(-1,0,0,0)}}}function n(){let O=!1,ge=!1,J=null,se=null,we=null;return{setReversed:function(Se){if(ge!==Se){const He=e.get("EXT_clip_control");ge?He.clipControlEXT(He.LOWER_LEFT_EXT,He.ZERO_TO_ONE_EXT):He.clipControlEXT(He.LOWER_LEFT_EXT,He.NEGATIVE_ONE_TO_ONE_EXT);const pt=we;we=null,this.setClear(pt)}ge=Se},getReversed:function(){return ge},setTest:function(Se){Se?ce(i.DEPTH_TEST):pe(i.DEPTH_TEST)},setMask:function(Se){J!==Se&&!O&&(i.depthMask(Se),J=Se)},setFunc:function(Se){if(ge&&(Se=Im[Se]),se!==Se){switch(Se){case js:i.depthFunc(i.NEVER);break;case Zs:i.depthFunc(i.ALWAYS);break;case Js:i.depthFunc(i.LESS);break;case Bi:i.depthFunc(i.LEQUAL);break;case Qs:i.depthFunc(i.EQUAL);break;case eo:i.depthFunc(i.GEQUAL);break;case to:i.depthFunc(i.GREATER);break;case no:i.depthFunc(i.NOTEQUAL);break;default:i.depthFunc(i.LEQUAL)}se=Se}},setLocked:function(Se){O=Se},setClear:function(Se){we!==Se&&(ge&&(Se=1-Se),i.clearDepth(Se),we=Se)},reset:function(){O=!1,J=null,se=null,we=null,ge=!1}}}function r(){let O=!1,ge=null,J=null,se=null,we=null,Se=null,He=null,pt=null,bt=null;return{setTest:function(et){O||(et?ce(i.STENCIL_TEST):pe(i.STENCIL_TEST))},setMask:function(et){ge!==et&&!O&&(i.stencilMask(et),ge=et)},setFunc:function(et,Vt,rn){(J!==et||se!==Vt||we!==rn)&&(i.stencilFunc(et,Vt,rn),J=et,se=Vt,we=rn)},setOp:function(et,Vt,rn){(Se!==et||He!==Vt||pt!==rn)&&(i.stencilOp(et,Vt,rn),Se=et,He=Vt,pt=rn)},setLocked:function(et){O=et},setClear:function(et){bt!==et&&(i.clearStencil(et),bt=et)},reset:function(){O=!1,ge=null,J=null,se=null,we=null,Se=null,He=null,pt=null,bt=null}}}const s=new t,o=new n,a=new r,l=new WeakMap,u=new WeakMap;let c={},h={},d=new WeakMap,m=[],_=null,M=!1,p=null,f=null,T=null,w=null,x=null,L=null,C=null,b=new ut(0,0,0),A=0,v=!1,g=null,y=null,P=null,U=null,B=null;const V=i.getParameter(i.MAX_COMBINED_TEXTURE_IMAGE_UNITS);let W=!1,oe=0;const D=i.getParameter(i.VERSION);D.indexOf("WebGL")!==-1?(oe=parseFloat(/^WebGL (\d)/.exec(D)[1]),W=oe>=1):D.indexOf("OpenGL ES")!==-1&&(oe=parseFloat(/^OpenGL ES (\d)/.exec(D)[1]),W=oe>=2);let N=null,$={};const Z=i.getParameter(i.SCISSOR_BOX),G=i.getParameter(i.VIEWPORT),ne=new St().fromArray(Z),F=new St().fromArray(G);function j(O,ge,J,se){const we=new Uint8Array(4),Se=i.createTexture();i.bindTexture(O,Se),i.texParameteri(O,i.TEXTURE_MIN_FILTER,i.NEAREST),i.texParameteri(O,i.TEXTURE_MAG_FILTER,i.NEAREST);for(let He=0;He<J;He++)O===i.TEXTURE_3D||O===i.TEXTURE_2D_ARRAY?i.texImage3D(ge,0,i.RGBA,1,1,se,0,i.RGBA,i.UNSIGNED_BYTE,we):i.texImage2D(ge+He,0,i.RGBA,1,1,0,i.RGBA,i.UNSIGNED_BYTE,we);return Se}const le={};le[i.TEXTURE_2D]=j(i.TEXTURE_2D,i.TEXTURE_2D,1),le[i.TEXTURE_CUBE_MAP]=j(i.TEXTURE_CUBE_MAP,i.TEXTURE_CUBE_MAP_POSITIVE_X,6),le[i.TEXTURE_2D_ARRAY]=j(i.TEXTURE_2D_ARRAY,i.TEXTURE_2D_ARRAY,1,1),le[i.TEXTURE_3D]=j(i.TEXTURE_3D,i.TEXTURE_3D,1,1),s.setClear(0,0,0,1),o.setClear(1),a.setClear(0),ce(i.DEPTH_TEST),o.setFunc(Bi),be(!1),_e(na),ce(i.CULL_FACE),I(jn);function ce(O){c[O]!==!0&&(i.enable(O),c[O]=!0)}function pe(O){c[O]!==!1&&(i.disable(O),c[O]=!1)}function ye(O,ge){return h[O]!==ge?(i.bindFramebuffer(O,ge),h[O]=ge,O===i.DRAW_FRAMEBUFFER&&(h[i.FRAMEBUFFER]=ge),O===i.FRAMEBUFFER&&(h[i.DRAW_FRAMEBUFFER]=ge),!0):!1}function Q(O,ge){let J=m,se=!1;if(O){J=d.get(ge),J===void 0&&(J=[],d.set(ge,J));const we=O.textures;if(J.length!==we.length||J[0]!==i.COLOR_ATTACHMENT0){for(let Se=0,He=we.length;Se<He;Se++)J[Se]=i.COLOR_ATTACHMENT0+Se;J.length=we.length,se=!0}}else J[0]!==i.BACK&&(J[0]=i.BACK,se=!0);se&&i.drawBuffers(J)}function Ne(O){return _!==O?(i.useProgram(O),_=O,!0):!1}const Re={[ci]:i.FUNC_ADD,[Gc]:i.FUNC_SUBTRACT,[Vc]:i.FUNC_REVERSE_SUBTRACT};Re[Wc]=i.MIN,Re[Xc]=i.MAX;const te={[qc]:i.ZERO,[Yc]:i.ONE,[Kc]:i.SRC_COLOR,[Ks]:i.SRC_ALPHA,[eu]:i.SRC_ALPHA_SATURATE,[Jc]:i.DST_COLOR,[jc]:i.DST_ALPHA,[$c]:i.ONE_MINUS_SRC_COLOR,[$s]:i.ONE_MINUS_SRC_ALPHA,[Qc]:i.ONE_MINUS_DST_COLOR,[Zc]:i.ONE_MINUS_DST_ALPHA,[tu]:i.CONSTANT_COLOR,[nu]:i.ONE_MINUS_CONSTANT_COLOR,[iu]:i.CONSTANT_ALPHA,[ru]:i.ONE_MINUS_CONSTANT_ALPHA};function I(O,ge,J,se,we,Se,He,pt,bt,et){if(O===jn){M===!0&&(pe(i.BLEND),M=!1);return}if(M===!1&&(ce(i.BLEND),M=!0),O!==Hc){if(O!==p||et!==v){if((f!==ci||x!==ci)&&(i.blendEquation(i.FUNC_ADD),f=ci,x=ci),et)switch(O){case Fi:i.blendFuncSeparate(i.ONE,i.ONE_MINUS_SRC_ALPHA,i.ONE,i.ONE_MINUS_SRC_ALPHA);break;case ia:i.blendFunc(i.ONE,i.ONE);break;case ra:i.blendFuncSeparate(i.ZERO,i.ONE_MINUS_SRC_COLOR,i.ZERO,i.ONE);break;case sa:i.blendFuncSeparate(i.ZERO,i.SRC_COLOR,i.ZERO,i.SRC_ALPHA);break;default:console.error("THREE.WebGLState: Invalid blending: ",O);break}else switch(O){case Fi:i.blendFuncSeparate(i.SRC_ALPHA,i.ONE_MINUS_SRC_ALPHA,i.ONE,i.ONE_MINUS_SRC_ALPHA);break;case ia:i.blendFunc(i.SRC_ALPHA,i.ONE);break;case ra:i.blendFuncSeparate(i.ZERO,i.ONE_MINUS_SRC_COLOR,i.ZERO,i.ONE);break;case sa:i.blendFunc(i.ZERO,i.SRC_COLOR);break;default:console.error("THREE.WebGLState: Invalid blending: ",O);break}T=null,w=null,L=null,C=null,b.set(0,0,0),A=0,p=O,v=et}return}we=we||ge,Se=Se||J,He=He||se,(ge!==f||we!==x)&&(i.blendEquationSeparate(Re[ge],Re[we]),f=ge,x=we),(J!==T||se!==w||Se!==L||He!==C)&&(i.blendFuncSeparate(te[J],te[se],te[Se],te[He]),T=J,w=se,L=Se,C=He),(pt.equals(b)===!1||bt!==A)&&(i.blendColor(pt.r,pt.g,pt.b,bt),b.copy(pt),A=bt),p=O,v=!1}function fe(O,ge){O.side===pn?pe(i.CULL_FACE):ce(i.CULL_FACE);let J=O.side===$t;ge&&(J=!J),be(J),O.blending===Fi&&O.transparent===!1?I(jn):I(O.blending,O.blendEquation,O.blendSrc,O.blendDst,O.blendEquationAlpha,O.blendSrcAlpha,O.blendDstAlpha,O.blendColor,O.blendAlpha,O.premultipliedAlpha),o.setFunc(O.depthFunc),o.setTest(O.depthTest),o.setMask(O.depthWrite),s.setMask(O.colorWrite);const se=O.stencilWrite;a.setTest(se),se&&(a.setMask(O.stencilWriteMask),a.setFunc(O.stencilFunc,O.stencilRef,O.stencilFuncMask),a.setOp(O.stencilFail,O.stencilZFail,O.stencilZPass)),Me(O.polygonOffset,O.polygonOffsetFactor,O.polygonOffsetUnits),O.alphaToCoverage===!0?ce(i.SAMPLE_ALPHA_TO_COVERAGE):pe(i.SAMPLE_ALPHA_TO_COVERAGE)}function be(O){g!==O&&(O?i.frontFace(i.CW):i.frontFace(i.CCW),g=O)}function _e(O){O!==Bc?(ce(i.CULL_FACE),O!==y&&(O===na?i.cullFace(i.BACK):O===kc?i.cullFace(i.FRONT):i.cullFace(i.FRONT_AND_BACK))):pe(i.CULL_FACE),y=O}function xe(O){O!==P&&(W&&i.lineWidth(O),P=O)}function Me(O,ge,J){O?(ce(i.POLYGON_OFFSET_FILL),(U!==ge||B!==J)&&(i.polygonOffset(ge,J),U=ge,B=J)):pe(i.POLYGON_OFFSET_FILL)}function ae(O){O?ce(i.SCISSOR_TEST):pe(i.SCISSOR_TEST)}function R(O){O===void 0&&(O=i.TEXTURE0+V-1),N!==O&&(i.activeTexture(O),N=O)}function S(O,ge,J){J===void 0&&(N===null?J=i.TEXTURE0+V-1:J=N);let se=$[J];se===void 0&&(se={type:void 0,texture:void 0},$[J]=se),(se.type!==O||se.texture!==ge)&&(N!==J&&(i.activeTexture(J),N=J),i.bindTexture(O,ge||le[O]),se.type=O,se.texture=ge)}function H(){const O=$[N];O!==void 0&&O.type!==void 0&&(i.bindTexture(O.type,null),O.type=void 0,O.texture=void 0)}function ie(){try{i.compressedTexImage2D.apply(i,arguments)}catch(O){console.error("THREE.WebGLState:",O)}}function re(){try{i.compressedTexImage3D.apply(i,arguments)}catch(O){console.error("THREE.WebGLState:",O)}}function ee(){try{i.texSubImage2D.apply(i,arguments)}catch(O){console.error("THREE.WebGLState:",O)}}function Ie(){try{i.texSubImage3D.apply(i,arguments)}catch(O){console.error("THREE.WebGLState:",O)}}function de(){try{i.compressedTexSubImage2D.apply(i,arguments)}catch(O){console.error("THREE.WebGLState:",O)}}function me(){try{i.compressedTexSubImage3D.apply(i,arguments)}catch(O){console.error("THREE.WebGLState:",O)}}function Ve(){try{i.texStorage2D.apply(i,arguments)}catch(O){console.error("THREE.WebGLState:",O)}}function ue(){try{i.texStorage3D.apply(i,arguments)}catch(O){console.error("THREE.WebGLState:",O)}}function Ae(){try{i.texImage2D.apply(i,arguments)}catch(O){console.error("THREE.WebGLState:",O)}}function Le(){try{i.texImage3D.apply(i,arguments)}catch(O){console.error("THREE.WebGLState:",O)}}function De(O){ne.equals(O)===!1&&(i.scissor(O.x,O.y,O.z,O.w),ne.copy(O))}function Ee(O){F.equals(O)===!1&&(i.viewport(O.x,O.y,O.z,O.w),F.copy(O))}function Ke(O,ge){let J=u.get(ge);J===void 0&&(J=new WeakMap,u.set(ge,J));let se=J.get(O);se===void 0&&(se=i.getUniformBlockIndex(ge,O.name),J.set(O,se))}function We(O,ge){const se=u.get(ge).get(O);l.get(ge)!==se&&(i.uniformBlockBinding(ge,se,O.__bindingPointIndex),l.set(ge,se))}function ct(){i.disable(i.BLEND),i.disable(i.CULL_FACE),i.disable(i.DEPTH_TEST),i.disable(i.POLYGON_OFFSET_FILL),i.disable(i.SCISSOR_TEST),i.disable(i.STENCIL_TEST),i.disable(i.SAMPLE_ALPHA_TO_COVERAGE),i.blendEquation(i.FUNC_ADD),i.blendFunc(i.ONE,i.ZERO),i.blendFuncSeparate(i.ONE,i.ZERO,i.ONE,i.ZERO),i.blendColor(0,0,0,0),i.colorMask(!0,!0,!0,!0),i.clearColor(0,0,0,0),i.depthMask(!0),i.depthFunc(i.LESS),o.setReversed(!1),i.clearDepth(1),i.stencilMask(4294967295),i.stencilFunc(i.ALWAYS,0,4294967295),i.stencilOp(i.KEEP,i.KEEP,i.KEEP),i.clearStencil(0),i.cullFace(i.BACK),i.frontFace(i.CCW),i.polygonOffset(0,0),i.activeTexture(i.TEXTURE0),i.bindFramebuffer(i.FRAMEBUFFER,null),i.bindFramebuffer(i.DRAW_FRAMEBUFFER,null),i.bindFramebuffer(i.READ_FRAMEBUFFER,null),i.useProgram(null),i.lineWidth(1),i.scissor(0,0,i.canvas.width,i.canvas.height),i.viewport(0,0,i.canvas.width,i.canvas.height),c={},N=null,$={},h={},d=new WeakMap,m=[],_=null,M=!1,p=null,f=null,T=null,w=null,x=null,L=null,C=null,b=new ut(0,0,0),A=0,v=!1,g=null,y=null,P=null,U=null,B=null,ne.set(0,0,i.canvas.width,i.canvas.height),F.set(0,0,i.canvas.width,i.canvas.height),s.reset(),o.reset(),a.reset()}return{buffers:{color:s,depth:o,stencil:a},enable:ce,disable:pe,bindFramebuffer:ye,drawBuffers:Q,useProgram:Ne,setBlending:I,setMaterial:fe,setFlipSided:be,setCullFace:_e,setLineWidth:xe,setPolygonOffset:Me,setScissorTest:ae,activeTexture:R,bindTexture:S,unbindTexture:H,compressedTexImage2D:ie,compressedTexImage3D:re,texImage2D:Ae,texImage3D:Le,updateUBOMapping:Ke,uniformBlockBinding:We,texStorage2D:Ve,texStorage3D:ue,texSubImage2D:ee,texSubImage3D:Ie,compressedTexSubImage2D:de,compressedTexSubImage3D:me,scissor:De,viewport:Ee,reset:ct}}function Fm(i,e,t,n,r,s,o){const a=e.has("WEBGL_multisampled_render_to_texture")?e.get("WEBGL_multisampled_render_to_texture"):null,l=typeof navigator>"u"?!1:/OculusBrowser/g.test(navigator.userAgent),u=new it,c=new WeakMap;let h;const d=new WeakMap;let m=!1;try{m=typeof OffscreenCanvas<"u"&&new OffscreenCanvas(1,1).getContext("2d")!==null}catch{}function _(R,S){return m?new OffscreenCanvas(R,S):os("canvas")}function M(R,S,H){let ie=1;const re=ae(R);if((re.width>H||re.height>H)&&(ie=H/Math.max(re.width,re.height)),ie<1)if(typeof HTMLImageElement<"u"&&R instanceof HTMLImageElement||typeof HTMLCanvasElement<"u"&&R instanceof HTMLCanvasElement||typeof ImageBitmap<"u"&&R instanceof ImageBitmap||typeof VideoFrame<"u"&&R instanceof VideoFrame){const ee=Math.floor(ie*re.width),Ie=Math.floor(ie*re.height);h===void 0&&(h=_(ee,Ie));const de=S?_(ee,Ie):h;return de.width=ee,de.height=Ie,de.getContext("2d").drawImage(R,0,0,ee,Ie),console.warn("THREE.WebGLRenderer: Texture has been resized from ("+re.width+"x"+re.height+") to ("+ee+"x"+Ie+")."),de}else return"data"in R&&console.warn("THREE.WebGLRenderer: Image in DataTexture is too big ("+re.width+"x"+re.height+")."),R;return R}function p(R){return R.generateMipmaps}function f(R){i.generateMipmap(R)}function T(R){return R.isWebGLCubeRenderTarget?i.TEXTURE_CUBE_MAP:R.isWebGL3DRenderTarget?i.TEXTURE_3D:R.isWebGLArrayRenderTarget||R.isCompressedArrayTexture?i.TEXTURE_2D_ARRAY:i.TEXTURE_2D}function w(R,S,H,ie,re=!1){if(R!==null){if(i[R]!==void 0)return i[R];console.warn("THREE.WebGLRenderer: Attempt to use non-existing WebGL internal format '"+R+"'")}let ee=S;if(S===i.RED&&(H===i.FLOAT&&(ee=i.R32F),H===i.HALF_FLOAT&&(ee=i.R16F),H===i.UNSIGNED_BYTE&&(ee=i.R8)),S===i.RED_INTEGER&&(H===i.UNSIGNED_BYTE&&(ee=i.R8UI),H===i.UNSIGNED_SHORT&&(ee=i.R16UI),H===i.UNSIGNED_INT&&(ee=i.R32UI),H===i.BYTE&&(ee=i.R8I),H===i.SHORT&&(ee=i.R16I),H===i.INT&&(ee=i.R32I)),S===i.RG&&(H===i.FLOAT&&(ee=i.RG32F),H===i.HALF_FLOAT&&(ee=i.RG16F),H===i.UNSIGNED_BYTE&&(ee=i.RG8)),S===i.RG_INTEGER&&(H===i.UNSIGNED_BYTE&&(ee=i.RG8UI),H===i.UNSIGNED_SHORT&&(ee=i.RG16UI),H===i.UNSIGNED_INT&&(ee=i.RG32UI),H===i.BYTE&&(ee=i.RG8I),H===i.SHORT&&(ee=i.RG16I),H===i.INT&&(ee=i.RG32I)),S===i.RGB_INTEGER&&(H===i.UNSIGNED_BYTE&&(ee=i.RGB8UI),H===i.UNSIGNED_SHORT&&(ee=i.RGB16UI),H===i.UNSIGNED_INT&&(ee=i.RGB32UI),H===i.BYTE&&(ee=i.RGB8I),H===i.SHORT&&(ee=i.RGB16I),H===i.INT&&(ee=i.RGB32I)),S===i.RGBA_INTEGER&&(H===i.UNSIGNED_BYTE&&(ee=i.RGBA8UI),H===i.UNSIGNED_SHORT&&(ee=i.RGBA16UI),H===i.UNSIGNED_INT&&(ee=i.RGBA32UI),H===i.BYTE&&(ee=i.RGBA8I),H===i.SHORT&&(ee=i.RGBA16I),H===i.INT&&(ee=i.RGBA32I)),S===i.RGB&&H===i.UNSIGNED_INT_5_9_9_9_REV&&(ee=i.RGB9_E5),S===i.RGBA){const Ie=re?rs:nt.getTransfer(ie);H===i.FLOAT&&(ee=i.RGBA32F),H===i.HALF_FLOAT&&(ee=i.RGBA16F),H===i.UNSIGNED_BYTE&&(ee=Ie===ht?i.SRGB8_ALPHA8:i.RGBA8),H===i.UNSIGNED_SHORT_4_4_4_4&&(ee=i.RGBA4),H===i.UNSIGNED_SHORT_5_5_5_1&&(ee=i.RGB5_A1)}return(ee===i.R16F||ee===i.R32F||ee===i.RG16F||ee===i.RG32F||ee===i.RGBA16F||ee===i.RGBA32F)&&e.get("EXT_color_buffer_float"),ee}function x(R,S){let H;return R?S===null||S===hi||S===Hi?H=i.DEPTH24_STENCIL8:S===gn?H=i.DEPTH32F_STENCIL8:S===dr&&(H=i.DEPTH24_STENCIL8,console.warn("DepthTexture: 16 bit depth attachment is not supported with stencil. Using 24-bit attachment.")):S===null||S===hi||S===Hi?H=i.DEPTH_COMPONENT24:S===gn?H=i.DEPTH_COMPONENT32F:S===dr&&(H=i.DEPTH_COMPONENT16),H}function L(R,S){return p(R)===!0||R.isFramebufferTexture&&R.minFilter!==Dt&&R.minFilter!==cn?Math.log2(Math.max(S.width,S.height))+1:R.mipmaps!==void 0&&R.mipmaps.length>0?R.mipmaps.length:R.isCompressedTexture&&Array.isArray(R.image)?S.mipmaps.length:1}function C(R){const S=R.target;S.removeEventListener("dispose",C),A(S),S.isVideoTexture&&c.delete(S)}function b(R){const S=R.target;S.removeEventListener("dispose",b),g(S)}function A(R){const S=n.get(R);if(S.__webglInit===void 0)return;const H=R.source,ie=d.get(H);if(ie){const re=ie[S.__cacheKey];re.usedTimes--,re.usedTimes===0&&v(R),Object.keys(ie).length===0&&d.delete(H)}n.remove(R)}function v(R){const S=n.get(R);i.deleteTexture(S.__webglTexture);const H=R.source,ie=d.get(H);delete ie[S.__cacheKey],o.memory.textures--}function g(R){const S=n.get(R);if(R.depthTexture&&(R.depthTexture.dispose(),n.remove(R.depthTexture)),R.isWebGLCubeRenderTarget)for(let ie=0;ie<6;ie++){if(Array.isArray(S.__webglFramebuffer[ie]))for(let re=0;re<S.__webglFramebuffer[ie].length;re++)i.deleteFramebuffer(S.__webglFramebuffer[ie][re]);else i.deleteFramebuffer(S.__webglFramebuffer[ie]);S.__webglDepthbuffer&&i.deleteRenderbuffer(S.__webglDepthbuffer[ie])}else{if(Array.isArray(S.__webglFramebuffer))for(let ie=0;ie<S.__webglFramebuffer.length;ie++)i.deleteFramebuffer(S.__webglFramebuffer[ie]);else i.deleteFramebuffer(S.__webglFramebuffer);if(S.__webglDepthbuffer&&i.deleteRenderbuffer(S.__webglDepthbuffer),S.__webglMultisampledFramebuffer&&i.deleteFramebuffer(S.__webglMultisampledFramebuffer),S.__webglColorRenderbuffer)for(let ie=0;ie<S.__webglColorRenderbuffer.length;ie++)S.__webglColorRenderbuffer[ie]&&i.deleteRenderbuffer(S.__webglColorRenderbuffer[ie]);S.__webglDepthRenderbuffer&&i.deleteRenderbuffer(S.__webglDepthRenderbuffer)}const H=R.textures;for(let ie=0,re=H.length;ie<re;ie++){const ee=n.get(H[ie]);ee.__webglTexture&&(i.deleteTexture(ee.__webglTexture),o.memory.textures--),n.remove(H[ie])}n.remove(R)}let y=0;function P(){y=0}function U(){const R=y;return R>=r.maxTextures&&console.warn("THREE.WebGLTextures: Trying to use "+R+" texture units while this GPU supports only "+r.maxTextures),y+=1,R}function B(R){const S=[];return S.push(R.wrapS),S.push(R.wrapT),S.push(R.wrapR||0),S.push(R.magFilter),S.push(R.minFilter),S.push(R.anisotropy),S.push(R.internalFormat),S.push(R.format),S.push(R.type),S.push(R.generateMipmaps),S.push(R.premultiplyAlpha),S.push(R.flipY),S.push(R.unpackAlignment),S.push(R.colorSpace),S.join()}function V(R,S){const H=n.get(R);if(R.isVideoTexture&&xe(R),R.isRenderTargetTexture===!1&&R.version>0&&H.__version!==R.version){const ie=R.image;if(ie===null)console.warn("THREE.WebGLRenderer: Texture marked for update but no image data found.");else if(ie.complete===!1)console.warn("THREE.WebGLRenderer: Texture marked for update but image is incomplete");else{F(H,R,S);return}}t.bindTexture(i.TEXTURE_2D,H.__webglTexture,i.TEXTURE0+S)}function W(R,S){const H=n.get(R);if(R.version>0&&H.__version!==R.version){F(H,R,S);return}t.bindTexture(i.TEXTURE_2D_ARRAY,H.__webglTexture,i.TEXTURE0+S)}function oe(R,S){const H=n.get(R);if(R.version>0&&H.__version!==R.version){F(H,R,S);return}t.bindTexture(i.TEXTURE_3D,H.__webglTexture,i.TEXTURE0+S)}function D(R,S){const H=n.get(R);if(R.version>0&&H.__version!==R.version){j(H,R,S);return}t.bindTexture(i.TEXTURE_CUBE_MAP,H.__webglTexture,i.TEXTURE0+S)}const N={[fr]:i.REPEAT,[In]:i.CLAMP_TO_EDGE,[so]:i.MIRRORED_REPEAT},$={[Dt]:i.NEAREST,[pu]:i.NEAREST_MIPMAP_NEAREST,[Mr]:i.NEAREST_MIPMAP_LINEAR,[cn]:i.LINEAR,[gs]:i.LINEAR_MIPMAP_NEAREST,[Kn]:i.LINEAR_MIPMAP_LINEAR},Z={[xu]:i.NEVER,[Tu]:i.ALWAYS,[Mu]:i.LESS,[Al]:i.LEQUAL,[Su]:i.EQUAL,[wu]:i.GEQUAL,[yu]:i.GREATER,[Eu]:i.NOTEQUAL};function G(R,S){if(S.type===gn&&e.has("OES_texture_float_linear")===!1&&(S.magFilter===cn||S.magFilter===gs||S.magFilter===Mr||S.magFilter===Kn||S.minFilter===cn||S.minFilter===gs||S.minFilter===Mr||S.minFilter===Kn)&&console.warn("THREE.WebGLRenderer: Unable to use linear filtering with floating point textures. OES_texture_float_linear not supported on this device."),i.texParameteri(R,i.TEXTURE_WRAP_S,N[S.wrapS]),i.texParameteri(R,i.TEXTURE_WRAP_T,N[S.wrapT]),(R===i.TEXTURE_3D||R===i.TEXTURE_2D_ARRAY)&&i.texParameteri(R,i.TEXTURE_WRAP_R,N[S.wrapR]),i.texParameteri(R,i.TEXTURE_MAG_FILTER,$[S.magFilter]),i.texParameteri(R,i.TEXTURE_MIN_FILTER,$[S.minFilter]),S.compareFunction&&(i.texParameteri(R,i.TEXTURE_COMPARE_MODE,i.COMPARE_REF_TO_TEXTURE),i.texParameteri(R,i.TEXTURE_COMPARE_FUNC,Z[S.compareFunction])),e.has("EXT_texture_filter_anisotropic")===!0){if(S.magFilter===Dt||S.minFilter!==Mr&&S.minFilter!==Kn||S.type===gn&&e.has("OES_texture_float_linear")===!1)return;if(S.anisotropy>1||n.get(S).__currentAnisotropy){const H=e.get("EXT_texture_filter_anisotropic");i.texParameterf(R,H.TEXTURE_MAX_ANISOTROPY_EXT,Math.min(S.anisotropy,r.getMaxAnisotropy())),n.get(S).__currentAnisotropy=S.anisotropy}}}function ne(R,S){let H=!1;R.__webglInit===void 0&&(R.__webglInit=!0,S.addEventListener("dispose",C));const ie=S.source;let re=d.get(ie);re===void 0&&(re={},d.set(ie,re));const ee=B(S);if(ee!==R.__cacheKey){re[ee]===void 0&&(re[ee]={texture:i.createTexture(),usedTimes:0},o.memory.textures++,H=!0),re[ee].usedTimes++;const Ie=re[R.__cacheKey];Ie!==void 0&&(re[R.__cacheKey].usedTimes--,Ie.usedTimes===0&&v(S)),R.__cacheKey=ee,R.__webglTexture=re[ee].texture}return H}function F(R,S,H){let ie=i.TEXTURE_2D;(S.isDataArrayTexture||S.isCompressedArrayTexture)&&(ie=i.TEXTURE_2D_ARRAY),S.isData3DTexture&&(ie=i.TEXTURE_3D);const re=ne(R,S),ee=S.source;t.bindTexture(ie,R.__webglTexture,i.TEXTURE0+H);const Ie=n.get(ee);if(ee.version!==Ie.__version||re===!0){t.activeTexture(i.TEXTURE0+H);const de=nt.getPrimaries(nt.workingColorSpace),me=S.colorSpace===Yn?null:nt.getPrimaries(S.colorSpace),Ve=S.colorSpace===Yn||de===me?i.NONE:i.BROWSER_DEFAULT_WEBGL;i.pixelStorei(i.UNPACK_FLIP_Y_WEBGL,S.flipY),i.pixelStorei(i.UNPACK_PREMULTIPLY_ALPHA_WEBGL,S.premultiplyAlpha),i.pixelStorei(i.UNPACK_ALIGNMENT,S.unpackAlignment),i.pixelStorei(i.UNPACK_COLORSPACE_CONVERSION_WEBGL,Ve);let ue=M(S.image,!1,r.maxTextureSize);ue=Me(S,ue);const Ae=s.convert(S.format,S.colorSpace),Le=s.convert(S.type);let De=w(S.internalFormat,Ae,Le,S.colorSpace,S.isVideoTexture);G(ie,S);let Ee;const Ke=S.mipmaps,We=S.isVideoTexture!==!0,ct=Ie.__version===void 0||re===!0,O=ee.dataReady,ge=L(S,ue);if(S.isDepthTexture)De=x(S.format===Gi,S.type),ct&&(We?t.texStorage2D(i.TEXTURE_2D,1,De,ue.width,ue.height):t.texImage2D(i.TEXTURE_2D,0,De,ue.width,ue.height,0,Ae,Le,null));else if(S.isDataTexture)if(Ke.length>0){We&&ct&&t.texStorage2D(i.TEXTURE_2D,ge,De,Ke[0].width,Ke[0].height);for(let J=0,se=Ke.length;J<se;J++)Ee=Ke[J],We?O&&t.texSubImage2D(i.TEXTURE_2D,J,0,0,Ee.width,Ee.height,Ae,Le,Ee.data):t.texImage2D(i.TEXTURE_2D,J,De,Ee.width,Ee.height,0,Ae,Le,Ee.data);S.generateMipmaps=!1}else We?(ct&&t.texStorage2D(i.TEXTURE_2D,ge,De,ue.width,ue.height),O&&t.texSubImage2D(i.TEXTURE_2D,0,0,0,ue.width,ue.height,Ae,Le,ue.data)):t.texImage2D(i.TEXTURE_2D,0,De,ue.width,ue.height,0,Ae,Le,ue.data);else if(S.isCompressedTexture)if(S.isCompressedArrayTexture){We&&ct&&t.texStorage3D(i.TEXTURE_2D_ARRAY,ge,De,Ke[0].width,Ke[0].height,ue.depth);for(let J=0,se=Ke.length;J<se;J++)if(Ee=Ke[J],S.format!==tn)if(Ae!==null)if(We){if(O)if(S.layerUpdates.size>0){const we=Ra(Ee.width,Ee.height,S.format,S.type);for(const Se of S.layerUpdates){const He=Ee.data.subarray(Se*we/Ee.data.BYTES_PER_ELEMENT,(Se+1)*we/Ee.data.BYTES_PER_ELEMENT);t.compressedTexSubImage3D(i.TEXTURE_2D_ARRAY,J,0,0,Se,Ee.width,Ee.height,1,Ae,He)}S.clearLayerUpdates()}else t.compressedTexSubImage3D(i.TEXTURE_2D_ARRAY,J,0,0,0,Ee.width,Ee.height,ue.depth,Ae,Ee.data)}else t.compressedTexImage3D(i.TEXTURE_2D_ARRAY,J,De,Ee.width,Ee.height,ue.depth,0,Ee.data,0,0);else console.warn("THREE.WebGLRenderer: Attempt to load unsupported compressed texture format in .uploadTexture()");else We?O&&t.texSubImage3D(i.TEXTURE_2D_ARRAY,J,0,0,0,Ee.width,Ee.height,ue.depth,Ae,Le,Ee.data):t.texImage3D(i.TEXTURE_2D_ARRAY,J,De,Ee.width,Ee.height,ue.depth,0,Ae,Le,Ee.data)}else{We&&ct&&t.texStorage2D(i.TEXTURE_2D,ge,De,Ke[0].width,Ke[0].height);for(let J=0,se=Ke.length;J<se;J++)Ee=Ke[J],S.format!==tn?Ae!==null?We?O&&t.compressedTexSubImage2D(i.TEXTURE_2D,J,0,0,Ee.width,Ee.height,Ae,Ee.data):t.compressedTexImage2D(i.TEXTURE_2D,J,De,Ee.width,Ee.height,0,Ee.data):console.warn("THREE.WebGLRenderer: Attempt to load unsupported compressed texture format in .uploadTexture()"):We?O&&t.texSubImage2D(i.TEXTURE_2D,J,0,0,Ee.width,Ee.height,Ae,Le,Ee.data):t.texImage2D(i.TEXTURE_2D,J,De,Ee.width,Ee.height,0,Ae,Le,Ee.data)}else if(S.isDataArrayTexture)if(We){if(ct&&t.texStorage3D(i.TEXTURE_2D_ARRAY,ge,De,ue.width,ue.height,ue.depth),O)if(S.layerUpdates.size>0){const J=Ra(ue.width,ue.height,S.format,S.type);for(const se of S.layerUpdates){const we=ue.data.subarray(se*J/ue.data.BYTES_PER_ELEMENT,(se+1)*J/ue.data.BYTES_PER_ELEMENT);t.texSubImage3D(i.TEXTURE_2D_ARRAY,0,0,0,se,ue.width,ue.height,1,Ae,Le,we)}S.clearLayerUpdates()}else t.texSubImage3D(i.TEXTURE_2D_ARRAY,0,0,0,0,ue.width,ue.height,ue.depth,Ae,Le,ue.data)}else t.texImage3D(i.TEXTURE_2D_ARRAY,0,De,ue.width,ue.height,ue.depth,0,Ae,Le,ue.data);else if(S.isData3DTexture)We?(ct&&t.texStorage3D(i.TEXTURE_3D,ge,De,ue.width,ue.height,ue.depth),O&&t.texSubImage3D(i.TEXTURE_3D,0,0,0,0,ue.width,ue.height,ue.depth,Ae,Le,ue.data)):t.texImage3D(i.TEXTURE_3D,0,De,ue.width,ue.height,ue.depth,0,Ae,Le,ue.data);else if(S.isFramebufferTexture){if(ct)if(We)t.texStorage2D(i.TEXTURE_2D,ge,De,ue.width,ue.height);else{let J=ue.width,se=ue.height;for(let we=0;we<ge;we++)t.texImage2D(i.TEXTURE_2D,we,De,J,se,0,Ae,Le,null),J>>=1,se>>=1}}else if(Ke.length>0){if(We&&ct){const J=ae(Ke[0]);t.texStorage2D(i.TEXTURE_2D,ge,De,J.width,J.height)}for(let J=0,se=Ke.length;J<se;J++)Ee=Ke[J],We?O&&t.texSubImage2D(i.TEXTURE_2D,J,0,0,Ae,Le,Ee):t.texImage2D(i.TEXTURE_2D,J,De,Ae,Le,Ee);S.generateMipmaps=!1}else if(We){if(ct){const J=ae(ue);t.texStorage2D(i.TEXTURE_2D,ge,De,J.width,J.height)}O&&t.texSubImage2D(i.TEXTURE_2D,0,0,0,Ae,Le,ue)}else t.texImage2D(i.TEXTURE_2D,0,De,Ae,Le,ue);p(S)&&f(ie),Ie.__version=ee.version,S.onUpdate&&S.onUpdate(S)}R.__version=S.version}function j(R,S,H){if(S.image.length!==6)return;const ie=ne(R,S),re=S.source;t.bindTexture(i.TEXTURE_CUBE_MAP,R.__webglTexture,i.TEXTURE0+H);const ee=n.get(re);if(re.version!==ee.__version||ie===!0){t.activeTexture(i.TEXTURE0+H);const Ie=nt.getPrimaries(nt.workingColorSpace),de=S.colorSpace===Yn?null:nt.getPrimaries(S.colorSpace),me=S.colorSpace===Yn||Ie===de?i.NONE:i.BROWSER_DEFAULT_WEBGL;i.pixelStorei(i.UNPACK_FLIP_Y_WEBGL,S.flipY),i.pixelStorei(i.UNPACK_PREMULTIPLY_ALPHA_WEBGL,S.premultiplyAlpha),i.pixelStorei(i.UNPACK_ALIGNMENT,S.unpackAlignment),i.pixelStorei(i.UNPACK_COLORSPACE_CONVERSION_WEBGL,me);const Ve=S.isCompressedTexture||S.image[0].isCompressedTexture,ue=S.image[0]&&S.image[0].isDataTexture,Ae=[];for(let se=0;se<6;se++)!Ve&&!ue?Ae[se]=M(S.image[se],!0,r.maxCubemapSize):Ae[se]=ue?S.image[se].image:S.image[se],Ae[se]=Me(S,Ae[se]);const Le=Ae[0],De=s.convert(S.format,S.colorSpace),Ee=s.convert(S.type),Ke=w(S.internalFormat,De,Ee,S.colorSpace),We=S.isVideoTexture!==!0,ct=ee.__version===void 0||ie===!0,O=re.dataReady;let ge=L(S,Le);G(i.TEXTURE_CUBE_MAP,S);let J;if(Ve){We&&ct&&t.texStorage2D(i.TEXTURE_CUBE_MAP,ge,Ke,Le.width,Le.height);for(let se=0;se<6;se++){J=Ae[se].mipmaps;for(let we=0;we<J.length;we++){const Se=J[we];S.format!==tn?De!==null?We?O&&t.compressedTexSubImage2D(i.TEXTURE_CUBE_MAP_POSITIVE_X+se,we,0,0,Se.width,Se.height,De,Se.data):t.compressedTexImage2D(i.TEXTURE_CUBE_MAP_POSITIVE_X+se,we,Ke,Se.width,Se.height,0,Se.data):console.warn("THREE.WebGLRenderer: Attempt to load unsupported compressed texture format in .setTextureCube()"):We?O&&t.texSubImage2D(i.TEXTURE_CUBE_MAP_POSITIVE_X+se,we,0,0,Se.width,Se.height,De,Ee,Se.data):t.texImage2D(i.TEXTURE_CUBE_MAP_POSITIVE_X+se,we,Ke,Se.width,Se.height,0,De,Ee,Se.data)}}}else{if(J=S.mipmaps,We&&ct){J.length>0&&ge++;const se=ae(Ae[0]);t.texStorage2D(i.TEXTURE_CUBE_MAP,ge,Ke,se.width,se.height)}for(let se=0;se<6;se++)if(ue){We?O&&t.texSubImage2D(i.TEXTURE_CUBE_MAP_POSITIVE_X+se,0,0,0,Ae[se].width,Ae[se].height,De,Ee,Ae[se].data):t.texImage2D(i.TEXTURE_CUBE_MAP_POSITIVE_X+se,0,Ke,Ae[se].width,Ae[se].height,0,De,Ee,Ae[se].data);for(let we=0;we<J.length;we++){const He=J[we].image[se].image;We?O&&t.texSubImage2D(i.TEXTURE_CUBE_MAP_POSITIVE_X+se,we+1,0,0,He.width,He.height,De,Ee,He.data):t.texImage2D(i.TEXTURE_CUBE_MAP_POSITIVE_X+se,we+1,Ke,He.width,He.height,0,De,Ee,He.data)}}else{We?O&&t.texSubImage2D(i.TEXTURE_CUBE_MAP_POSITIVE_X+se,0,0,0,De,Ee,Ae[se]):t.texImage2D(i.TEXTURE_CUBE_MAP_POSITIVE_X+se,0,Ke,De,Ee,Ae[se]);for(let we=0;we<J.length;we++){const Se=J[we];We?O&&t.texSubImage2D(i.TEXTURE_CUBE_MAP_POSITIVE_X+se,we+1,0,0,De,Ee,Se.image[se]):t.texImage2D(i.TEXTURE_CUBE_MAP_POSITIVE_X+se,we+1,Ke,De,Ee,Se.image[se])}}}p(S)&&f(i.TEXTURE_CUBE_MAP),ee.__version=re.version,S.onUpdate&&S.onUpdate(S)}R.__version=S.version}function le(R,S,H,ie,re,ee){const Ie=s.convert(H.format,H.colorSpace),de=s.convert(H.type),me=w(H.internalFormat,Ie,de,H.colorSpace),Ve=n.get(S),ue=n.get(H);if(ue.__renderTarget=S,!Ve.__hasExternalTextures){const Ae=Math.max(1,S.width>>ee),Le=Math.max(1,S.height>>ee);re===i.TEXTURE_3D||re===i.TEXTURE_2D_ARRAY?t.texImage3D(re,ee,me,Ae,Le,S.depth,0,Ie,de,null):t.texImage2D(re,ee,me,Ae,Le,0,Ie,de,null)}t.bindFramebuffer(i.FRAMEBUFFER,R),_e(S)?a.framebufferTexture2DMultisampleEXT(i.FRAMEBUFFER,ie,re,ue.__webglTexture,0,be(S)):(re===i.TEXTURE_2D||re>=i.TEXTURE_CUBE_MAP_POSITIVE_X&&re<=i.TEXTURE_CUBE_MAP_NEGATIVE_Z)&&i.framebufferTexture2D(i.FRAMEBUFFER,ie,re,ue.__webglTexture,ee),t.bindFramebuffer(i.FRAMEBUFFER,null)}function ce(R,S,H){if(i.bindRenderbuffer(i.RENDERBUFFER,R),S.depthBuffer){const ie=S.depthTexture,re=ie&&ie.isDepthTexture?ie.type:null,ee=x(S.stencilBuffer,re),Ie=S.stencilBuffer?i.DEPTH_STENCIL_ATTACHMENT:i.DEPTH_ATTACHMENT,de=be(S);_e(S)?a.renderbufferStorageMultisampleEXT(i.RENDERBUFFER,de,ee,S.width,S.height):H?i.renderbufferStorageMultisample(i.RENDERBUFFER,de,ee,S.width,S.height):i.renderbufferStorage(i.RENDERBUFFER,ee,S.width,S.height),i.framebufferRenderbuffer(i.FRAMEBUFFER,Ie,i.RENDERBUFFER,R)}else{const ie=S.textures;for(let re=0;re<ie.length;re++){const ee=ie[re],Ie=s.convert(ee.format,ee.colorSpace),de=s.convert(ee.type),me=w(ee.internalFormat,Ie,de,ee.colorSpace),Ve=be(S);H&&_e(S)===!1?i.renderbufferStorageMultisample(i.RENDERBUFFER,Ve,me,S.width,S.height):_e(S)?a.renderbufferStorageMultisampleEXT(i.RENDERBUFFER,Ve,me,S.width,S.height):i.renderbufferStorage(i.RENDERBUFFER,me,S.width,S.height)}}i.bindRenderbuffer(i.RENDERBUFFER,null)}function pe(R,S){if(S&&S.isWebGLCubeRenderTarget)throw new Error("Depth Texture with cube render targets is not supported");if(t.bindFramebuffer(i.FRAMEBUFFER,R),!(S.depthTexture&&S.depthTexture.isDepthTexture))throw new Error("renderTarget.depthTexture must be an instance of THREE.DepthTexture");const ie=n.get(S.depthTexture);ie.__renderTarget=S,(!ie.__webglTexture||S.depthTexture.image.width!==S.width||S.depthTexture.image.height!==S.height)&&(S.depthTexture.image.width=S.width,S.depthTexture.image.height=S.height,S.depthTexture.needsUpdate=!0),V(S.depthTexture,0);const re=ie.__webglTexture,ee=be(S);if(S.depthTexture.format===Ni)_e(S)?a.framebufferTexture2DMultisampleEXT(i.FRAMEBUFFER,i.DEPTH_ATTACHMENT,i.TEXTURE_2D,re,0,ee):i.framebufferTexture2D(i.FRAMEBUFFER,i.DEPTH_ATTACHMENT,i.TEXTURE_2D,re,0);else if(S.depthTexture.format===Gi)_e(S)?a.framebufferTexture2DMultisampleEXT(i.FRAMEBUFFER,i.DEPTH_STENCIL_ATTACHMENT,i.TEXTURE_2D,re,0,ee):i.framebufferTexture2D(i.FRAMEBUFFER,i.DEPTH_STENCIL_ATTACHMENT,i.TEXTURE_2D,re,0);else throw new Error("Unknown depthTexture format")}function ye(R){const S=n.get(R),H=R.isWebGLCubeRenderTarget===!0;if(S.__boundDepthTexture!==R.depthTexture){const ie=R.depthTexture;if(S.__depthDisposeCallback&&S.__depthDisposeCallback(),ie){const re=()=>{delete S.__boundDepthTexture,delete S.__depthDisposeCallback,ie.removeEventListener("dispose",re)};ie.addEventListener("dispose",re),S.__depthDisposeCallback=re}S.__boundDepthTexture=ie}if(R.depthTexture&&!S.__autoAllocateDepthBuffer){if(H)throw new Error("target.depthTexture not supported in Cube render targets");pe(S.__webglFramebuffer,R)}else if(H){S.__webglDepthbuffer=[];for(let ie=0;ie<6;ie++)if(t.bindFramebuffer(i.FRAMEBUFFER,S.__webglFramebuffer[ie]),S.__webglDepthbuffer[ie]===void 0)S.__webglDepthbuffer[ie]=i.createRenderbuffer(),ce(S.__webglDepthbuffer[ie],R,!1);else{const re=R.stencilBuffer?i.DEPTH_STENCIL_ATTACHMENT:i.DEPTH_ATTACHMENT,ee=S.__webglDepthbuffer[ie];i.bindRenderbuffer(i.RENDERBUFFER,ee),i.framebufferRenderbuffer(i.FRAMEBUFFER,re,i.RENDERBUFFER,ee)}}else if(t.bindFramebuffer(i.FRAMEBUFFER,S.__webglFramebuffer),S.__webglDepthbuffer===void 0)S.__webglDepthbuffer=i.createRenderbuffer(),ce(S.__webglDepthbuffer,R,!1);else{const ie=R.stencilBuffer?i.DEPTH_STENCIL_ATTACHMENT:i.DEPTH_ATTACHMENT,re=S.__webglDepthbuffer;i.bindRenderbuffer(i.RENDERBUFFER,re),i.framebufferRenderbuffer(i.FRAMEBUFFER,ie,i.RENDERBUFFER,re)}t.bindFramebuffer(i.FRAMEBUFFER,null)}function Q(R,S,H){const ie=n.get(R);S!==void 0&&le(ie.__webglFramebuffer,R,R.texture,i.COLOR_ATTACHMENT0,i.TEXTURE_2D,0),H!==void 0&&ye(R)}function Ne(R){const S=R.texture,H=n.get(R),ie=n.get(S);R.addEventListener("dispose",b);const re=R.textures,ee=R.isWebGLCubeRenderTarget===!0,Ie=re.length>1;if(Ie||(ie.__webglTexture===void 0&&(ie.__webglTexture=i.createTexture()),ie.__version=S.version,o.memory.textures++),ee){H.__webglFramebuffer=[];for(let de=0;de<6;de++)if(S.mipmaps&&S.mipmaps.length>0){H.__webglFramebuffer[de]=[];for(let me=0;me<S.mipmaps.length;me++)H.__webglFramebuffer[de][me]=i.createFramebuffer()}else H.__webglFramebuffer[de]=i.createFramebuffer()}else{if(S.mipmaps&&S.mipmaps.length>0){H.__webglFramebuffer=[];for(let de=0;de<S.mipmaps.length;de++)H.__webglFramebuffer[de]=i.createFramebuffer()}else H.__webglFramebuffer=i.createFramebuffer();if(Ie)for(let de=0,me=re.length;de<me;de++){const Ve=n.get(re[de]);Ve.__webglTexture===void 0&&(Ve.__webglTexture=i.createTexture(),o.memory.textures++)}if(R.samples>0&&_e(R)===!1){H.__webglMultisampledFramebuffer=i.createFramebuffer(),H.__webglColorRenderbuffer=[],t.bindFramebuffer(i.FRAMEBUFFER,H.__webglMultisampledFramebuffer);for(let de=0;de<re.length;de++){const me=re[de];H.__webglColorRenderbuffer[de]=i.createRenderbuffer(),i.bindRenderbuffer(i.RENDERBUFFER,H.__webglColorRenderbuffer[de]);const Ve=s.convert(me.format,me.colorSpace),ue=s.convert(me.type),Ae=w(me.internalFormat,Ve,ue,me.colorSpace,R.isXRRenderTarget===!0),Le=be(R);i.renderbufferStorageMultisample(i.RENDERBUFFER,Le,Ae,R.width,R.height),i.framebufferRenderbuffer(i.FRAMEBUFFER,i.COLOR_ATTACHMENT0+de,i.RENDERBUFFER,H.__webglColorRenderbuffer[de])}i.bindRenderbuffer(i.RENDERBUFFER,null),R.depthBuffer&&(H.__webglDepthRenderbuffer=i.createRenderbuffer(),ce(H.__webglDepthRenderbuffer,R,!0)),t.bindFramebuffer(i.FRAMEBUFFER,null)}}if(ee){t.bindTexture(i.TEXTURE_CUBE_MAP,ie.__webglTexture),G(i.TEXTURE_CUBE_MAP,S);for(let de=0;de<6;de++)if(S.mipmaps&&S.mipmaps.length>0)for(let me=0;me<S.mipmaps.length;me++)le(H.__webglFramebuffer[de][me],R,S,i.COLOR_ATTACHMENT0,i.TEXTURE_CUBE_MAP_POSITIVE_X+de,me);else le(H.__webglFramebuffer[de],R,S,i.COLOR_ATTACHMENT0,i.TEXTURE_CUBE_MAP_POSITIVE_X+de,0);p(S)&&f(i.TEXTURE_CUBE_MAP),t.unbindTexture()}else if(Ie){for(let de=0,me=re.length;de<me;de++){const Ve=re[de],ue=n.get(Ve);t.bindTexture(i.TEXTURE_2D,ue.__webglTexture),G(i.TEXTURE_2D,Ve),le(H.__webglFramebuffer,R,Ve,i.COLOR_ATTACHMENT0+de,i.TEXTURE_2D,0),p(Ve)&&f(i.TEXTURE_2D)}t.unbindTexture()}else{let de=i.TEXTURE_2D;if((R.isWebGL3DRenderTarget||R.isWebGLArrayRenderTarget)&&(de=R.isWebGL3DRenderTarget?i.TEXTURE_3D:i.TEXTURE_2D_ARRAY),t.bindTexture(de,ie.__webglTexture),G(de,S),S.mipmaps&&S.mipmaps.length>0)for(let me=0;me<S.mipmaps.length;me++)le(H.__webglFramebuffer[me],R,S,i.COLOR_ATTACHMENT0,de,me);else le(H.__webglFramebuffer,R,S,i.COLOR_ATTACHMENT0,de,0);p(S)&&f(de),t.unbindTexture()}R.depthBuffer&&ye(R)}function Re(R){const S=R.textures;for(let H=0,ie=S.length;H<ie;H++){const re=S[H];if(p(re)){const ee=T(R),Ie=n.get(re).__webglTexture;t.bindTexture(ee,Ie),f(ee),t.unbindTexture()}}}const te=[],I=[];function fe(R){if(R.samples>0){if(_e(R)===!1){const S=R.textures,H=R.width,ie=R.height;let re=i.COLOR_BUFFER_BIT;const ee=R.stencilBuffer?i.DEPTH_STENCIL_ATTACHMENT:i.DEPTH_ATTACHMENT,Ie=n.get(R),de=S.length>1;if(de)for(let me=0;me<S.length;me++)t.bindFramebuffer(i.FRAMEBUFFER,Ie.__webglMultisampledFramebuffer),i.framebufferRenderbuffer(i.FRAMEBUFFER,i.COLOR_ATTACHMENT0+me,i.RENDERBUFFER,null),t.bindFramebuffer(i.FRAMEBUFFER,Ie.__webglFramebuffer),i.framebufferTexture2D(i.DRAW_FRAMEBUFFER,i.COLOR_ATTACHMENT0+me,i.TEXTURE_2D,null,0);t.bindFramebuffer(i.READ_FRAMEBUFFER,Ie.__webglMultisampledFramebuffer),t.bindFramebuffer(i.DRAW_FRAMEBUFFER,Ie.__webglFramebuffer);for(let me=0;me<S.length;me++){if(R.resolveDepthBuffer&&(R.depthBuffer&&(re|=i.DEPTH_BUFFER_BIT),R.stencilBuffer&&R.resolveStencilBuffer&&(re|=i.STENCIL_BUFFER_BIT)),de){i.framebufferRenderbuffer(i.READ_FRAMEBUFFER,i.COLOR_ATTACHMENT0,i.RENDERBUFFER,Ie.__webglColorRenderbuffer[me]);const Ve=n.get(S[me]).__webglTexture;i.framebufferTexture2D(i.DRAW_FRAMEBUFFER,i.COLOR_ATTACHMENT0,i.TEXTURE_2D,Ve,0)}i.blitFramebuffer(0,0,H,ie,0,0,H,ie,re,i.NEAREST),l===!0&&(te.length=0,I.length=0,te.push(i.COLOR_ATTACHMENT0+me),R.depthBuffer&&R.resolveDepthBuffer===!1&&(te.push(ee),I.push(ee),i.invalidateFramebuffer(i.DRAW_FRAMEBUFFER,I)),i.invalidateFramebuffer(i.READ_FRAMEBUFFER,te))}if(t.bindFramebuffer(i.READ_FRAMEBUFFER,null),t.bindFramebuffer(i.DRAW_FRAMEBUFFER,null),de)for(let me=0;me<S.length;me++){t.bindFramebuffer(i.FRAMEBUFFER,Ie.__webglMultisampledFramebuffer),i.framebufferRenderbuffer(i.FRAMEBUFFER,i.COLOR_ATTACHMENT0+me,i.RENDERBUFFER,Ie.__webglColorRenderbuffer[me]);const Ve=n.get(S[me]).__webglTexture;t.bindFramebuffer(i.FRAMEBUFFER,Ie.__webglFramebuffer),i.framebufferTexture2D(i.DRAW_FRAMEBUFFER,i.COLOR_ATTACHMENT0+me,i.TEXTURE_2D,Ve,0)}t.bindFramebuffer(i.DRAW_FRAMEBUFFER,Ie.__webglMultisampledFramebuffer)}else if(R.depthBuffer&&R.resolveDepthBuffer===!1&&l){const S=R.stencilBuffer?i.DEPTH_STENCIL_ATTACHMENT:i.DEPTH_ATTACHMENT;i.invalidateFramebuffer(i.DRAW_FRAMEBUFFER,[S])}}}function be(R){return Math.min(r.maxSamples,R.samples)}function _e(R){const S=n.get(R);return R.samples>0&&e.has("WEBGL_multisampled_render_to_texture")===!0&&S.__useRenderToTexture!==!1}function xe(R){const S=o.render.frame;c.get(R)!==S&&(c.set(R,S),R.update())}function Me(R,S){const H=R.colorSpace,ie=R.format,re=R.type;return R.isCompressedTexture===!0||R.isVideoTexture===!0||H!==Vi&&H!==Yn&&(nt.getTransfer(H)===ht?(ie!==tn||re!==Sn)&&console.warn("THREE.WebGLTextures: sRGB encoded textures have to use RGBAFormat and UnsignedByteType."):console.error("THREE.WebGLTextures: Unsupported texture color space:",H)),S}function ae(R){return typeof HTMLImageElement<"u"&&R instanceof HTMLImageElement?(u.width=R.naturalWidth||R.width,u.height=R.naturalHeight||R.height):typeof VideoFrame<"u"&&R instanceof VideoFrame?(u.width=R.displayWidth,u.height=R.displayHeight):(u.width=R.width,u.height=R.height),u}this.allocateTextureUnit=U,this.resetTextureUnits=P,this.setTexture2D=V,this.setTexture2DArray=W,this.setTexture3D=oe,this.setTextureCube=D,this.rebindTextures=Q,this.setupRenderTarget=Ne,this.updateRenderTargetMipmap=Re,this.updateMultisampleRenderTarget=fe,this.setupDepthRenderbuffer=ye,this.setupFrameBufferTexture=le,this.useMultisampledRTT=_e}function Nm(i,e){function t(n,r=Yn){let s;const o=nt.getTransfer(r);if(n===Sn)return i.UNSIGNED_BYTE;if(n===Vo)return i.UNSIGNED_SHORT_4_4_4_4;if(n===Wo)return i.UNSIGNED_SHORT_5_5_5_1;if(n===Ml)return i.UNSIGNED_INT_5_9_9_9_REV;if(n===_l)return i.BYTE;if(n===xl)return i.SHORT;if(n===dr)return i.UNSIGNED_SHORT;if(n===Go)return i.INT;if(n===hi)return i.UNSIGNED_INT;if(n===gn)return i.FLOAT;if(n===mr)return i.HALF_FLOAT;if(n===Sl)return i.ALPHA;if(n===yl)return i.RGB;if(n===tn)return i.RGBA;if(n===El)return i.LUMINANCE;if(n===wl)return i.LUMINANCE_ALPHA;if(n===Ni)return i.DEPTH_COMPONENT;if(n===Gi)return i.DEPTH_STENCIL;if(n===Xo)return i.RED;if(n===qo)return i.RED_INTEGER;if(n===Tl)return i.RG;if(n===Yo)return i.RG_INTEGER;if(n===Ko)return i.RGBA_INTEGER;if(n===$r||n===jr||n===Zr||n===Jr)if(o===ht)if(s=e.get("WEBGL_compressed_texture_s3tc_srgb"),s!==null){if(n===$r)return s.COMPRESSED_SRGB_S3TC_DXT1_EXT;if(n===jr)return s.COMPRESSED_SRGB_ALPHA_S3TC_DXT1_EXT;if(n===Zr)return s.COMPRESSED_SRGB_ALPHA_S3TC_DXT3_EXT;if(n===Jr)return s.COMPRESSED_SRGB_ALPHA_S3TC_DXT5_EXT}else return null;else if(s=e.get("WEBGL_compressed_texture_s3tc"),s!==null){if(n===$r)return s.COMPRESSED_RGB_S3TC_DXT1_EXT;if(n===jr)return s.COMPRESSED_RGBA_S3TC_DXT1_EXT;if(n===Zr)return s.COMPRESSED_RGBA_S3TC_DXT3_EXT;if(n===Jr)return s.COMPRESSED_RGBA_S3TC_DXT5_EXT}else return null;if(n===oo||n===ao||n===lo||n===co)if(s=e.get("WEBGL_compressed_texture_pvrtc"),s!==null){if(n===oo)return s.COMPRESSED_RGB_PVRTC_4BPPV1_IMG;if(n===ao)return s.COMPRESSED_RGB_PVRTC_2BPPV1_IMG;if(n===lo)return s.COMPRESSED_RGBA_PVRTC_4BPPV1_IMG;if(n===co)return s.COMPRESSED_RGBA_PVRTC_2BPPV1_IMG}else return null;if(n===uo||n===ho||n===fo)if(s=e.get("WEBGL_compressed_texture_etc"),s!==null){if(n===uo||n===ho)return o===ht?s.COMPRESSED_SRGB8_ETC2:s.COMPRESSED_RGB8_ETC2;if(n===fo)return o===ht?s.COMPRESSED_SRGB8_ALPHA8_ETC2_EAC:s.COMPRESSED_RGBA8_ETC2_EAC}else return null;if(n===po||n===mo||n===go||n===vo||n===_o||n===xo||n===Mo||n===So||n===yo||n===Eo||n===wo||n===To||n===bo||n===Ao)if(s=e.get("WEBGL_compressed_texture_astc"),s!==null){if(n===po)return o===ht?s.COMPRESSED_SRGB8_ALPHA8_ASTC_4x4_KHR:s.COMPRESSED_RGBA_ASTC_4x4_KHR;if(n===mo)return o===ht?s.COMPRESSED_SRGB8_ALPHA8_ASTC_5x4_KHR:s.COMPRESSED_RGBA_ASTC_5x4_KHR;if(n===go)return o===ht?s.COMPRESSED_SRGB8_ALPHA8_ASTC_5x5_KHR:s.COMPRESSED_RGBA_ASTC_5x5_KHR;if(n===vo)return o===ht?s.COMPRESSED_SRGB8_ALPHA8_ASTC_6x5_KHR:s.COMPRESSED_RGBA_ASTC_6x5_KHR;if(n===_o)return o===ht?s.COMPRESSED_SRGB8_ALPHA8_ASTC_6x6_KHR:s.COMPRESSED_RGBA_ASTC_6x6_KHR;if(n===xo)return o===ht?s.COMPRESSED_SRGB8_ALPHA8_ASTC_8x5_KHR:s.COMPRESSED_RGBA_ASTC_8x5_KHR;if(n===Mo)return o===ht?s.COMPRESSED_SRGB8_ALPHA8_ASTC_8x6_KHR:s.COMPRESSED_RGBA_ASTC_8x6_KHR;if(n===So)return o===ht?s.COMPRESSED_SRGB8_ALPHA8_ASTC_8x8_KHR:s.COMPRESSED_RGBA_ASTC_8x8_KHR;if(n===yo)return o===ht?s.COMPRESSED_SRGB8_ALPHA8_ASTC_10x5_KHR:s.COMPRESSED_RGBA_ASTC_10x5_KHR;if(n===Eo)return o===ht?s.COMPRESSED_SRGB8_ALPHA8_ASTC_10x6_KHR:s.COMPRESSED_RGBA_ASTC_10x6_KHR;if(n===wo)return o===ht?s.COMPRESSED_SRGB8_ALPHA8_ASTC_10x8_KHR:s.COMPRESSED_RGBA_ASTC_10x8_KHR;if(n===To)return o===ht?s.COMPRESSED_SRGB8_ALPHA8_ASTC_10x10_KHR:s.COMPRESSED_RGBA_ASTC_10x10_KHR;if(n===bo)return o===ht?s.COMPRESSED_SRGB8_ALPHA8_ASTC_12x10_KHR:s.COMPRESSED_RGBA_ASTC_12x10_KHR;if(n===Ao)return o===ht?s.COMPRESSED_SRGB8_ALPHA8_ASTC_12x12_KHR:s.COMPRESSED_RGBA_ASTC_12x12_KHR}else return null;if(n===Qr||n===Ro||n===Co)if(s=e.get("EXT_texture_compression_bptc"),s!==null){if(n===Qr)return o===ht?s.COMPRESSED_SRGB_ALPHA_BPTC_UNORM_EXT:s.COMPRESSED_RGBA_BPTC_UNORM_EXT;if(n===Ro)return s.COMPRESSED_RGB_BPTC_SIGNED_FLOAT_EXT;if(n===Co)return s.COMPRESSED_RGB_BPTC_UNSIGNED_FLOAT_EXT}else return null;if(n===bl||n===Po||n===Lo||n===Do)if(s=e.get("EXT_texture_compression_rgtc"),s!==null){if(n===Qr)return s.COMPRESSED_RED_RGTC1_EXT;if(n===Po)return s.COMPRESSED_SIGNED_RED_RGTC1_EXT;if(n===Lo)return s.COMPRESSED_RED_GREEN_RGTC2_EXT;if(n===Do)return s.COMPRESSED_SIGNED_RED_GREEN_RGTC2_EXT}else return null;return n===Hi?i.UNSIGNED_INT_24_8:i[n]!==void 0?i[n]:null}return{convert:t}}const Om={type:"move"};class Xs{constructor(){this._targetRay=null,this._grip=null,this._hand=null}getHandSpace(){return this._hand===null&&(this._hand=new Ot,this._hand.matrixAutoUpdate=!1,this._hand.visible=!1,this._hand.joints={},this._hand.inputState={pinching:!1}),this._hand}getTargetRaySpace(){return this._targetRay===null&&(this._targetRay=new Ot,this._targetRay.matrixAutoUpdate=!1,this._targetRay.visible=!1,this._targetRay.hasLinearVelocity=!1,this._targetRay.linearVelocity=new X,this._targetRay.hasAngularVelocity=!1,this._targetRay.angularVelocity=new X),this._targetRay}getGripSpace(){return this._grip===null&&(this._grip=new Ot,this._grip.matrixAutoUpdate=!1,this._grip.visible=!1,this._grip.hasLinearVelocity=!1,this._grip.linearVelocity=new X,this._grip.hasAngularVelocity=!1,this._grip.angularVelocity=new X),this._grip}dispatchEvent(e){return this._targetRay!==null&&this._targetRay.dispatchEvent(e),this._grip!==null&&this._grip.dispatchEvent(e),this._hand!==null&&this._hand.dispatchEvent(e),this}connect(e){if(e&&e.hand){const t=this._hand;if(t)for(const n of e.hand.values())this._getHandJoint(t,n)}return this.dispatchEvent({type:"connected",data:e}),this}disconnect(e){return this.dispatchEvent({type:"disconnected",data:e}),this._targetRay!==null&&(this._targetRay.visible=!1),this._grip!==null&&(this._grip.visible=!1),this._hand!==null&&(this._hand.visible=!1),this}update(e,t,n){let r=null,s=null,o=null;const a=this._targetRay,l=this._grip,u=this._hand;if(e&&t.session.visibilityState!=="visible-blurred"){if(u&&e.hand){o=!0;for(const M of e.hand.values()){const p=t.getJointPose(M,n),f=this._getHandJoint(u,M);p!==null&&(f.matrix.fromArray(p.transform.matrix),f.matrix.decompose(f.position,f.rotation,f.scale),f.matrixWorldNeedsUpdate=!0,f.jointRadius=p.radius),f.visible=p!==null}const c=u.joints["index-finger-tip"],h=u.joints["thumb-tip"],d=c.position.distanceTo(h.position),m=.02,_=.005;u.inputState.pinching&&d>m+_?(u.inputState.pinching=!1,this.dispatchEvent({type:"pinchend",handedness:e.handedness,target:this})):!u.inputState.pinching&&d<=m-_&&(u.inputState.pinching=!0,this.dispatchEvent({type:"pinchstart",handedness:e.handedness,target:this}))}else l!==null&&e.gripSpace&&(s=t.getPose(e.gripSpace,n),s!==null&&(l.matrix.fromArray(s.transform.matrix),l.matrix.decompose(l.position,l.rotation,l.scale),l.matrixWorldNeedsUpdate=!0,s.linearVelocity?(l.hasLinearVelocity=!0,l.linearVelocity.copy(s.linearVelocity)):l.hasLinearVelocity=!1,s.angularVelocity?(l.hasAngularVelocity=!0,l.angularVelocity.copy(s.angularVelocity)):l.hasAngularVelocity=!1));a!==null&&(r=t.getPose(e.targetRaySpace,n),r===null&&s!==null&&(r=s),r!==null&&(a.matrix.fromArray(r.transform.matrix),a.matrix.decompose(a.position,a.rotation,a.scale),a.matrixWorldNeedsUpdate=!0,r.linearVelocity?(a.hasLinearVelocity=!0,a.linearVelocity.copy(r.linearVelocity)):a.hasLinearVelocity=!1,r.angularVelocity?(a.hasAngularVelocity=!0,a.angularVelocity.copy(r.angularVelocity)):a.hasAngularVelocity=!1,this.dispatchEvent(Om)))}return a!==null&&(a.visible=r!==null),l!==null&&(l.visible=s!==null),u!==null&&(u.visible=o!==null),this}_getHandJoint(e,t){if(e.joints[t.jointName]===void 0){const n=new Ot;n.matrixAutoUpdate=!1,n.visible=!1,e.joints[t.jointName]=n,e.add(n)}return e.joints[t.jointName]}}const Bm=`
void main() {

	gl_Position = vec4( position, 1.0 );

}`,km=`
uniform sampler2DArray depthColor;
uniform float depthWidth;
uniform float depthHeight;

void main() {

	vec2 coord = vec2( gl_FragCoord.x / depthWidth, gl_FragCoord.y / depthHeight );

	if ( coord.x >= 1.0 ) {

		gl_FragDepth = texture( depthColor, vec3( coord.x - 1.0, coord.y, 1 ) ).r;

	} else {

		gl_FragDepth = texture( depthColor, vec3( coord.x, coord.y, 0 ) ).r;

	}

}`;class zm{constructor(){this.texture=null,this.mesh=null,this.depthNear=0,this.depthFar=0}init(e,t,n){if(this.texture===null){const r=new Gt,s=e.properties.get(r);s.__webglTexture=t.texture,(t.depthNear!==n.depthNear||t.depthFar!==n.depthFar)&&(this.depthNear=t.depthNear,this.depthFar=t.depthFar),this.texture=r}}getMesh(e){if(this.texture!==null&&this.mesh===null){const t=e.cameras[0].viewport,n=new At({vertexShader:Bm,fragmentShader:km,uniforms:{depthColor:{value:this.texture},depthWidth:{value:t.z},depthHeight:{value:t.w}}});this.mesh=new zt(new Ki(20,20),n)}return this.mesh}reset(){this.texture=null,this.mesh=null}getDepthTexture(){return this.texture}}class Hm extends qi{constructor(e,t){super();const n=this;let r=null,s=1,o=null,a="local-floor",l=1,u=null,c=null,h=null,d=null,m=null,_=null;const M=new zm,p=t.getContextAttributes();let f=null,T=null;const w=[],x=[],L=new it;let C=null;const b=new ln;b.viewport=new St;const A=new ln;A.viewport=new St;const v=[b,A],g=new ah;let y=null,P=null;this.cameraAutoUpdate=!0,this.enabled=!1,this.isPresenting=!1,this.getController=function(F){let j=w[F];return j===void 0&&(j=new Xs,w[F]=j),j.getTargetRaySpace()},this.getControllerGrip=function(F){let j=w[F];return j===void 0&&(j=new Xs,w[F]=j),j.getGripSpace()},this.getHand=function(F){let j=w[F];return j===void 0&&(j=new Xs,w[F]=j),j.getHandSpace()};function U(F){const j=x.indexOf(F.inputSource);if(j===-1)return;const le=w[j];le!==void 0&&(le.update(F.inputSource,F.frame,u||o),le.dispatchEvent({type:F.type,data:F.inputSource}))}function B(){r.removeEventListener("select",U),r.removeEventListener("selectstart",U),r.removeEventListener("selectend",U),r.removeEventListener("squeeze",U),r.removeEventListener("squeezestart",U),r.removeEventListener("squeezeend",U),r.removeEventListener("end",B),r.removeEventListener("inputsourceschange",V);for(let F=0;F<w.length;F++){const j=x[F];j!==null&&(x[F]=null,w[F].disconnect(j))}y=null,P=null,M.reset(),e.setRenderTarget(f),m=null,d=null,h=null,r=null,T=null,ne.stop(),n.isPresenting=!1,e.setPixelRatio(C),e.setSize(L.width,L.height,!1),n.dispatchEvent({type:"sessionend"})}this.setFramebufferScaleFactor=function(F){s=F,n.isPresenting===!0&&console.warn("THREE.WebXRManager: Cannot change framebuffer scale while presenting.")},this.setReferenceSpaceType=function(F){a=F,n.isPresenting===!0&&console.warn("THREE.WebXRManager: Cannot change reference space type while presenting.")},this.getReferenceSpace=function(){return u||o},this.setReferenceSpace=function(F){u=F},this.getBaseLayer=function(){return d!==null?d:m},this.getBinding=function(){return h},this.getFrame=function(){return _},this.getSession=function(){return r},this.setSession=async function(F){if(r=F,r!==null){if(f=e.getRenderTarget(),r.addEventListener("select",U),r.addEventListener("selectstart",U),r.addEventListener("selectend",U),r.addEventListener("squeeze",U),r.addEventListener("squeezestart",U),r.addEventListener("squeezeend",U),r.addEventListener("end",B),r.addEventListener("inputsourceschange",V),p.xrCompatible!==!0&&await t.makeXRCompatible(),C=e.getPixelRatio(),e.getSize(L),r.enabledFeatures!==void 0&&r.enabledFeatures.includes("layers")){let le=null,ce=null,pe=null;p.depth&&(pe=p.stencil?t.DEPTH24_STENCIL8:t.DEPTH_COMPONENT24,le=p.stencil?Gi:Ni,ce=p.stencil?Hi:hi);const ye={colorFormat:t.RGBA8,depthFormat:pe,scaleFactor:s};h=new XRWebGLBinding(r,t),d=h.createProjectionLayer(ye),r.updateRenderState({layers:[d]}),e.setPixelRatio(1),e.setSize(d.textureWidth,d.textureHeight,!1),T=new fi(d.textureWidth,d.textureHeight,{format:tn,type:Sn,depthTexture:new zl(d.textureWidth,d.textureHeight,ce,void 0,void 0,void 0,void 0,void 0,void 0,le),stencilBuffer:p.stencil,colorSpace:e.outputColorSpace,samples:p.antialias?4:0,resolveDepthBuffer:d.ignoreDepthValues===!1})}else{const le={antialias:p.antialias,alpha:!0,depth:p.depth,stencil:p.stencil,framebufferScaleFactor:s};m=new XRWebGLLayer(r,t,le),r.updateRenderState({baseLayer:m}),e.setPixelRatio(1),e.setSize(m.framebufferWidth,m.framebufferHeight,!1),T=new fi(m.framebufferWidth,m.framebufferHeight,{format:tn,type:Sn,colorSpace:e.outputColorSpace,stencilBuffer:p.stencil})}T.isXRRenderTarget=!0,this.setFoveation(l),u=null,o=await r.requestReferenceSpace(a),ne.setContext(r),ne.start(),n.isPresenting=!0,n.dispatchEvent({type:"sessionstart"})}},this.getEnvironmentBlendMode=function(){if(r!==null)return r.environmentBlendMode},this.getDepthTexture=function(){return M.getDepthTexture()};function V(F){for(let j=0;j<F.removed.length;j++){const le=F.removed[j],ce=x.indexOf(le);ce>=0&&(x[ce]=null,w[ce].disconnect(le))}for(let j=0;j<F.added.length;j++){const le=F.added[j];let ce=x.indexOf(le);if(ce===-1){for(let ye=0;ye<w.length;ye++)if(ye>=x.length){x.push(le),ce=ye;break}else if(x[ye]===null){x[ye]=le,ce=ye;break}if(ce===-1)break}const pe=w[ce];pe&&pe.connect(le)}}const W=new X,oe=new X;function D(F,j,le){W.setFromMatrixPosition(j.matrixWorld),oe.setFromMatrixPosition(le.matrixWorld);const ce=W.distanceTo(oe),pe=j.projectionMatrix.elements,ye=le.projectionMatrix.elements,Q=pe[14]/(pe[10]-1),Ne=pe[14]/(pe[10]+1),Re=(pe[9]+1)/pe[5],te=(pe[9]-1)/pe[5],I=(pe[8]-1)/pe[0],fe=(ye[8]+1)/ye[0],be=Q*I,_e=Q*fe,xe=ce/(-I+fe),Me=xe*-I;if(j.matrixWorld.decompose(F.position,F.quaternion,F.scale),F.translateX(Me),F.translateZ(xe),F.matrixWorld.compose(F.position,F.quaternion,F.scale),F.matrixWorldInverse.copy(F.matrixWorld).invert(),pe[10]===-1)F.projectionMatrix.copy(j.projectionMatrix),F.projectionMatrixInverse.copy(j.projectionMatrixInverse);else{const ae=Q+xe,R=Ne+xe,S=be-Me,H=_e+(ce-Me),ie=Re*Ne/R*ae,re=te*Ne/R*ae;F.projectionMatrix.makePerspective(S,H,ie,re,ae,R),F.projectionMatrixInverse.copy(F.projectionMatrix).invert()}}function N(F,j){j===null?F.matrixWorld.copy(F.matrix):F.matrixWorld.multiplyMatrices(j.matrixWorld,F.matrix),F.matrixWorldInverse.copy(F.matrixWorld).invert()}this.updateCamera=function(F){if(r===null)return;let j=F.near,le=F.far;M.texture!==null&&(M.depthNear>0&&(j=M.depthNear),M.depthFar>0&&(le=M.depthFar)),g.near=A.near=b.near=j,g.far=A.far=b.far=le,(y!==g.near||P!==g.far)&&(r.updateRenderState({depthNear:g.near,depthFar:g.far}),y=g.near,P=g.far),b.layers.mask=F.layers.mask|2,A.layers.mask=F.layers.mask|4,g.layers.mask=b.layers.mask|A.layers.mask;const ce=F.parent,pe=g.cameras;N(g,ce);for(let ye=0;ye<pe.length;ye++)N(pe[ye],ce);pe.length===2?D(g,b,A):g.projectionMatrix.copy(b.projectionMatrix),$(F,g,ce)};function $(F,j,le){le===null?F.matrix.copy(j.matrixWorld):(F.matrix.copy(le.matrixWorld),F.matrix.invert(),F.matrix.multiply(j.matrixWorld)),F.matrix.decompose(F.position,F.quaternion,F.scale),F.updateMatrixWorld(!0),F.projectionMatrix.copy(j.projectionMatrix),F.projectionMatrixInverse.copy(j.projectionMatrixInverse),F.isPerspectiveCamera&&(F.fov=Io*2*Math.atan(1/F.projectionMatrix.elements[5]),F.zoom=1)}this.getCamera=function(){return g},this.getFoveation=function(){if(!(d===null&&m===null))return l},this.setFoveation=function(F){l=F,d!==null&&(d.fixedFoveation=F),m!==null&&m.fixedFoveation!==void 0&&(m.fixedFoveation=F)},this.hasDepthSensing=function(){return M.texture!==null},this.getDepthSensingMesh=function(){return M.getMesh(g)};let Z=null;function G(F,j){if(c=j.getViewerPose(u||o),_=j,c!==null){const le=c.views;m!==null&&(e.setRenderTargetFramebuffer(T,m.framebuffer),e.setRenderTarget(T));let ce=!1;le.length!==g.cameras.length&&(g.cameras.length=0,ce=!0);for(let ye=0;ye<le.length;ye++){const Q=le[ye];let Ne=null;if(m!==null)Ne=m.getViewport(Q);else{const te=h.getViewSubImage(d,Q);Ne=te.viewport,ye===0&&(e.setRenderTargetTextures(T,te.colorTexture,d.ignoreDepthValues?void 0:te.depthStencilTexture),e.setRenderTarget(T))}let Re=v[ye];Re===void 0&&(Re=new ln,Re.layers.enable(ye),Re.viewport=new St,v[ye]=Re),Re.matrix.fromArray(Q.transform.matrix),Re.matrix.decompose(Re.position,Re.quaternion,Re.scale),Re.projectionMatrix.fromArray(Q.projectionMatrix),Re.projectionMatrixInverse.copy(Re.projectionMatrix).invert(),Re.viewport.set(Ne.x,Ne.y,Ne.width,Ne.height),ye===0&&(g.matrix.copy(Re.matrix),g.matrix.decompose(g.position,g.quaternion,g.scale)),ce===!0&&g.cameras.push(Re)}const pe=r.enabledFeatures;if(pe&&pe.includes("depth-sensing")){const ye=h.getDepthInformation(le[0]);ye&&ye.isValid&&ye.texture&&M.init(e,ye,r.renderState)}}for(let le=0;le<w.length;le++){const ce=x[le],pe=w[le];ce!==null&&pe!==void 0&&pe.update(ce,j,u||o)}Z&&Z(F,j),j.detectedPlanes&&n.dispatchEvent({type:"planesdetected",data:j}),_=null}const ne=new Hl;ne.setAnimationLoop(G),this.setAnimationLoop=function(F){Z=F},this.dispose=function(){}}}const ri=new yn,Gm=new je;function Vm(i,e){function t(p,f){p.matrixAutoUpdate===!0&&p.updateMatrix(),f.value.copy(p.matrix)}function n(p,f){f.color.getRGB(p.fogColor.value,Nl(i)),f.isFog?(p.fogNear.value=f.near,p.fogFar.value=f.far):f.isFogExp2&&(p.fogDensity.value=f.density)}function r(p,f,T,w,x){f.isMeshBasicMaterial||f.isMeshLambertMaterial?s(p,f):f.isMeshToonMaterial?(s(p,f),h(p,f)):f.isMeshPhongMaterial?(s(p,f),c(p,f)):f.isMeshStandardMaterial?(s(p,f),d(p,f),f.isMeshPhysicalMaterial&&m(p,f,x)):f.isMeshMatcapMaterial?(s(p,f),_(p,f)):f.isMeshDepthMaterial?s(p,f):f.isMeshDistanceMaterial?(s(p,f),M(p,f)):f.isMeshNormalMaterial?s(p,f):f.isLineBasicMaterial?(o(p,f),f.isLineDashedMaterial&&a(p,f)):f.isPointsMaterial?l(p,f,T,w):f.isSpriteMaterial?u(p,f):f.isShadowMaterial?(p.color.value.copy(f.color),p.opacity.value=f.opacity):f.isShaderMaterial&&(f.uniformsNeedUpdate=!1)}function s(p,f){p.opacity.value=f.opacity,f.color&&p.diffuse.value.copy(f.color),f.emissive&&p.emissive.value.copy(f.emissive).multiplyScalar(f.emissiveIntensity),f.map&&(p.map.value=f.map,t(f.map,p.mapTransform)),f.alphaMap&&(p.alphaMap.value=f.alphaMap,t(f.alphaMap,p.alphaMapTransform)),f.bumpMap&&(p.bumpMap.value=f.bumpMap,t(f.bumpMap,p.bumpMapTransform),p.bumpScale.value=f.bumpScale,f.side===$t&&(p.bumpScale.value*=-1)),f.normalMap&&(p.normalMap.value=f.normalMap,t(f.normalMap,p.normalMapTransform),p.normalScale.value.copy(f.normalScale),f.side===$t&&p.normalScale.value.negate()),f.displacementMap&&(p.displacementMap.value=f.displacementMap,t(f.displacementMap,p.displacementMapTransform),p.displacementScale.value=f.displacementScale,p.displacementBias.value=f.displacementBias),f.emissiveMap&&(p.emissiveMap.value=f.emissiveMap,t(f.emissiveMap,p.emissiveMapTransform)),f.specularMap&&(p.specularMap.value=f.specularMap,t(f.specularMap,p.specularMapTransform)),f.alphaTest>0&&(p.alphaTest.value=f.alphaTest);const T=e.get(f),w=T.envMap,x=T.envMapRotation;w&&(p.envMap.value=w,ri.copy(x),ri.x*=-1,ri.y*=-1,ri.z*=-1,w.isCubeTexture&&w.isRenderTargetTexture===!1&&(ri.y*=-1,ri.z*=-1),p.envMapRotation.value.setFromMatrix4(Gm.makeRotationFromEuler(ri)),p.flipEnvMap.value=w.isCubeTexture&&w.isRenderTargetTexture===!1?-1:1,p.reflectivity.value=f.reflectivity,p.ior.value=f.ior,p.refractionRatio.value=f.refractionRatio),f.lightMap&&(p.lightMap.value=f.lightMap,p.lightMapIntensity.value=f.lightMapIntensity,t(f.lightMap,p.lightMapTransform)),f.aoMap&&(p.aoMap.value=f.aoMap,p.aoMapIntensity.value=f.aoMapIntensity,t(f.aoMap,p.aoMapTransform))}function o(p,f){p.diffuse.value.copy(f.color),p.opacity.value=f.opacity,f.map&&(p.map.value=f.map,t(f.map,p.mapTransform))}function a(p,f){p.dashSize.value=f.dashSize,p.totalSize.value=f.dashSize+f.gapSize,p.scale.value=f.scale}function l(p,f,T,w){p.diffuse.value.copy(f.color),p.opacity.value=f.opacity,p.size.value=f.size*T,p.scale.value=w*.5,f.map&&(p.map.value=f.map,t(f.map,p.uvTransform)),f.alphaMap&&(p.alphaMap.value=f.alphaMap,t(f.alphaMap,p.alphaMapTransform)),f.alphaTest>0&&(p.alphaTest.value=f.alphaTest)}function u(p,f){p.diffuse.value.copy(f.color),p.opacity.value=f.opacity,p.rotation.value=f.rotation,f.map&&(p.map.value=f.map,t(f.map,p.mapTransform)),f.alphaMap&&(p.alphaMap.value=f.alphaMap,t(f.alphaMap,p.alphaMapTransform)),f.alphaTest>0&&(p.alphaTest.value=f.alphaTest)}function c(p,f){p.specular.value.copy(f.specular),p.shininess.value=Math.max(f.shininess,1e-4)}function h(p,f){f.gradientMap&&(p.gradientMap.value=f.gradientMap)}function d(p,f){p.metalness.value=f.metalness,f.metalnessMap&&(p.metalnessMap.value=f.metalnessMap,t(f.metalnessMap,p.metalnessMapTransform)),p.roughness.value=f.roughness,f.roughnessMap&&(p.roughnessMap.value=f.roughnessMap,t(f.roughnessMap,p.roughnessMapTransform)),f.envMap&&(p.envMapIntensity.value=f.envMapIntensity)}function m(p,f,T){p.ior.value=f.ior,f.sheen>0&&(p.sheenColor.value.copy(f.sheenColor).multiplyScalar(f.sheen),p.sheenRoughness.value=f.sheenRoughness,f.sheenColorMap&&(p.sheenColorMap.value=f.sheenColorMap,t(f.sheenColorMap,p.sheenColorMapTransform)),f.sheenRoughnessMap&&(p.sheenRoughnessMap.value=f.sheenRoughnessMap,t(f.sheenRoughnessMap,p.sheenRoughnessMapTransform))),f.clearcoat>0&&(p.clearcoat.value=f.clearcoat,p.clearcoatRoughness.value=f.clearcoatRoughness,f.clearcoatMap&&(p.clearcoatMap.value=f.clearcoatMap,t(f.clearcoatMap,p.clearcoatMapTransform)),f.clearcoatRoughnessMap&&(p.clearcoatRoughnessMap.value=f.clearcoatRoughnessMap,t(f.clearcoatRoughnessMap,p.clearcoatRoughnessMapTransform)),f.clearcoatNormalMap&&(p.clearcoatNormalMap.value=f.clearcoatNormalMap,t(f.clearcoatNormalMap,p.clearcoatNormalMapTransform),p.clearcoatNormalScale.value.copy(f.clearcoatNormalScale),f.side===$t&&p.clearcoatNormalScale.value.negate())),f.dispersion>0&&(p.dispersion.value=f.dispersion),f.iridescence>0&&(p.iridescence.value=f.iridescence,p.iridescenceIOR.value=f.iridescenceIOR,p.iridescenceThicknessMinimum.value=f.iridescenceThicknessRange[0],p.iridescenceThicknessMaximum.value=f.iridescenceThicknessRange[1],f.iridescenceMap&&(p.iridescenceMap.value=f.iridescenceMap,t(f.iridescenceMap,p.iridescenceMapTransform)),f.iridescenceThicknessMap&&(p.iridescenceThicknessMap.value=f.iridescenceThicknessMap,t(f.iridescenceThicknessMap,p.iridescenceThicknessMapTransform))),f.transmission>0&&(p.transmission.value=f.transmission,p.transmissionSamplerMap.value=T.texture,p.transmissionSamplerSize.value.set(T.width,T.height),f.transmissionMap&&(p.transmissionMap.value=f.transmissionMap,t(f.transmissionMap,p.transmissionMapTransform)),p.thickness.value=f.thickness,f.thicknessMap&&(p.thicknessMap.value=f.thicknessMap,t(f.thicknessMap,p.thicknessMapTransform)),p.attenuationDistance.value=f.attenuationDistance,p.attenuationColor.value.copy(f.attenuationColor)),f.anisotropy>0&&(p.anisotropyVector.value.set(f.anisotropy*Math.cos(f.anisotropyRotation),f.anisotropy*Math.sin(f.anisotropyRotation)),f.anisotropyMap&&(p.anisotropyMap.value=f.anisotropyMap,t(f.anisotropyMap,p.anisotropyMapTransform))),p.specularIntensity.value=f.specularIntensity,p.specularColor.value.copy(f.specularColor),f.specularColorMap&&(p.specularColorMap.value=f.specularColorMap,t(f.specularColorMap,p.specularColorMapTransform)),f.specularIntensityMap&&(p.specularIntensityMap.value=f.specularIntensityMap,t(f.specularIntensityMap,p.specularIntensityMapTransform))}function _(p,f){f.matcap&&(p.matcap.value=f.matcap)}function M(p,f){const T=e.get(f).light;p.referencePosition.value.setFromMatrixPosition(T.matrixWorld),p.nearDistance.value=T.shadow.camera.near,p.farDistance.value=T.shadow.camera.far}return{refreshFogUniforms:n,refreshMaterialUniforms:r}}function Wm(i,e,t,n){let r={},s={},o=[];const a=i.getParameter(i.MAX_UNIFORM_BUFFER_BINDINGS);function l(T,w){const x=w.program;n.uniformBlockBinding(T,x)}function u(T,w){let x=r[T.id];x===void 0&&(_(T),x=c(T),r[T.id]=x,T.addEventListener("dispose",p));const L=w.program;n.updateUBOMapping(T,L);const C=e.render.frame;s[T.id]!==C&&(d(T),s[T.id]=C)}function c(T){const w=h();T.__bindingPointIndex=w;const x=i.createBuffer(),L=T.__size,C=T.usage;return i.bindBuffer(i.UNIFORM_BUFFER,x),i.bufferData(i.UNIFORM_BUFFER,L,C),i.bindBuffer(i.UNIFORM_BUFFER,null),i.bindBufferBase(i.UNIFORM_BUFFER,w,x),x}function h(){for(let T=0;T<a;T++)if(o.indexOf(T)===-1)return o.push(T),T;return console.error("THREE.WebGLRenderer: Maximum number of simultaneously usable uniforms groups reached."),0}function d(T){const w=r[T.id],x=T.uniforms,L=T.__cache;i.bindBuffer(i.UNIFORM_BUFFER,w);for(let C=0,b=x.length;C<b;C++){const A=Array.isArray(x[C])?x[C]:[x[C]];for(let v=0,g=A.length;v<g;v++){const y=A[v];if(m(y,C,v,L)===!0){const P=y.__offset,U=Array.isArray(y.value)?y.value:[y.value];let B=0;for(let V=0;V<U.length;V++){const W=U[V],oe=M(W);typeof W=="number"||typeof W=="boolean"?(y.__data[0]=W,i.bufferSubData(i.UNIFORM_BUFFER,P+B,y.__data)):W.isMatrix3?(y.__data[0]=W.elements[0],y.__data[1]=W.elements[1],y.__data[2]=W.elements[2],y.__data[3]=0,y.__data[4]=W.elements[3],y.__data[5]=W.elements[4],y.__data[6]=W.elements[5],y.__data[7]=0,y.__data[8]=W.elements[6],y.__data[9]=W.elements[7],y.__data[10]=W.elements[8],y.__data[11]=0):(W.toArray(y.__data,B),B+=oe.storage/Float32Array.BYTES_PER_ELEMENT)}i.bufferSubData(i.UNIFORM_BUFFER,P,y.__data)}}}i.bindBuffer(i.UNIFORM_BUFFER,null)}function m(T,w,x,L){const C=T.value,b=w+"_"+x;if(L[b]===void 0)return typeof C=="number"||typeof C=="boolean"?L[b]=C:L[b]=C.clone(),!0;{const A=L[b];if(typeof C=="number"||typeof C=="boolean"){if(A!==C)return L[b]=C,!0}else if(A.equals(C)===!1)return A.copy(C),!0}return!1}function _(T){const w=T.uniforms;let x=0;const L=16;for(let b=0,A=w.length;b<A;b++){const v=Array.isArray(w[b])?w[b]:[w[b]];for(let g=0,y=v.length;g<y;g++){const P=v[g],U=Array.isArray(P.value)?P.value:[P.value];for(let B=0,V=U.length;B<V;B++){const W=U[B],oe=M(W),D=x%L,N=D%oe.boundary,$=D+N;x+=N,$!==0&&L-$<oe.storage&&(x+=L-$),P.__data=new Float32Array(oe.storage/Float32Array.BYTES_PER_ELEMENT),P.__offset=x,x+=oe.storage}}}const C=x%L;return C>0&&(x+=L-C),T.__size=x,T.__cache={},this}function M(T){const w={boundary:0,storage:0};return typeof T=="number"||typeof T=="boolean"?(w.boundary=4,w.storage=4):T.isVector2?(w.boundary=8,w.storage=8):T.isVector3||T.isColor?(w.boundary=16,w.storage=12):T.isVector4?(w.boundary=16,w.storage=16):T.isMatrix3?(w.boundary=48,w.storage=48):T.isMatrix4?(w.boundary=64,w.storage=64):T.isTexture?console.warn("THREE.WebGLRenderer: Texture samplers can not be part of an uniforms group."):console.warn("THREE.WebGLRenderer: Unsupported uniform value type.",T),w}function p(T){const w=T.target;w.removeEventListener("dispose",p);const x=o.indexOf(w.__bindingPointIndex);o.splice(x,1),i.deleteBuffer(r[w.id]),delete r[w.id],delete s[w.id]}function f(){for(const T in r)i.deleteBuffer(r[T]);o=[],r={},s={}}return{bind:l,update:u,dispose:f}}class Xm{constructor(e={}){const{canvas:t=Au(),context:n=null,depth:r=!0,stencil:s=!1,alpha:o=!1,antialias:a=!1,premultipliedAlpha:l=!0,preserveDrawingBuffer:u=!1,powerPreference:c="default",failIfMajorPerformanceCaveat:h=!1,reverseDepthBuffer:d=!1}=e;this.isWebGLRenderer=!0;let m;if(n!==null){if(typeof WebGLRenderingContext<"u"&&n instanceof WebGLRenderingContext)throw new Error("THREE.WebGLRenderer: WebGL 1 is not supported since r163.");m=n.getContextAttributes().alpha}else m=o;const _=new Uint32Array(4),M=new Int32Array(4);let p=null,f=null;const T=[],w=[];this.domElement=t,this.debug={checkShaderErrors:!0,onShaderError:null},this.autoClear=!0,this.autoClearColor=!0,this.autoClearDepth=!0,this.autoClearStencil=!0,this.sortObjects=!0,this.clippingPlanes=[],this.localClippingEnabled=!1,this._outputColorSpace=Kt,this.toneMapping=Fn,this.toneMappingExposure=1;const x=this;let L=!1,C=0,b=0,A=null,v=-1,g=null;const y=new St,P=new St;let U=null;const B=new ut(0);let V=0,W=t.width,oe=t.height,D=1,N=null,$=null;const Z=new St(0,0,W,oe),G=new St(0,0,W,oe);let ne=!1;const F=new kl;let j=!1,le=!1;this.transmissionResolutionScale=1;const ce=new je,pe=new je,ye=new X,Q=new St,Ne={background:null,fog:null,environment:null,overrideMaterial:null,isScene:!0};let Re=!1;function te(){return A===null?D:1}let I=n;function fe(E,k){return t.getContext(E,k)}try{const E={alpha:!0,depth:r,stencil:s,antialias:a,premultipliedAlpha:l,preserveDrawingBuffer:u,powerPreference:c,failIfMajorPerformanceCaveat:h};if("setAttribute"in t&&t.setAttribute("data-engine",`three.js r${Ho}`),t.addEventListener("webglcontextlost",se,!1),t.addEventListener("webglcontextrestored",we,!1),t.addEventListener("webglcontextcreationerror",Se,!1),I===null){const k="webgl2";if(I=fe(k,E),I===null)throw fe(k)?new Error("Error creating WebGL context with your selected attributes."):new Error("Error creating WebGL context.")}}catch(E){throw console.error("THREE.WebGLRenderer: "+E.message),E}let be,_e,xe,Me,ae,R,S,H,ie,re,ee,Ie,de,me,Ve,ue,Ae,Le,De,Ee,Ke,We,ct,O;function ge(){be=new ep(I),be.init(),We=new Nm(I,be),_e=new Kd(I,be,e,We),xe=new Um(I,be),_e.reverseDepthBuffer&&d&&xe.buffers.depth.setReversed(!0),Me=new ip(I),ae=new Sm,R=new Fm(I,be,xe,ae,_e,We,Me),S=new jd(x),H=new Qd(x),ie=new ch(I),ct=new qd(I,ie),re=new tp(I,ie,Me,ct),ee=new sp(I,re,ie,Me),De=new rp(I,_e,R),ue=new $d(ae),Ie=new Mm(x,S,H,be,_e,ct,ue),de=new Vm(x,ae),me=new Em,Ve=new Cm(be),Le=new Xd(x,S,H,xe,ee,m,l),Ae=new Dm(x,ee,_e),O=new Wm(I,Me,_e,xe),Ee=new Yd(I,be,Me),Ke=new np(I,be,Me),Me.programs=Ie.programs,x.capabilities=_e,x.extensions=be,x.properties=ae,x.renderLists=me,x.shadowMap=Ae,x.state=xe,x.info=Me}ge();const J=new Hm(x,I);this.xr=J,this.getContext=function(){return I},this.getContextAttributes=function(){return I.getContextAttributes()},this.forceContextLoss=function(){const E=be.get("WEBGL_lose_context");E&&E.loseContext()},this.forceContextRestore=function(){const E=be.get("WEBGL_lose_context");E&&E.restoreContext()},this.getPixelRatio=function(){return D},this.setPixelRatio=function(E){E!==void 0&&(D=E,this.setSize(W,oe,!1))},this.getSize=function(E){return E.set(W,oe)},this.setSize=function(E,k,q=!0){if(J.isPresenting){console.warn("THREE.WebGLRenderer: Can't change size while VR device is presenting.");return}W=E,oe=k,t.width=Math.floor(E*D),t.height=Math.floor(k*D),q===!0&&(t.style.width=E+"px",t.style.height=k+"px"),this.setViewport(0,0,E,k)},this.getDrawingBufferSize=function(E){return E.set(W*D,oe*D).floor()},this.setDrawingBufferSize=function(E,k,q){W=E,oe=k,D=q,t.width=Math.floor(E*q),t.height=Math.floor(k*q),this.setViewport(0,0,E,k)},this.getCurrentViewport=function(E){return E.copy(y)},this.getViewport=function(E){return E.copy(Z)},this.setViewport=function(E,k,q,Y){E.isVector4?Z.set(E.x,E.y,E.z,E.w):Z.set(E,k,q,Y),xe.viewport(y.copy(Z).multiplyScalar(D).round())},this.getScissor=function(E){return E.copy(G)},this.setScissor=function(E,k,q,Y){E.isVector4?G.set(E.x,E.y,E.z,E.w):G.set(E,k,q,Y),xe.scissor(P.copy(G).multiplyScalar(D).round())},this.getScissorTest=function(){return ne},this.setScissorTest=function(E){xe.setScissorTest(ne=E)},this.setOpaqueSort=function(E){N=E},this.setTransparentSort=function(E){$=E},this.getClearColor=function(E){return E.copy(Le.getClearColor())},this.setClearColor=function(){Le.setClearColor.apply(Le,arguments)},this.getClearAlpha=function(){return Le.getClearAlpha()},this.setClearAlpha=function(){Le.setClearAlpha.apply(Le,arguments)},this.clear=function(E=!0,k=!0,q=!0){let Y=0;if(E){let z=!1;if(A!==null){const he=A.texture.format;z=he===Ko||he===Yo||he===qo}if(z){const he=A.texture.type,Te=he===Sn||he===hi||he===dr||he===Hi||he===Vo||he===Wo,Ce=Le.getClearColor(),Pe=Le.getClearAlpha(),ze=Ce.r,Ge=Ce.g,Be=Ce.b;Te?(_[0]=ze,_[1]=Ge,_[2]=Be,_[3]=Pe,I.clearBufferuiv(I.COLOR,0,_)):(M[0]=ze,M[1]=Ge,M[2]=Be,M[3]=Pe,I.clearBufferiv(I.COLOR,0,M))}else Y|=I.COLOR_BUFFER_BIT}k&&(Y|=I.DEPTH_BUFFER_BIT),q&&(Y|=I.STENCIL_BUFFER_BIT,this.state.buffers.stencil.setMask(4294967295)),I.clear(Y)},this.clearColor=function(){this.clear(!0,!1,!1)},this.clearDepth=function(){this.clear(!1,!0,!1)},this.clearStencil=function(){this.clear(!1,!1,!0)},this.dispose=function(){t.removeEventListener("webglcontextlost",se,!1),t.removeEventListener("webglcontextrestored",we,!1),t.removeEventListener("webglcontextcreationerror",Se,!1),Le.dispose(),me.dispose(),Ve.dispose(),ae.dispose(),S.dispose(),H.dispose(),ee.dispose(),ct.dispose(),O.dispose(),Ie.dispose(),J.dispose(),J.removeEventListener("sessionstart",ji),J.removeEventListener("sessionend",Zi),vn.stop()};function se(E){E.preventDefault(),console.log("THREE.WebGLRenderer: Context Lost."),L=!0}function we(){console.log("THREE.WebGLRenderer: Context Restored."),L=!1;const E=Me.autoReset,k=Ae.enabled,q=Ae.autoUpdate,Y=Ae.needsUpdate,z=Ae.type;ge(),Me.autoReset=E,Ae.enabled=k,Ae.autoUpdate=q,Ae.needsUpdate=Y,Ae.type=z}function Se(E){console.error("THREE.WebGLRenderer: A WebGL context could not be created. Reason: ",E.statusMessage)}function He(E){const k=E.target;k.removeEventListener("dispose",He),pt(k)}function pt(E){bt(E),ae.remove(E)}function bt(E){const k=ae.get(E).programs;k!==void 0&&(k.forEach(function(q){Ie.releaseProgram(q)}),E.isShaderMaterial&&Ie.releaseShaderCache(E))}this.renderBufferDirect=function(E,k,q,Y,z,he){k===null&&(k=Ne);const Te=z.isMesh&&z.matrixWorld.determinant()<0,Ce=wn(E,k,q,Y,z);xe.setMaterial(Y,Te);let Pe=q.index,ze=1;if(Y.wireframe===!0){if(Pe=re.getWireframeAttribute(q),Pe===void 0)return;ze=2}const Ge=q.drawRange,Be=q.attributes.position;let Qe=Ge.start*ze,at=(Ge.start+Ge.count)*ze;he!==null&&(Qe=Math.max(Qe,he.start*ze),at=Math.min(at,(he.start+he.count)*ze)),Pe!==null?(Qe=Math.max(Qe,0),at=Math.min(at,Pe.count)):Be!=null&&(Qe=Math.max(Qe,0),at=Math.min(at,Be.count));const yt=at-Qe;if(yt<0||yt===1/0)return;ct.setup(z,Y,Ce,q,Pe);let vt,tt=Ee;if(Pe!==null&&(vt=ie.get(Pe),tt=Ke,tt.setIndex(vt)),z.isMesh)Y.wireframe===!0?(xe.setLineWidth(Y.wireframeLinewidth*te()),tt.setMode(I.LINES)):tt.setMode(I.TRIANGLES);else if(z.isLine){let ke=Y.linewidth;ke===void 0&&(ke=1),xe.setLineWidth(ke*te()),z.isLineSegments?tt.setMode(I.LINES):z.isLineLoop?tt.setMode(I.LINE_LOOP):tt.setMode(I.LINE_STRIP)}else z.isPoints?tt.setMode(I.POINTS):z.isSprite&&tt.setMode(I.TRIANGLES);if(z.isBatchedMesh)if(z._multiDrawInstances!==null)tt.renderMultiDrawInstances(z._multiDrawStarts,z._multiDrawCounts,z._multiDrawCount,z._multiDrawInstances);else if(be.get("WEBGL_multi_draw"))tt.renderMultiDraw(z._multiDrawStarts,z._multiDrawCounts,z._multiDrawCount);else{const ke=z._multiDrawStarts,Lt=z._multiDrawCounts,lt=z._multiDrawCount,un=Pe?ie.get(Pe).bytesPerElement:1,mi=ae.get(Y).currentProgram.getUniforms();for(let Zt=0;Zt<lt;Zt++)mi.setValue(I,"_gl_DrawID",Zt),tt.render(ke[Zt]/un,Lt[Zt])}else if(z.isInstancedMesh)tt.renderInstances(Qe,yt,z.count);else if(q.isInstancedBufferGeometry){const ke=q._maxInstanceCount!==void 0?q._maxInstanceCount:1/0,Lt=Math.min(q.instanceCount,ke);tt.renderInstances(Qe,yt,Lt)}else tt.render(Qe,yt)};function et(E,k,q){E.transparent===!0&&E.side===pn&&E.forceSinglePass===!1?(E.side=$t,E.needsUpdate=!0,It(E,k,q),E.side=On,E.needsUpdate=!0,It(E,k,q),E.side=pn):It(E,k,q)}this.compile=function(E,k,q=null){q===null&&(q=E),f=Ve.get(q),f.init(k),w.push(f),q.traverseVisible(function(z){z.isLight&&z.layers.test(k.layers)&&(f.pushLight(z),z.castShadow&&f.pushShadow(z))}),E!==q&&E.traverseVisible(function(z){z.isLight&&z.layers.test(k.layers)&&(f.pushLight(z),z.castShadow&&f.pushShadow(z))}),f.setupLights();const Y=new Set;return E.traverse(function(z){if(!(z.isMesh||z.isPoints||z.isLine||z.isSprite))return;const he=z.material;if(he)if(Array.isArray(he))for(let Te=0;Te<he.length;Te++){const Ce=he[Te];et(Ce,q,z),Y.add(Ce)}else et(he,q,z),Y.add(he)}),w.pop(),f=null,Y},this.compileAsync=function(E,k,q=null){const Y=this.compile(E,k,q);return new Promise(z=>{function he(){if(Y.forEach(function(Te){ae.get(Te).currentProgram.isReady()&&Y.delete(Te)}),Y.size===0){z(E);return}setTimeout(he,10)}be.get("KHR_parallel_shader_compile")!==null?he():setTimeout(he,10)})};let Vt=null;function rn(E){Vt&&Vt(E)}function ji(){vn.stop()}function Zi(){vn.start()}const vn=new Hl;vn.setAnimationLoop(rn),typeof self<"u"&&vn.setContext(self),this.setAnimationLoop=function(E){Vt=E,J.setAnimationLoop(E),E===null?vn.stop():vn.start()},J.addEventListener("sessionstart",ji),J.addEventListener("sessionend",Zi),this.render=function(E,k){if(k!==void 0&&k.isCamera!==!0){console.error("THREE.WebGLRenderer.render: camera is not an instance of THREE.Camera.");return}if(L===!0)return;if(E.matrixWorldAutoUpdate===!0&&E.updateMatrixWorld(),k.parent===null&&k.matrixWorldAutoUpdate===!0&&k.updateMatrixWorld(),J.enabled===!0&&J.isPresenting===!0&&(J.cameraAutoUpdate===!0&&J.updateCamera(k),k=J.getCamera()),E.isScene===!0&&E.onBeforeRender(x,E,k,A),f=Ve.get(E,w.length),f.init(k),w.push(f),pe.multiplyMatrices(k.projectionMatrix,k.matrixWorldInverse),F.setFromProjectionMatrix(pe),le=this.localClippingEnabled,j=ue.init(this.clippingPlanes,le),p=me.get(E,T.length),p.init(),T.push(p),J.enabled===!0&&J.isPresenting===!0){const he=x.xr.getDepthSensingMesh();he!==null&&pi(he,k,-1/0,x.sortObjects)}pi(E,k,0,x.sortObjects),p.finish(),x.sortObjects===!0&&p.sort(N,$),Re=J.enabled===!1||J.isPresenting===!1||J.hasDepthSensing()===!1,Re&&Le.addToRenderList(p,E),this.info.render.frame++,j===!0&&ue.beginShadows();const q=f.state.shadowsArray;Ae.render(q,E,k),j===!0&&ue.endShadows(),this.info.autoReset===!0&&this.info.reset();const Y=p.opaque,z=p.transmissive;if(f.setupLights(),k.isArrayCamera){const he=k.cameras;if(z.length>0)for(let Te=0,Ce=he.length;Te<Ce;Te++){const Pe=he[Te];Ue(Y,z,E,Pe)}Re&&Le.render(E);for(let Te=0,Ce=he.length;Te<Ce;Te++){const Pe=he[Te];K(p,E,Pe,Pe.viewport)}}else z.length>0&&Ue(Y,z,E,k),Re&&Le.render(E),K(p,E,k);A!==null&&b===0&&(R.updateMultisampleRenderTarget(A),R.updateRenderTargetMipmap(A)),E.isScene===!0&&E.onAfterRender(x,E,k),ct.resetDefaultState(),v=-1,g=null,w.pop(),w.length>0?(f=w[w.length-1],j===!0&&ue.setGlobalState(x.clippingPlanes,f.state.camera)):f=null,T.pop(),T.length>0?p=T[T.length-1]:p=null};function pi(E,k,q,Y){if(E.visible===!1)return;if(E.layers.test(k.layers)){if(E.isGroup)q=E.renderOrder;else if(E.isLOD)E.autoUpdate===!0&&E.update(k);else if(E.isLight)f.pushLight(E),E.castShadow&&f.pushShadow(E);else if(E.isSprite){if(!E.frustumCulled||F.intersectsSprite(E)){Y&&Q.setFromMatrixPosition(E.matrixWorld).applyMatrix4(pe);const Te=ee.update(E),Ce=E.material;Ce.visible&&p.push(E,Te,Ce,q,Q.z,null)}}else if((E.isMesh||E.isLine||E.isPoints)&&(!E.frustumCulled||F.intersectsObject(E))){const Te=ee.update(E),Ce=E.material;if(Y&&(E.boundingSphere!==void 0?(E.boundingSphere===null&&E.computeBoundingSphere(),Q.copy(E.boundingSphere.center)):(Te.boundingSphere===null&&Te.computeBoundingSphere(),Q.copy(Te.boundingSphere.center)),Q.applyMatrix4(E.matrixWorld).applyMatrix4(pe)),Array.isArray(Ce)){const Pe=Te.groups;for(let ze=0,Ge=Pe.length;ze<Ge;ze++){const Be=Pe[ze],Qe=Ce[Be.materialIndex];Qe&&Qe.visible&&p.push(E,Te,Qe,q,Q.z,Be)}}else Ce.visible&&p.push(E,Te,Ce,q,Q.z,null)}}const he=E.children;for(let Te=0,Ce=he.length;Te<Ce;Te++)pi(he[Te],k,q,Y)}function K(E,k,q,Y){const z=E.opaque,he=E.transmissive,Te=E.transparent;f.setupLightsView(q),j===!0&&ue.setGlobalState(x.clippingPlanes,q),Y&&xe.viewport(y.copy(Y)),z.length>0&&Xe(z,k,q),he.length>0&&Xe(he,k,q),Te.length>0&&Xe(Te,k,q),xe.buffers.depth.setTest(!0),xe.buffers.depth.setMask(!0),xe.buffers.color.setMask(!0),xe.setPolygonOffset(!1)}function Ue(E,k,q,Y){if((q.isScene===!0?q.overrideMaterial:null)!==null)return;f.state.transmissionRenderTarget[Y.id]===void 0&&(f.state.transmissionRenderTarget[Y.id]=new fi(1,1,{generateMipmaps:!0,type:be.has("EXT_color_buffer_half_float")||be.has("EXT_color_buffer_float")?mr:Sn,minFilter:Kn,samples:4,stencilBuffer:s,resolveDepthBuffer:!1,resolveStencilBuffer:!1,colorSpace:nt.workingColorSpace}));const he=f.state.transmissionRenderTarget[Y.id],Te=Y.viewport||y;he.setSize(Te.z*x.transmissionResolutionScale,Te.w*x.transmissionResolutionScale);const Ce=x.getRenderTarget();x.setRenderTarget(he),x.getClearColor(B),V=x.getClearAlpha(),V<1&&x.setClearColor(16777215,.5),x.clear(),Re&&Le.render(q);const Pe=x.toneMapping;x.toneMapping=Fn;const ze=Y.viewport;if(Y.viewport!==void 0&&(Y.viewport=void 0),f.setupLightsView(Y),j===!0&&ue.setGlobalState(x.clippingPlanes,Y),Xe(E,q,Y),R.updateMultisampleRenderTarget(he),R.updateRenderTargetMipmap(he),be.has("WEBGL_multisampled_render_to_texture")===!1){let Ge=!1;for(let Be=0,Qe=k.length;Be<Qe;Be++){const at=k[Be],yt=at.object,vt=at.geometry,tt=at.material,ke=at.group;if(tt.side===pn&&yt.layers.test(Y.layers)){const Lt=tt.side;tt.side=$t,tt.needsUpdate=!0,st(yt,q,Y,vt,tt,ke),tt.side=Lt,tt.needsUpdate=!0,Ge=!0}}Ge===!0&&(R.updateMultisampleRenderTarget(he),R.updateRenderTargetMipmap(he))}x.setRenderTarget(Ce),x.setClearColor(B,V),ze!==void 0&&(Y.viewport=ze),x.toneMapping=Pe}function Xe(E,k,q){const Y=k.isScene===!0?k.overrideMaterial:null;for(let z=0,he=E.length;z<he;z++){const Te=E[z],Ce=Te.object,Pe=Te.geometry,ze=Y===null?Te.material:Y,Ge=Te.group;Ce.layers.test(q.layers)&&st(Ce,k,q,Pe,ze,Ge)}}function st(E,k,q,Y,z,he){E.onBeforeRender(x,k,q,Y,z,he),E.modelViewMatrix.multiplyMatrices(q.matrixWorldInverse,E.matrixWorld),E.normalMatrix.getNormalMatrix(E.modelViewMatrix),z.onBeforeRender(x,k,q,Y,E,he),z.transparent===!0&&z.side===pn&&z.forceSinglePass===!1?(z.side=$t,z.needsUpdate=!0,x.renderBufferDirect(q,k,Y,z,E,he),z.side=On,z.needsUpdate=!0,x.renderBufferDirect(q,k,Y,z,E,he),z.side=pn):x.renderBufferDirect(q,k,Y,z,E,he),E.onAfterRender(x,k,q,Y,z,he)}function It(E,k,q){k.isScene!==!0&&(k=Ne);const Y=ae.get(E),z=f.state.lights,he=f.state.shadowsArray,Te=z.state.version,Ce=Ie.getParameters(E,z.state,he,k,q),Pe=Ie.getProgramCacheKey(Ce);let ze=Y.programs;Y.environment=E.isMeshStandardMaterial?k.environment:null,Y.fog=k.fog,Y.envMap=(E.isMeshStandardMaterial?H:S).get(E.envMap||Y.environment),Y.envMapRotation=Y.environment!==null&&E.envMap===null?k.environmentRotation:E.envMapRotation,ze===void 0&&(E.addEventListener("dispose",He),ze=new Map,Y.programs=ze);let Ge=ze.get(Pe);if(Ge!==void 0){if(Y.currentProgram===Ge&&Y.lightsStateVersion===Te)return Ut(E,Ce),Ge}else Ce.uniforms=Ie.getUniforms(E),E.onBeforeCompile(Ce,x),Ge=Ie.acquireProgram(Ce,Pe),ze.set(Pe,Ge),Y.uniforms=Ce.uniforms;const Be=Y.uniforms;return(!E.isShaderMaterial&&!E.isRawShaderMaterial||E.clipping===!0)&&(Be.clippingPlanes=ue.uniform),Ut(E,Ce),Y.needsLights=Tn(E),Y.lightsStateVersion=Te,Y.needsLights&&(Be.ambientLightColor.value=z.state.ambient,Be.lightProbe.value=z.state.probe,Be.directionalLights.value=z.state.directional,Be.directionalLightShadows.value=z.state.directionalShadow,Be.spotLights.value=z.state.spot,Be.spotLightShadows.value=z.state.spotShadow,Be.rectAreaLights.value=z.state.rectArea,Be.ltc_1.value=z.state.rectAreaLTC1,Be.ltc_2.value=z.state.rectAreaLTC2,Be.pointLights.value=z.state.point,Be.pointLightShadows.value=z.state.pointShadow,Be.hemisphereLights.value=z.state.hemi,Be.directionalShadowMap.value=z.state.directionalShadowMap,Be.directionalShadowMatrix.value=z.state.directionalShadowMatrix,Be.spotShadowMap.value=z.state.spotShadowMap,Be.spotLightMatrix.value=z.state.spotLightMatrix,Be.spotLightMap.value=z.state.spotLightMap,Be.pointShadowMap.value=z.state.pointShadowMap,Be.pointShadowMatrix.value=z.state.pointShadowMatrix),Y.currentProgram=Ge,Y.uniformsList=null,Ge}function ot(E){if(E.uniformsList===null){const k=E.currentProgram.getUniforms();E.uniformsList=es.seqWithValue(k.seq,E.uniforms)}return E.uniformsList}function Ut(E,k){const q=ae.get(E);q.outputColorSpace=k.outputColorSpace,q.batching=k.batching,q.batchingColor=k.batchingColor,q.instancing=k.instancing,q.instancingColor=k.instancingColor,q.instancingMorph=k.instancingMorph,q.skinning=k.skinning,q.morphTargets=k.morphTargets,q.morphNormals=k.morphNormals,q.morphColors=k.morphColors,q.morphTargetsCount=k.morphTargetsCount,q.numClippingPlanes=k.numClippingPlanes,q.numIntersection=k.numClipIntersection,q.vertexAlphas=k.vertexAlphas,q.vertexTangents=k.vertexTangents,q.toneMapping=k.toneMapping}function wn(E,k,q,Y,z){k.isScene!==!0&&(k=Ne),R.resetTextureUnits();const he=k.fog,Te=Y.isMeshStandardMaterial?k.environment:null,Ce=A===null?x.outputColorSpace:A.isXRRenderTarget===!0?A.texture.colorSpace:Vi,Pe=(Y.isMeshStandardMaterial?H:S).get(Y.envMap||Te),ze=Y.vertexColors===!0&&!!q.attributes.color&&q.attributes.color.itemSize===4,Ge=!!q.attributes.tangent&&(!!Y.normalMap||Y.anisotropy>0),Be=!!q.morphAttributes.position,Qe=!!q.morphAttributes.normal,at=!!q.morphAttributes.color;let yt=Fn;Y.toneMapped&&(A===null||A.isXRRenderTarget===!0)&&(yt=x.toneMapping);const vt=q.morphAttributes.position||q.morphAttributes.normal||q.morphAttributes.color,tt=vt!==void 0?vt.length:0,ke=ae.get(Y),Lt=f.state.lights;if(j===!0&&(le===!0||E!==g)){const Bt=E===g&&Y.id===v;ue.setState(Y,E,Bt)}let lt=!1;Y.version===ke.__version?(ke.needsLights&&ke.lightsStateVersion!==Lt.state.version||ke.outputColorSpace!==Ce||z.isBatchedMesh&&ke.batching===!1||!z.isBatchedMesh&&ke.batching===!0||z.isBatchedMesh&&ke.batchingColor===!0&&z.colorTexture===null||z.isBatchedMesh&&ke.batchingColor===!1&&z.colorTexture!==null||z.isInstancedMesh&&ke.instancing===!1||!z.isInstancedMesh&&ke.instancing===!0||z.isSkinnedMesh&&ke.skinning===!1||!z.isSkinnedMesh&&ke.skinning===!0||z.isInstancedMesh&&ke.instancingColor===!0&&z.instanceColor===null||z.isInstancedMesh&&ke.instancingColor===!1&&z.instanceColor!==null||z.isInstancedMesh&&ke.instancingMorph===!0&&z.morphTexture===null||z.isInstancedMesh&&ke.instancingMorph===!1&&z.morphTexture!==null||ke.envMap!==Pe||Y.fog===!0&&ke.fog!==he||ke.numClippingPlanes!==void 0&&(ke.numClippingPlanes!==ue.numPlanes||ke.numIntersection!==ue.numIntersection)||ke.vertexAlphas!==ze||ke.vertexTangents!==Ge||ke.morphTargets!==Be||ke.morphNormals!==Qe||ke.morphColors!==at||ke.toneMapping!==yt||ke.morphTargetsCount!==tt)&&(lt=!0):(lt=!0,ke.__version=Y.version);let un=ke.currentProgram;lt===!0&&(un=It(Y,k,z));let mi=!1,Zt=!1,Ji=!1;const mt=un.getUniforms(),sn=ke.uniforms;if(xe.useProgram(un.program)&&(mi=!0,Zt=!0,Ji=!0),Y.id!==v&&(v=Y.id,Zt=!0),mi||g!==E){xe.buffers.depth.getReversed()?(ce.copy(E.projectionMatrix),Cu(ce),Pu(ce),mt.setValue(I,"projectionMatrix",ce)):mt.setValue(I,"projectionMatrix",E.projectionMatrix),mt.setValue(I,"viewMatrix",E.matrixWorldInverse);const Wt=mt.map.cameraPosition;Wt!==void 0&&Wt.setValue(I,ye.setFromMatrixPosition(E.matrixWorld)),_e.logarithmicDepthBuffer&&mt.setValue(I,"logDepthBufFC",2/(Math.log(E.far+1)/Math.LN2)),(Y.isMeshPhongMaterial||Y.isMeshToonMaterial||Y.isMeshLambertMaterial||Y.isMeshBasicMaterial||Y.isMeshStandardMaterial||Y.isShaderMaterial)&&mt.setValue(I,"isOrthographic",E.isOrthographicCamera===!0),g!==E&&(g=E,Zt=!0,Ji=!0)}if(z.isSkinnedMesh){mt.setOptional(I,z,"bindMatrix"),mt.setOptional(I,z,"bindMatrixInverse");const Bt=z.skeleton;Bt&&(Bt.boneTexture===null&&Bt.computeBoneTexture(),mt.setValue(I,"boneTexture",Bt.boneTexture,R))}z.isBatchedMesh&&(mt.setOptional(I,z,"batchingTexture"),mt.setValue(I,"batchingTexture",z._matricesTexture,R),mt.setOptional(I,z,"batchingIdTexture"),mt.setValue(I,"batchingIdTexture",z._indirectTexture,R),mt.setOptional(I,z,"batchingColorTexture"),z._colorsTexture!==null&&mt.setValue(I,"batchingColorTexture",z._colorsTexture,R));const on=q.morphAttributes;if((on.position!==void 0||on.normal!==void 0||on.color!==void 0)&&De.update(z,q,un),(Zt||ke.receiveShadow!==z.receiveShadow)&&(ke.receiveShadow=z.receiveShadow,mt.setValue(I,"receiveShadow",z.receiveShadow)),Y.isMeshGouraudMaterial&&Y.envMap!==null&&(sn.envMap.value=Pe,sn.flipEnvMap.value=Pe.isCubeTexture&&Pe.isRenderTargetTexture===!1?-1:1),Y.isMeshStandardMaterial&&Y.envMap===null&&k.environment!==null&&(sn.envMapIntensity.value=k.environmentIntensity),Zt&&(mt.setValue(I,"toneMappingExposure",x.toneMappingExposure),ke.needsLights&&jt(sn,Ji),he&&Y.fog===!0&&de.refreshFogUniforms(sn,he),de.refreshMaterialUniforms(sn,Y,D,oe,f.state.transmissionRenderTarget[E.id]),es.upload(I,ot(ke),sn,R)),Y.isShaderMaterial&&Y.uniformsNeedUpdate===!0&&(es.upload(I,ot(ke),sn,R),Y.uniformsNeedUpdate=!1),Y.isSpriteMaterial&&mt.setValue(I,"center",z.center),mt.setValue(I,"modelViewMatrix",z.modelViewMatrix),mt.setValue(I,"normalMatrix",z.normalMatrix),mt.setValue(I,"modelMatrix",z.matrixWorld),Y.isShaderMaterial||Y.isRawShaderMaterial){const Bt=Y.uniformsGroups;for(let Wt=0,ds=Bt.length;Wt<ds;Wt++){const Jn=Bt[Wt];O.update(Jn,un),O.bind(Jn,un)}}return un}function jt(E,k){E.ambientLightColor.needsUpdate=k,E.lightProbe.needsUpdate=k,E.directionalLights.needsUpdate=k,E.directionalLightShadows.needsUpdate=k,E.pointLights.needsUpdate=k,E.pointLightShadows.needsUpdate=k,E.spotLights.needsUpdate=k,E.spotLightShadows.needsUpdate=k,E.rectAreaLights.needsUpdate=k,E.hemisphereLights.needsUpdate=k}function Tn(E){return E.isMeshLambertMaterial||E.isMeshToonMaterial||E.isMeshPhongMaterial||E.isMeshStandardMaterial||E.isShadowMaterial||E.isShaderMaterial&&E.lights===!0}this.getActiveCubeFace=function(){return C},this.getActiveMipmapLevel=function(){return b},this.getRenderTarget=function(){return A},this.setRenderTargetTextures=function(E,k,q){ae.get(E.texture).__webglTexture=k,ae.get(E.depthTexture).__webglTexture=q;const Y=ae.get(E);Y.__hasExternalTextures=!0,Y.__autoAllocateDepthBuffer=q===void 0,Y.__autoAllocateDepthBuffer||be.has("WEBGL_multisampled_render_to_texture")===!0&&(console.warn("THREE.WebGLRenderer: Render-to-texture extension was disabled because an external texture was provided"),Y.__useRenderToTexture=!1)},this.setRenderTargetFramebuffer=function(E,k){const q=ae.get(E);q.__webglFramebuffer=k,q.__useDefaultFramebuffer=k===void 0};const gt=I.createFramebuffer();this.setRenderTarget=function(E,k=0,q=0){A=E,C=k,b=q;let Y=!0,z=null,he=!1,Te=!1;if(E){const Pe=ae.get(E);if(Pe.__useDefaultFramebuffer!==void 0)xe.bindFramebuffer(I.FRAMEBUFFER,null),Y=!1;else if(Pe.__webglFramebuffer===void 0)R.setupRenderTarget(E);else if(Pe.__hasExternalTextures)R.rebindTextures(E,ae.get(E.texture).__webglTexture,ae.get(E.depthTexture).__webglTexture);else if(E.depthBuffer){const Be=E.depthTexture;if(Pe.__boundDepthTexture!==Be){if(Be!==null&&ae.has(Be)&&(E.width!==Be.image.width||E.height!==Be.image.height))throw new Error("WebGLRenderTarget: Attached DepthTexture is initialized to the incorrect size.");R.setupDepthRenderbuffer(E)}}const ze=E.texture;(ze.isData3DTexture||ze.isDataArrayTexture||ze.isCompressedArrayTexture)&&(Te=!0);const Ge=ae.get(E).__webglFramebuffer;E.isWebGLCubeRenderTarget?(Array.isArray(Ge[k])?z=Ge[k][q]:z=Ge[k],he=!0):E.samples>0&&R.useMultisampledRTT(E)===!1?z=ae.get(E).__webglMultisampledFramebuffer:Array.isArray(Ge)?z=Ge[q]:z=Ge,y.copy(E.viewport),P.copy(E.scissor),U=E.scissorTest}else y.copy(Z).multiplyScalar(D).floor(),P.copy(G).multiplyScalar(D).floor(),U=ne;if(q!==0&&(z=gt),xe.bindFramebuffer(I.FRAMEBUFFER,z)&&Y&&xe.drawBuffers(E,z),xe.viewport(y),xe.scissor(P),xe.setScissorTest(U),he){const Pe=ae.get(E.texture);I.framebufferTexture2D(I.FRAMEBUFFER,I.COLOR_ATTACHMENT0,I.TEXTURE_CUBE_MAP_POSITIVE_X+k,Pe.__webglTexture,q)}else if(Te){const Pe=ae.get(E.texture),ze=k;I.framebufferTextureLayer(I.FRAMEBUFFER,I.COLOR_ATTACHMENT0,Pe.__webglTexture,q,ze)}else if(E!==null&&q!==0){const Pe=ae.get(E.texture);I.framebufferTexture2D(I.FRAMEBUFFER,I.COLOR_ATTACHMENT0,I.TEXTURE_2D,Pe.__webglTexture,q)}v=-1},this.readRenderTargetPixels=function(E,k,q,Y,z,he,Te){if(!(E&&E.isWebGLRenderTarget)){console.error("THREE.WebGLRenderer.readRenderTargetPixels: renderTarget is not THREE.WebGLRenderTarget.");return}let Ce=ae.get(E).__webglFramebuffer;if(E.isWebGLCubeRenderTarget&&Te!==void 0&&(Ce=Ce[Te]),Ce){xe.bindFramebuffer(I.FRAMEBUFFER,Ce);try{const Pe=E.texture,ze=Pe.format,Ge=Pe.type;if(!_e.textureFormatReadable(ze)){console.error("THREE.WebGLRenderer.readRenderTargetPixels: renderTarget is not in RGBA or implementation defined format.");return}if(!_e.textureTypeReadable(Ge)){console.error("THREE.WebGLRenderer.readRenderTargetPixels: renderTarget is not in UnsignedByteType or implementation defined type.");return}k>=0&&k<=E.width-Y&&q>=0&&q<=E.height-z&&I.readPixels(k,q,Y,z,We.convert(ze),We.convert(Ge),he)}finally{const Pe=A!==null?ae.get(A).__webglFramebuffer:null;xe.bindFramebuffer(I.FRAMEBUFFER,Pe)}}},this.readRenderTargetPixelsAsync=async function(E,k,q,Y,z,he,Te){if(!(E&&E.isWebGLRenderTarget))throw new Error("THREE.WebGLRenderer.readRenderTargetPixels: renderTarget is not THREE.WebGLRenderTarget.");let Ce=ae.get(E).__webglFramebuffer;if(E.isWebGLCubeRenderTarget&&Te!==void 0&&(Ce=Ce[Te]),Ce){const Pe=E.texture,ze=Pe.format,Ge=Pe.type;if(!_e.textureFormatReadable(ze))throw new Error("THREE.WebGLRenderer.readRenderTargetPixelsAsync: renderTarget is not in RGBA or implementation defined format.");if(!_e.textureTypeReadable(Ge))throw new Error("THREE.WebGLRenderer.readRenderTargetPixelsAsync: renderTarget is not in UnsignedByteType or implementation defined type.");if(k>=0&&k<=E.width-Y&&q>=0&&q<=E.height-z){xe.bindFramebuffer(I.FRAMEBUFFER,Ce);const Be=I.createBuffer();I.bindBuffer(I.PIXEL_PACK_BUFFER,Be),I.bufferData(I.PIXEL_PACK_BUFFER,he.byteLength,I.STREAM_READ),I.readPixels(k,q,Y,z,We.convert(ze),We.convert(Ge),0);const Qe=A!==null?ae.get(A).__webglFramebuffer:null;xe.bindFramebuffer(I.FRAMEBUFFER,Qe);const at=I.fenceSync(I.SYNC_GPU_COMMANDS_COMPLETE,0);return I.flush(),await Ru(I,at,4),I.bindBuffer(I.PIXEL_PACK_BUFFER,Be),I.getBufferSubData(I.PIXEL_PACK_BUFFER,0,he),I.deleteBuffer(Be),I.deleteSync(at),he}else throw new Error("THREE.WebGLRenderer.readRenderTargetPixelsAsync: requested read bounds are out of range.")}},this.copyFramebufferToTexture=function(E,k=null,q=0){E.isTexture!==!0&&(Ii("WebGLRenderer: copyFramebufferToTexture function signature has changed."),k=arguments[0]||null,E=arguments[1]);const Y=Math.pow(2,-q),z=Math.floor(E.image.width*Y),he=Math.floor(E.image.height*Y),Te=k!==null?k.x:0,Ce=k!==null?k.y:0;R.setTexture2D(E,0),I.copyTexSubImage2D(I.TEXTURE_2D,q,0,0,Te,Ce,z,he),xe.unbindTexture()};const Bn=I.createFramebuffer(),kn=I.createFramebuffer();this.copyTextureToTexture=function(E,k,q=null,Y=null,z=0,he=null){E.isTexture!==!0&&(Ii("WebGLRenderer: copyTextureToTexture function signature has changed."),Y=arguments[0]||null,E=arguments[1],k=arguments[2],he=arguments[3]||0,q=null),he===null&&(z!==0?(Ii("WebGLRenderer: copyTextureToTexture function signature has changed to support src and dst mipmap levels."),he=z,z=0):he=0);let Te,Ce,Pe,ze,Ge,Be,Qe,at,yt;const vt=E.isCompressedTexture?E.mipmaps[he]:E.image;if(q!==null)Te=q.max.x-q.min.x,Ce=q.max.y-q.min.y,Pe=q.isBox3?q.max.z-q.min.z:1,ze=q.min.x,Ge=q.min.y,Be=q.isBox3?q.min.z:0;else{const on=Math.pow(2,-z);Te=Math.floor(vt.width*on),Ce=Math.floor(vt.height*on),E.isDataArrayTexture?Pe=vt.depth:E.isData3DTexture?Pe=Math.floor(vt.depth*on):Pe=1,ze=0,Ge=0,Be=0}Y!==null?(Qe=Y.x,at=Y.y,yt=Y.z):(Qe=0,at=0,yt=0);const tt=We.convert(k.format),ke=We.convert(k.type);let Lt;k.isData3DTexture?(R.setTexture3D(k,0),Lt=I.TEXTURE_3D):k.isDataArrayTexture||k.isCompressedArrayTexture?(R.setTexture2DArray(k,0),Lt=I.TEXTURE_2D_ARRAY):(R.setTexture2D(k,0),Lt=I.TEXTURE_2D),I.pixelStorei(I.UNPACK_FLIP_Y_WEBGL,k.flipY),I.pixelStorei(I.UNPACK_PREMULTIPLY_ALPHA_WEBGL,k.premultiplyAlpha),I.pixelStorei(I.UNPACK_ALIGNMENT,k.unpackAlignment);const lt=I.getParameter(I.UNPACK_ROW_LENGTH),un=I.getParameter(I.UNPACK_IMAGE_HEIGHT),mi=I.getParameter(I.UNPACK_SKIP_PIXELS),Zt=I.getParameter(I.UNPACK_SKIP_ROWS),Ji=I.getParameter(I.UNPACK_SKIP_IMAGES);I.pixelStorei(I.UNPACK_ROW_LENGTH,vt.width),I.pixelStorei(I.UNPACK_IMAGE_HEIGHT,vt.height),I.pixelStorei(I.UNPACK_SKIP_PIXELS,ze),I.pixelStorei(I.UNPACK_SKIP_ROWS,Ge),I.pixelStorei(I.UNPACK_SKIP_IMAGES,Be);const mt=E.isDataArrayTexture||E.isData3DTexture,sn=k.isDataArrayTexture||k.isData3DTexture;if(E.isDepthTexture){const on=ae.get(E),Bt=ae.get(k),Wt=ae.get(on.__renderTarget),ds=ae.get(Bt.__renderTarget);xe.bindFramebuffer(I.READ_FRAMEBUFFER,Wt.__webglFramebuffer),xe.bindFramebuffer(I.DRAW_FRAMEBUFFER,ds.__webglFramebuffer);for(let Jn=0;Jn<Pe;Jn++)mt&&(I.framebufferTextureLayer(I.READ_FRAMEBUFFER,I.COLOR_ATTACHMENT0,ae.get(E).__webglTexture,z,Be+Jn),I.framebufferTextureLayer(I.DRAW_FRAMEBUFFER,I.COLOR_ATTACHMENT0,ae.get(k).__webglTexture,he,yt+Jn)),I.blitFramebuffer(ze,Ge,Te,Ce,Qe,at,Te,Ce,I.DEPTH_BUFFER_BIT,I.NEAREST);xe.bindFramebuffer(I.READ_FRAMEBUFFER,null),xe.bindFramebuffer(I.DRAW_FRAMEBUFFER,null)}else if(z!==0||E.isRenderTargetTexture||ae.has(E)){const on=ae.get(E),Bt=ae.get(k);xe.bindFramebuffer(I.READ_FRAMEBUFFER,Bn),xe.bindFramebuffer(I.DRAW_FRAMEBUFFER,kn);for(let Wt=0;Wt<Pe;Wt++)mt?I.framebufferTextureLayer(I.READ_FRAMEBUFFER,I.COLOR_ATTACHMENT0,on.__webglTexture,z,Be+Wt):I.framebufferTexture2D(I.READ_FRAMEBUFFER,I.COLOR_ATTACHMENT0,I.TEXTURE_2D,on.__webglTexture,z),sn?I.framebufferTextureLayer(I.DRAW_FRAMEBUFFER,I.COLOR_ATTACHMENT0,Bt.__webglTexture,he,yt+Wt):I.framebufferTexture2D(I.DRAW_FRAMEBUFFER,I.COLOR_ATTACHMENT0,I.TEXTURE_2D,Bt.__webglTexture,he),z!==0?I.blitFramebuffer(ze,Ge,Te,Ce,Qe,at,Te,Ce,I.COLOR_BUFFER_BIT,I.NEAREST):sn?I.copyTexSubImage3D(Lt,he,Qe,at,yt+Wt,ze,Ge,Te,Ce):I.copyTexSubImage2D(Lt,he,Qe,at,ze,Ge,Te,Ce);xe.bindFramebuffer(I.READ_FRAMEBUFFER,null),xe.bindFramebuffer(I.DRAW_FRAMEBUFFER,null)}else sn?E.isDataTexture||E.isData3DTexture?I.texSubImage3D(Lt,he,Qe,at,yt,Te,Ce,Pe,tt,ke,vt.data):k.isCompressedArrayTexture?I.compressedTexSubImage3D(Lt,he,Qe,at,yt,Te,Ce,Pe,tt,vt.data):I.texSubImage3D(Lt,he,Qe,at,yt,Te,Ce,Pe,tt,ke,vt):E.isDataTexture?I.texSubImage2D(I.TEXTURE_2D,he,Qe,at,Te,Ce,tt,ke,vt.data):E.isCompressedTexture?I.compressedTexSubImage2D(I.TEXTURE_2D,he,Qe,at,vt.width,vt.height,tt,vt.data):I.texSubImage2D(I.TEXTURE_2D,he,Qe,at,Te,Ce,tt,ke,vt);I.pixelStorei(I.UNPACK_ROW_LENGTH,lt),I.pixelStorei(I.UNPACK_IMAGE_HEIGHT,un),I.pixelStorei(I.UNPACK_SKIP_PIXELS,mi),I.pixelStorei(I.UNPACK_SKIP_ROWS,Zt),I.pixelStorei(I.UNPACK_SKIP_IMAGES,Ji),he===0&&k.generateMipmaps&&I.generateMipmap(Lt),xe.unbindTexture()},this.copyTextureToTexture3D=function(E,k,q=null,Y=null,z=0){return E.isTexture!==!0&&(Ii("WebGLRenderer: copyTextureToTexture3D function signature has changed."),q=arguments[0]||null,Y=arguments[1]||null,E=arguments[2],k=arguments[3],z=arguments[4]||0),Ii('WebGLRenderer: copyTextureToTexture3D function has been deprecated. Use "copyTextureToTexture" instead.'),this.copyTextureToTexture(E,k,q,Y,z)},this.initRenderTarget=function(E){ae.get(E).__webglFramebuffer===void 0&&R.setupRenderTarget(E)},this.initTexture=function(E){E.isCubeTexture?R.setTextureCube(E,0):E.isData3DTexture?R.setTexture3D(E,0):E.isDataArrayTexture||E.isCompressedArrayTexture?R.setTexture2DArray(E,0):R.setTexture2D(E,0),xe.unbindTexture()},this.resetState=function(){C=0,b=0,A=null,xe.reset(),ct.reset()},typeof __THREE_DEVTOOLS__<"u"&&__THREE_DEVTOOLS__.dispatchEvent(new CustomEvent("observe",{detail:this}))}get coordinateSystem(){return Un}get outputColorSpace(){return this._outputColorSpace}set outputColorSpace(e){this._outputColorSpace=e;const t=this.getContext();t.drawingBufferColorspace=nt._getDrawingBufferColorSpace(e),t.unpackColorSpace=nt._getUnpackColorSpace()}}const No=512,qm=96,ql=.5,Ym=[112,152,74],Km=[46,72,44],$m=.77;function Qa(i,e){const t=e?Km:Ym,n=[0,1,2].map(s=>i[s]+(t[s]-i[s])*.86),r=.299*n[0]+.587*n[1]+.114*n[2];return n.map(s=>Math.round(r+(s-r)*$m))}function jm(i=No,e=5200,t=7){let n=t>>>0;const r=()=>{n=n+1831565813>>>0;let h=Math.imul(n^n>>>15,1|n);return h=h+Math.imul(h^h>>>7,61|h)^h,((h^h>>>14)>>>0)/4294967296},s=new Float32Array(i*i).fill(.16),o=new Float32Array(i*i).fill(.35),a=i/512;for(let h=0;h<e;h+=1){const d=h/e,m=(34+r()*34)*a,_=(1.5+r()*1.7)*a;let M=r()*i,p=r()*i;const f=Math.sin(M/i*2*Math.PI)*.7+Math.cos(p/i*2*Math.PI*2)*.5;let T=Math.PI/2+f+(r()-.5)*1.9;const w=(r()-.5)*1.5/m,x=.24+.5*d+(r()-.5)*.2,L=r();for(let C=0;C<m;C+=.7){const b=C/m,A=_*(1-b)*(.55+.9*Math.min(1,b*4))+.35,v=-Math.sin(T),g=Math.cos(T);for(let y=-A;y<=A;y+=.6){const P=(Math.round(M+v*y)%i+i)%i,U=(Math.round(p+g*y)%i+i)%i;s[U*i+P]=Math.max(0,Math.min(1,x*(.6+.55*b)+(y>0?.05:-.03))),o[U*i+P]=L}M+=Math.cos(T)*.7,p+=Math.sin(T)*.7,T+=w*.7}}let l=0;for(const h of s)l+=h;const u=ql/(l/s.length),c=new Uint8Array(i*i*4);for(let h=0;h<s.length;h+=1)c[h*4]=Math.round(Math.min(1,s[h]*u)*255),c[h*4+1]=Math.round(o[h]*255),c[h*4+2]=128,c[h*4+3]=255;return c}const En=`
uniform vec3 uSun;
uniform vec3 uSunCol;
uniform vec3 uSkyCol;
uniform vec3 uBounce;
uniform vec3 uFogCol;
uniform vec2 uFog;
uniform vec3 uAir;
uniform float uRim;
uniform float uDpr;
/* r8 Part 4: a subtle edge accent — surfaces turning away from the eye darken a little, so low-poly silhouettes read crisp. */
vec3 rimmed(vec3 c, vec3 n, vec3 wp) {
  float v = 1.0 - abs(dot(n, normalize(cameraPosition - wp)));
  return c * (1.0 - uRim * v * v * v);
}
vec3 shade(vec3 c, vec3 n, float ao) {
  float d = max(dot(n, uSun), 0.0);
  vec3 hemi = mix(uBounce, uSkyCol, n.y * 0.5 + 0.5);
  return c * (hemi * ao + uSunCol * d * mix(0.55, 1.0, ao));
}
vec3 fogged(vec3 c, vec3 wp) {
  float dd = distance(wp, cameraPosition);
  float f = smoothstep(uFog.x, uFog.y, dd);
  /* r8 Part 3: aerial perspective — what lies far behind the target fades a little towards the sky (hills stand out in layers). */
  float a = smoothstep(uAir.x, uAir.y, dd) * uAir.z;
  return mix(c, uFogCol, max(f, a));
}
`,Yl=`
uniform float uAmp;
uniform float uAmpM;
uniform sampler2D uHeight;
uniform vec3 uHGrid;
uniform vec2 uHN;
uniform sampler2D uHeightF;
uniform vec3 uHGridF;
uniform vec2 uHNF;
uniform vec4 uHFBox;
float hOf(sampler2D tx, ivec2 p) { vec3 v = texelFetch(tx, p, 0).rgb; return v.x + v.y * uAmp + v.z * uAmpM; }
float triH(sampler2D tx, vec3 grid, vec2 n, vec2 g) {
  vec2 f = clamp((g - grid.xy) / grid.z, vec2(0.0), n - 1.001);
  vec2 ij = floor(f);
  vec2 uv = f - ij;
  ivec2 p = ivec2(ij);
  float ha = hOf(tx, p), hb = hOf(tx, p + ivec2(1, 0)), hc = hOf(tx, p + ivec2(0, 1));
  if (uv.x + uv.y <= 1.0) return ha + uv.x * (hb - ha) + uv.y * (hc - ha);
  float hd = hOf(tx, p + ivec2(1, 1));
  return hd + (1.0 - uv.x) * (hc - hd) + (1.0 - uv.y) * (hb - hd);
}
/* r8 Part 4: inside the finer patch near the camera its own heights (as heightAt on the CPU). */
float groundH(vec2 g) {
  if (g.x >= uHFBox.x && g.y >= uHFBox.y && g.x <= uHFBox.z && g.y <= uHFBox.w) return triH(uHeightF, uHGridF, uHNF, g);
  return triH(uHeight, uHGrid, uHN, g);
}
`,Zm=`
float hexEdge(vec2 p, float R) {
  vec2 qr = vec2((0.57735027 * p.x - p.y / 3.0) / R, (2.0 / 3.0 * p.y) / R);
  vec3 c = vec3(qr.x, qr.y, -qr.x - qr.y);
  vec3 rc = floor(c + 0.5);
  vec3 dd = abs(rc - c);
  if (dd.x > dd.y && dd.x > dd.z) rc.x = -rc.y - rc.z; else if (dd.y > dd.z) rc.y = -rc.x - rc.z;
  vec2 ctr = vec2(R * 1.7320508 * (rc.x + rc.y * 0.5), R * 1.5 * rc.y);
  vec2 l = abs(p - ctr);
  return R * 0.8660254 - max(l.x, dot(l, vec2(0.5, 0.8660254)));
}
`,Jm=`
attribute float aRel;
attribute float aMas;
attribute float aAo;
attribute float aDepth;
attribute float aWide;
attribute vec4 aGrad;
attribute vec2 aGradM;
uniform float uAmp;
uniform float uAmpM;
uniform float uAoK;
varying vec3 vW;
varying vec3 vN;
varying float vRel;
varying float vAo;
varying float vDepth;
varying float vInner;
void main() {
  vec3 p = position;
  /* r8 Part 3: two channels — the hills × uAmp, the massif (and the coast's bank) × uAmpM. vRel: the relief's height (world units). */
  float rel = aRel * uAmp + aMas * uAmpM;
  p.y += rel;
  vec4 w = modelMatrix * vec4(p, 1.0);
  vW = w.xyz;
  float dx = aGrad.x + aGrad.z * uAmp + aGradM.x * uAmpM, dy = aGrad.y + aGrad.w * uAmp + aGradM.y * uAmpM;
  vN = normalize(vec3(-dx, 1.0, dy));
  vRel = rel;
  vAo = 1.0 + (aAo - 1.0) * uAoK;
  vDepth = aDepth;
  vInner = aDepth - aWide;
  gl_Position = projectionMatrix * viewMatrix * w;
}
`,Qm=`
${En}
uniform sampler2D uIds;
uniform sampler2D uBorders;
uniform sampler2D uBordersF;
uniform sampler2D uIdsF;
uniform vec4 uRasterF;
uniform vec2 uRasterNF;
uniform float uReachF;
uniform sampler2D uPal;
uniform vec4 uRaster;
uniform vec2 uRasterN;
uniform float uReach;
uniform vec3 uLand;
uniform vec3 uSand;
uniform vec3 uBorderTop;
uniform vec3 uBorderSub;
uniform float uSubK;
uniform float uContourK;
uniform float uContourStep;
uniform float uAmp;
uniform float uAmpM;
uniform float uBeach;
uniform vec3 uRock;
uniform float uHill;
uniform vec3 uRevealC;
uniform float uRevealK;
uniform vec3 uScan;
uniform sampler2D uOwn;
uniform float uOwnOn;
uniform float uOwnReach;
uniform int uMetaRow;
uniform int uHoverRow;
uniform vec4 uOwnNot;
uniform vec4 uOwnMine;
uniform float uGlowPx;
uniform vec4 uPlayer;
uniform vec3 uLose;
uniform vec3 uAttn;
uniform vec3 uKnow;
uniform float uFieldK;
uniform float uPulse;
uniform float uTime;
uniform float uStation;
uniform float uLatR;
uniform vec3 uLatCol;
uniform float uMargin;
uniform sampler2D uGrass;
const float GRASS_TILE = ${qm.toFixed(1)};
const float GRASS_MEAN = ${ql.toFixed(3)};
uniform vec3 uGrassC;
/* 2026-12-24 (order §3, §7): the ring round the thing whose box is open (x, y, r, on), the glow at the next step (x, y, R, on). */
uniform vec4 uMark;
uniform vec4 uNext;
uniform vec3 uRingC;
uniform vec3 uRingK;
uniform vec3 uGlowC;
varying vec3 vW;
varying vec3 vN;
varying float vRel;
varying float vAo;
varying float vDepth;
varying float vInner;
${Zm}
${Rc}
${fl}
/*
  Feedback 2026-12-19 (phone, point 4) — PLAIN TERRAIN, clean: the land colour, a touch lighter (and a hair warmer) with height
  (hypsometric, TERRAIN_HYPSO at the top of the staircase) and a very soft mottling in two broad world-space octaves (240 / 90 units,
  ± TERRAIN_VAR) — no fine speckle, no colour drift (owner: "dirty, dull"). Calm, low contrast, reads as ground, not as a colour.
*/
vec3 plainTex(vec3 c, vec2 g) {
  if (uStation > 0.5) return c;
  vec2 q = mod(g, 4096.0);
  float m = 0.65 * vnoise(q / 240.0) + 0.35 * vnoise(mat2(0.8, -0.6, 0.6, 0.8) * q / 90.0 + 17.0);
  float hi = clamp(vRel / max(uAmp, 1.0) / 1.4, 0.0, 1.0);
  vec3 lit = c * (1.0 + TERRAIN_HYPSO * hi) + vec3(0.006, 0.003, -0.004) * hi;
  return clamp(lit * (1.0 + TERRAIN_VAR * 2.0 * (m - 0.5)), 0.0, 1.0);
}
/*
  2026-12-20 (owner) — GRASS: drawn blades (m3Grass, x: light, y: warmth) at two scales, the second turned and larger, so the tile never
  shows as a grid; x is 1 on average. Far away the mipmaps melt the blades into one calm tone.
*/
vec2 grassAt(vec2 g) {
  vec2 a = texture(uGrass, g / GRASS_TILE).rg;
  vec2 b = texture(uGrass, mat2(0.819, -0.574, 0.574, 0.819) * g / (GRASS_TILE * 1.73) + 0.37).rg;
  float w = smoothstep(0.35, 0.65, vnoise(mod(g, 4096.0) / 70.0));
  vec2 m = mix(a, b, w);
  return vec2(m.x / GRASS_MEAN, m.y);
}
/* 2026-12-19 (map round 4): row0 > 0 reads the fields' ownership rows (owned, plot, contested, lost); no field: owned, whole plot. */
vec4 palOf(sampler2D ids, ivec2 t, vec2 n, int row0) {
  vec4 id = texelFetch(ids, clamp(t, ivec2(0), ivec2(n) - 1), 0);
  int leaf = int(id.r * 255.0 + 0.5) + 256 * int(id.g * 255.0 + 0.5);
  if (leaf == 0) return row0 == 0 ? vec4(uStation > 0.5 ? uLand : uGrassC, 0.0) : row0 == uHoverRow ? vec4(0.0) : vec4(1.0, 1.0, 0.0, 0.0);
  return texelFetch(uPal, ivec2(leaf % 256, row0 + leaf / 256), 0);
}
vec4 tintAt(sampler2D ids, vec2 uv, vec2 n, int row0) {
  vec2 tp = uv * n - 0.5;
  ivec2 t = ivec2(floor(tp));
  vec2 f = tp - floor(tp);
  vec4 a = mix(palOf(ids, t, n, row0), palOf(ids, t + ivec2(1, 0), n, row0), f.x);
  vec4 b = mix(palOf(ids, t + ivec2(0, 1), n, row0), palOf(ids, t + ivec2(1, 1), n, row0), f.x);
  return mix(a, b, f.y);
}
void main() {
  vec2 g = vec2(vW.x, -vW.z);
  vec2 uv = (g - uRaster.xy) / uRaster.zw;
  /* r8 Part 4: close up the finer raster of the same leaves. r9: the tints blended over the four nearest texels (the leaves now
     carry clearly different colours: no stairs along their edges). */
  vec2 uvf = (g - uRasterF.xy) / max(uRasterF.zw, vec2(1e-3));
  bool inFine = uvf.x > 0.002 && uvf.y > 0.002 && uvf.x < 0.998 && uvf.y < 0.998;
  vec4 pe = inFine ? tintAt(uIdsF, uvf, uRasterNF, 0) : tintAt(uIds, uv, uRasterN, 0);
  vec3 tint = pe.rgb;
  /* 2026-12-20: what lies under and beside the region colours is grass (the station keeps its own ground). */
  vec3 landC = uStation > 0.5 ? uLand : uGrassC;
  /* How much this is plain ground: the palette carries the grass colour there, so this grows softly while a region fades into it. */
  float plainW = (1.0 - uStation) * (1.0 - smoothstep(0.02, 0.1, distance(pe.rgb, uGrassC)));
  /* 2026-12-19 (the natural island): the tints fade out towards every edge of their region (the raster's A: the distance to it), so
     where the land runs on past the rings, or two regions meet, no hard outline is left — the border lines draw the edge. */
  float fa = inFine ? texture(uBordersF, uvf).a : texture(uBorders, uv).a;
  /* Owner 2026-12-20 ("no plain terrain around the towers"): the colour reaches every edge of its region — no pale rings round hubs,
     no pale channels between regions (only a hint lighter there). */
  tint = mix(landC, tint, mix(0.86, 1.0, smoothstep(0.0, 1.0, fa)));
  /* r9: a newly focused region is projected: a scan sweeps out from its centre; behind it its parts stand in their own colours with
     their borders, ahead of it they are still the quiet ground they were. inF: this leaf lies inside the focused region. */
  float inF = step(0.5, pe.a);
  /* 2026-12-19 (owner, evening): the hovered region (its own palette rows, faded with the outline) shows more of its hue. */
  float hov = (inFine ? tintAt(uIdsF, uvf, uRasterNF, uHoverRow) : tintAt(uIds, uv, uRasterN, uHoverRow)).r;
  /* Revised (owner): at rest the family colour is greyed (REST_C); the hover lifts it back to full and a little lighter — in a chosen
     region that is how its parts are discovered (they are not spread otherwise). */
  { float lh = dot(tint, vec3(0.299, 0.587, 0.114)); tint = clamp((vec3(lh) + (tint - vec3(lh)) * (1.0 + HOVER_LIFT * hov)) * (1.0 + 0.05 * hov), 0.0, 1.0); }
  /*
    2026-12-19 (owner, evening, revised) — PLAIN TERRAIN: ground without a region colour (outside a chosen region, Start, the land past
    the fields) is the land colour with a calm natural texture: soft mottling in three world-space octaves of value noise (150 / 45 /
    11 units, each rotated: no grid, no tiling, stable while moving), luminance ± TERRAIN_VAR at most, a faint green-brown drift over
    260 units, a touch lighter on higher ground; the hillshade, AO and contours come on top as everywhere. Not in the station look
    (its hex lattice is its ground). Rejected: a flat grey (owner: reads as "a grey colour", not as ground); a tiled photo texture
    (repeats, fights the tints and the palettes of day/night).
  */
  if (plainW > 0.001) tint = mix(tint, plainTex(tint, g), plainW);
  /* Feedback 2026-12-19 (point 10): no ownership, border or frontier spreads onto the towerless coastal margin. Owner 2026-12-20: its
     ground carries the neighbouring region's colour on (the raster's fill past the fields), quieter towards the water. */
  float inLand = uMargin > 0.0 ? smoothstep(-6.0, 4.0, vInner) : 1.0;
  float rd = distance(g, uRevealC.xy) / uRevealC.z;
  float front = uRevealK * 1.3;
  float behind = uRevealK >= 1.0 ? 1.0 : 1.0 - smoothstep(front - 0.25, front, rd);
  /* 2026-12-19: the colours ahead of the scan quieten gradually (over the first third), never at once. */
  tint = mix(tint, mix(landC, tint, 0.45), inF * (1.0 - behind) * smoothstep(0.0, 0.35, uRevealK));
  /*
    2026-12-19 (map round 4, §5) — OWNERSHIP ON THE GROUND (the palette's second half per field, faded like the tints): held — the
    full tint; contested — amber over it, a slow pulse; lost — dim (its amber outline below); not won yet — desaturated, a little
    foggy, with its plot around the seat in full colour as far as the share of mastered questions reaches (the texture's G: 0 at the
    seat … 1 at the field's edge).
  */
  vec3 shoreTint = mix(tint, landC, 0.25);
  vec4 meta = vec4(1.0, 1.0, 0.0, 0.0);
  if (uOwnOn > 0.5) {
    meta = inFine ? tintAt(uIdsF, uvf, uRasterNF, uMetaRow) : tintAt(uIds, uv, uRasterN, uMetaRow);
    float tP = texture(uOwn, uv).g;
    float plotIn = meta.g < 0.01 ? 0.0 : 1.0 - smoothstep(meta.g - 0.04, meta.g + 0.004, tP);
    /* The plot before conquest is a promise, not territory: half way only. */
    float mine = max(meta.r, plotIn * 0.5);
    /* 2026-12-19 (owner, evening; m3Own.ts — the study's winner): the region is the hue, ownership is texture and clarity. NOT MINE:
       a little less chroma and light, a slight haze, a fine diagonal hatch (screen-stable, low contrast) — a hovered region shows more
       of its hue and no hatch; MINE: clean, a little more chroma and light, a sheen if the look has one. */
    vec3 nw = shiftO(tint, mix(uOwnNot.x, 1.0, hov * 0.6), uOwnNot.y * (1.0 - hov));
    float nl = labOf(nw).x;
    vec3 notWon = mix(nw, rgbOfLab(vec3(nl, 0.0, 0.0)), uOwnNot.w);
    float ht = abs(fract((gl_FragCoord.x + gl_FragCoord.y) / (7.0 * uDpr)) - 0.5) * 2.0;
    float hatchLine = 1.0 - smoothstep(HATCH_COVER - 0.1, HATCH_COVER + 0.02, ht);
    notWon *= 1.0 - uOwnNot.z * hatchLine * (1.0 - hov);
    vec3 mineC = shiftO(tint, uOwnMine.x, uOwnMine.y);
    /* F (owner): one player colour — a light wash of it over what is mine (the region's hue still reads through). */
    if (uPlayer.w >= 0.0) mineC = mix(mineC, uPlayer.rgb, uPlayer.w * (1.0 - 0.7 * plainW));
    mineC = clamp(mineC * (1.0 + uOwnMine.z), 0.0, 1.0);
    /* 2026-12-24 (the mood: calm, nothing reads as a loss): a field no longer held is greyed, but not darkened (chroma 0.3, L −0.04; was 0.25 / −0.12). */
    vec3 lostC = shiftO(tint, 0.3, -0.04);
    vec3 base = mix(mix(notWon, lostC, meta.a), mineC, mine);
    /* 2026-12-19 (owner, evening): what I am LOSING turns red and blinks softly (~1 Hz); without motion a static red hatch instead.
       2026-12-24 (guardians order §6, "light is small, no flashes"): it breathes slowly instead (one breath in ~3.3 s, 0.3 … 0.42). */
    float pulse = 0.5 + 0.5 * sin(uTime * 1.885);
    tint = mix(base, uLose, meta.b * (uPulse > 0.5 ? mix(0.3, 0.42, pulse) : 0.34));
    if (uPulse < 0.5) tint = mix(tint, uLose * 0.7, meta.b * hatchLine * 0.6);
  }
  tint = mix(uStation > 0.5 ? uLand : shoreTint, tint, inLand);
  /*
    Feedback 2026-12-19 (phone, point 2) — the light comes from EXACTLY the drawn surface: a triangle that is flat as rasterised (its
    own normal from the screen derivatives of the world position) is lit flat, whatever its vertex normals say — a vertex normal leaning
    over a neighbouring step (central differences across a slope) no longer smears dark light onto a flat field. Sloped triangles keep
    the smooth vertex normals (facet normals there showed the mesh's saw-tooth).
  */
  vec3 fn = normalize(cross(dFdx(vW), dFdy(vW)));
  if (fn.y < 0.0) fn = -fn;
  vec3 sn = normalize(vN);
  vec3 n = normalize(mix(sn, fn, smoothstep(0.990, 0.997, fn.y)));
  /* r8 Part 3: steep ground (the coast's bank, the flanks of high hills) shows earth and rock. */
  float steep = smoothstep(0.32, 0.62, 1.0 - n.y) * smoothstep(1.0, 6.0, vDepth);
  /* 2026-12-20: the blades — full on plain ground, quieter under a region's colour (its hue stays), none on rock. */
  if (uStation < 0.5) {
    vec2 gr = grassAt(g);
    /* 2026-12-24 (the mood): the grass shows through a region's colour — blades 0.48 (was 0.34) and their warmth 0.4 under a tint
       (the mean colour stays: the blades average to 1). */
    float k = mix(0.48, 0.62, plainW) * (1.0 - steep * 0.7);
    tint *= mix(1.0, gr.x, k);
    tint *= mix(vec3(1.0), mix(vec3(0.955, 1.0, 1.015), vec3(1.055, 1.023, 0.923), gr.y), mix(0.4, 0.7, plainW));
  }
  vec3 col = mix(tint, uRock, steep * 0.25);
  /* Sand: the beach and a strip inland. */
  float sand = 1.0 - smoothstep(-2.0, 7.0, vDepth);
  col = mix(col, uSand, sand);
  /* Wet sand under the water line darker. */
  col *= mix(1.0, 0.82, 1.0 - smoothstep(-uBeach, -uBeach * 0.4, vDepth));
  /* Hillshade from a low sun (same azimuth as the sun, 30° high): flat ground keeps its colour, slopes towards it lighter, away darker. */
  vec2 hz = normalize(uSun.xz + vec2(1e-5));
  vec3 L = vec3(hz.x * 0.866, 0.5, hz.y * 0.866);
  col *= clamp(1.0 + uHill * (dot(n, L) - L.y), 0.6, 1.14);
  /* Baked light: valleys darker (AO), ridges a little lighter. 2026-12-20 (owner: "too glossy"): the land has no mirror light at all —
     what looked like gloss were bright ridges and strong sun on smooth slopes; both are held back, so the ground reads matt. */
  col *= 1.0 + max(vAo - 1.0, 0.0) * 0.35;
  float px = max(fwidth(g.x), fwidth(g.y));
  if (vDepth > 1.0) {
    vec4 b = texture(uBorders, uv);
    /* Owner 2026-12-19 (tilt glitch): far away at grazing angles a pixel spans more than the stamped reach — every line fades out
       there instead of flooding the ground with its colour. */
    float land = smoothstep(1.0, 5.0, vDepth) * (1.0 - smoothstep(0.3, 0.55, px * 2.0 * uDpr / max(uReach, 1e-3))) * inLand;
    float dTop = b.r * uReach, dSub = b.g * uReach;
    /* r8 Part 4: close up the finer field of the same segments (where it sees no border: at least its reach away). */
    if (inFine) {
      vec4 bf = texture(uBordersF, uvf);
      dTop = bf.r < 0.996 ? bf.r * uReachF : max(dTop, uReachF);
      dSub = bf.g < 0.996 ? bf.g * uReachF : max(dSub, uReachF);
    }
    /* Constant width on the screen at every zoom (CSS px × the device ratio), a one-pixel smooth edge from fwidth.
       2026-12-24 (order §5): ONE continuous, clearly visible line on every ground (also green and conquered), the top level stronger
       than sub-regions — a cool slate (m3Own.pathLook), never brown, stone or orange; no decoration. */
    float wTop = px * ${ea.top.toFixed(2)} * uDpr * 0.5;
    float aTop = 1.0 - smoothstep(wTop, wTop + px, dTop);
    float wSub = px * ${ea.sub.toFixed(2)} * uDpr * 0.5;
    /* r9: inside the focused region its parts' borders always show (once the scan has passed), a little wider. */
    wSub *= 1.0 + 0.3 * inF;
    float aSub = (1.0 - smoothstep(wSub, wSub + px, dSub)) * max(uSubK, inF * behind);
    col = mix(col, uBorderSub, aSub * ${ta.sub.toFixed(2)} * land);
    col = mix(col, uBorderTop, aTop * ${ta.top.toFixed(2)} * land);
    if (uOwnOn > 0.5) {
      /* Round 4: field borders (thin, close up), the amber outline of a lost field, the frontier of my territory at every zoom. */
      float dF = b.b * uReach;
      if (inFine) { vec4 bf = texture(uBordersF, uvf); dF = bf.b < 0.996 ? bf.b * uReachF : max(dF, uReachF); }
      float wF = px * 0.8 * uDpr * 0.5;
      float aF = (1.0 - smoothstep(wF, wF + px, dF)) * uFieldK;
      col = mix(col, uBorderSub, aF * 0.32 * land);
      /* 2026-12-24 (the mood): the outline of a lost field a fine line (1.4 px at 0.6; was 2.2 px at 0.85). */
      float wL = px * 1.4 * uDpr * 0.5;
      col = mix(col, uLose, meta.a * (1.0 - smoothstep(wL, wL + px, dF)) * 0.6 * land);
      /* 2026-12-19 (owner, evening): the frontier — ONE solid line round my whole territory (Start included), thicker than every
         region border, a soft glow on my side; at every zoom (never faded out at grazing angles: the width is capped below the stamped
         reach instead, so it cannot flood). */
      float dR = texture(uOwn, uv).r * uOwnReach;
      float landF = smoothstep(1.0, 5.0, vDepth) * inLand;
      float wR = min(px * FRONTIER_PX * uDpr * 0.5, uOwnReach * 0.45);
      float gw = min(max(px * uGlowPx * uDpr, wR), uOwnReach * 0.95);
      vec3 frontC = uPlayer.w >= 0.0 ? uPlayer.rgb : uKnow;
      col = mix(col, frontC, meta.r * (1.0 - smoothstep(0.0, gw, dR)) * uOwnMine.w * landF);
      /* Evening (study): a thin dark casing on the outer side of the player's line — told apart in greyscale and with colour blindness
         (deutan: orange-red vs an orange region or the amber hint) by lightness and shape, not by hue alone. */
      if (uPlayer.w >= 0.0) { /* 2026-12-20: capped below the stamped reach like the line itself — on slopes seen at a grazing angle it flooded whole fields dark brown. 2026-12-24 (the mood): 1 px at 0.55, a deeper shade of the orange (was 1.4 px of 0.28 × at 0.8). */ float wC = min(wR + px * 1.0 * uDpr, uOwnReach * 0.7); col = mix(col, frontC * 0.42, (1.0 - meta.r) * (1.0 - smoothstep(wC, min(wC + px, uOwnReach * 0.9), dR)) * 0.55 * landF); }
      col = mix(col, frontC, (1.0 - smoothstep(wR - px * 0.4, wR + px * 1.2, dR)) * 0.92 * landF);
    }
  }
  /* Contour lines of the terrain of effort: a fixed height interval (they bunch on slopes and spread on plateaus); every 4th an index line. */
  if ((uContourK > 0.0 || uStation > 0.5) && vRel > 0.3 && uAmp > 0.5) {
    float h = vRel / uContourStep;
    float f = fract(h);
    float fw = max(fwidth(h), 1e-4);
    float d = min(f, 1.0 - f) / fw;
    float major = 1.0 - step(0.5, abs(mod(floor(h + 0.5), 4.0)));
    float w = mix(0.45, 0.95, major) * uDpr;
    /* Feedback 2026-12-19 (point 4): clean lines — a darker shade of the ground itself (not grey ink), and where they would bunch
       closer than ~4 px (cliffs, grazing views) they fade out instead of hatching the slope dark. */
    float a = (1.0 - smoothstep(w, w + 1.0, d)) * max(uContourK, uStation * 0.7) * smoothstep(0.3, 3.0, vRel) * (1.0 - smoothstep(0.18, 0.4, fw));
    col = uStation > 0.5 ? mix(col, uBorderSub, a * mix(0.3, 0.5, major)) : mix(col, col * 0.8, a * mix(0.45, 0.75, major));
  }
  /*
    Round 3 part B (§3) — THE STATION'S GROUND: a faint hex lattice on the island's own cells, its lines carrying the region's tint
    a little stronger than the fill (the fill stays within its 14 %); the contours above are its only relief texture.
  */
  if (uStation > 0.5 && vDepth > 0.5) {
    float e = hexEdge(g, uLatR);
    float wl = px * 0.7 * uDpr;
    float far = 1.0 - smoothstep(0.03, 0.07, px / uLatR);
    float la = (1.0 - smoothstep(wl, wl + px, e)) * far;
    vec3 latC = uLatCol + (tint - uLand) * 3.2;
    col = mix(col, latC, la * 0.85);
  }
  vec3 c = uStation > 0.5 ? col * (0.86 + 0.14 * max(dot(n, uSun), 0.0)) : shade(col, normalize(n + vec3(0.0, 0.7, 0.0)), min(vAo, 1.0));
  /* 2026-12-24 (order §7): the thing of the next step glows softly on the ground (still: no frame is drawn for it); unlit, like the scan. */
  if (uNext.w > 0.5) { float q = 1.0 - smoothstep(0.0, 1.0, distance(g, uNext.xy) / max(uNext.z, 1.0)); c = mix(c, uGlowC, q * q * 0.6); }
  /* 2026-12-24 (order §3): a clear ring on the ground round the thing whose box is open — light, with a dark casing (every ground). */
  if (uMark.w > 0.5) {
    float dm = abs(distance(g, uMark.xy) - uMark.z);
    float wM = px * ${Cc.toFixed(2)} * uDpr * 0.5, wK = wM + px * 1.5 * uDpr;
    c = mix(c, uRingK, (1.0 - smoothstep(wK, wK + px, dm)) * 0.8);
    c = mix(c, uRingC, 1.0 - smoothstep(wM, wM + px, dm));
  }
  /* r9: the scan line of the reveal (a light front over the focused region, fading as it reaches the edge); unlit, like a projection. */
  if (uRevealK < 1.0) {
    float ring = 1.0 - smoothstep(0.0, 0.022, abs(rd - front));
    float trail = (1.0 - smoothstep(0.0, 0.2, front - rd)) * step(rd, front) * 0.16;
    c = mix(c, uScan, max(ring * 0.6, trail) * inF * (1.0 - uRevealK * 0.7));
  }
  gl_FragColor = vec4(fogged(c, vW), 1.0);
}
`,e0=`
varying vec3 vW;
void main() {
  vec4 w = modelMatrix * vec4(position, 1.0);
  vW = w.xyz;
  gl_Position = projectionMatrix * viewMatrix * w;
}
`,t0=`
${En}
uniform sampler2D uShore;
uniform vec4 uShoreBox;
uniform vec3 uWater;
uniform vec3 uSand;
uniform float uTime;
uniform float uRipple;
uniform float uBeach;
uniform float uStation;
uniform vec3 uCoast;
varying vec3 vW;
void main() {
  vec2 g = vec2(vW.x, -vW.z);
  vec2 uv = (g - uShoreBox.xy) / uShoreBox.zw;
  float d = -128.0;
  if (uv.x >= 0.0 && uv.y >= 0.0 && uv.x <= 1.0 && uv.y <= 1.0) d = texture(uShore, uv).r * 255.0 - 128.0;
  /* Round 3 part B: the station's sea is a still void with one thin coast line (no ripples, foam or glints). */
  if (uStation > 0.5) {
    float px = max(fwidth(g.x), fwidth(g.y));
    float line = 1.0 - smoothstep(px * 0.8 * uDpr, px * 0.8 * uDpr + px, abs(d + 1.5));
    gl_FragColor = vec4(fogged(mix(uWater, uCoast, line * 0.8), vW), 1.0);
    return;
  }
  /* 2026-12-24 (guardians order §6, the mood): SHALLOW, BRIGHTER WATER ALONG THE COAST THAT SLOWLY BECOMES DEEP — over the shore
     raster's whole reach (~125 units): a light shelf at the water line (water lifted towards the sand and a touch of turquoise), the
     open water's own colour a little out, deep water beyond; smooth (no ring, no band). */
  float shelf = smoothstep(-126.0, -uBeach * 0.55, d);
  float shallow = shelf * shelf * (3.0 - 2.0 * shelf);
  vec3 deep = uWater * 0.8;
  vec3 open = uWater * 0.96;
  vec3 near = mix(mix(uWater, uSand, 0.42), vec3(0.62, 0.86, 0.84) * (0.55 + 0.45 * dot(uWater, vec3(0.333))), 0.18) * 1.06;
  vec3 col = mix(mix(deep, open, smoothstep(0.0, 0.55, shallow)), near, shallow * shallow * shallow);
  float t = uTime * uRipple;
  vec3 n = normalize(vec3(sin(g.x * 0.045 + t * 0.55) * 0.05 + sin((g.x + g.y) * 0.021 - t * 0.33) * 0.04, 1.0,
                          sin(g.y * 0.052 - t * 0.42) * 0.05 + sin((g.x - g.y) * 0.017 + t * 0.27) * 0.04));
  vec3 v = normalize(cameraPosition - vW);
  float fres = pow(1.0 - max(dot(v, n), 0.0), 4.0);
  col = mix(col, uSkyCol * 1.3, fres * 0.45);
  float spec = pow(max(dot(reflect(-v, n), uSun), 0.0), 80.0);
  col += uSunCol * spec * 0.22;
  /* Foam along the water line. */
  float foam = 1.0 - smoothstep(0.0, 3.5, abs(d + uBeach * 0.55));
  col = mix(col, vec3(1.0), foam * 0.28 * shallow);
  vec3 c = col * (uSkyCol + uSunCol * 0.6);
  gl_FragColor = vec4(fogged(c, vW), 1.0);
}
`,n0=`
${Yl}
attribute vec2 aSideDir;
attribute vec4 aStyle;
attribute vec4 aCol;
attribute float aAlong;
uniform float uPxK;
varying float vAlong;
varying float vSide;
varying vec4 vStyle;
varying vec4 vCol;
varying vec3 vW;
varying vec3 vN;
void main() {
  /* r8 Part 3: position = (x, lift, −y); both edges drape on the ground itself (no edge sinks into a side slope or floats). */
  vec3 c = vec3(position.x, groundH(vec2(position.x, -position.z)) + position.y, position.z);
  vec4 vc = viewMatrix * modelMatrix * vec4(c, 1.0);
  float px = max(-vc.z, 1.0) * uPxK;
  float side = aStyle.w;
  float half_ = max(aStyle.y * 0.5, px * aCol.a);
  vec3 p = c + vec3(aSideDir.x, 0.0, -aSideDir.y) * half_ * side;
  /* Between its vertices a strip is straight while the ground bends: a little more lift where the ground is steep. */
  vec2 gq = vec2(p.x, -p.z);
  float hq = groundH(gq), sx = groundH(gq + vec2(uHGrid.z, 0.0)) - hq, sy = groundH(gq + vec2(0.0, uHGrid.z)) - hq;
  p.y = hq + position.y + 0.35 * length(vec2(sx, sy));
  /* 2026-12-24 (the mood): the ground's own normal here — a path is lit like the ground it lies on. */
  vN = normalize(vec3(-sx, uHGrid.z, sy));
  vec4 w = modelMatrix * vec4(p, 1.0);
  vW = w.xyz;
  vAlong = aAlong;
  vSide = side;
  vStyle = vec4(aStyle.x, half_ * 2.0, aStyle.z, 0.0);
  vCol = aCol;
  gl_Position = projectionMatrix * viewMatrix * w;
}
`,i0=`
${En}
${fl}
uniform float uFade;
/* 2026-12-24 (order §5): the kerb of a paved path as a factor on its stone (pathLook.kerb / pathLook.paved, per channel). */
uniform vec3 uKerb;
const float KERB_SHARE = ${Pc.toFixed(3)};
varying float vAlong;
varying float vSide;
varying vec4 vStyle;
varying vec4 vCol;
varying vec3 vW;
varying vec3 vN;
void main() {
  float w = vStyle.y;
  float edge = fwidth(vSide);
  /* 2026-12-24 (guardians order §6, the mood): paths belong to the ground — a soft edge (the outer ~quarter of each side feathers
     close up; a thin path far away keeps its one-pixel edge, so it stays clearly visible). */
  /* 2026-12-24 (the owner: "not sharp — propositions"): the outer half of each side feathers (far away its middle stays full). */
  float a = 1.0 - smoothstep(1.0 - clamp(edge * 2.0, 0.5, 0.9), 1.0, abs(vSide));
  if (vStyle.x > 0.5 && vStyle.x < 1.5) {
    float period = max(w * 3.2, 7.0);
    float f = fract(vAlong / period);
    if (f > 0.58) discard;
  } else if (vStyle.x > 1.5 && vStyle.x < 2.5) {
    float period = max(w * 2.4, 5.0);
    float u = (fract(vAlong / period) - 0.5) * period;
    float r = length(vec2(u, vSide * w * 0.5));
    float rr = w * 0.5;
    a *= 1.0 - smoothstep(rr - fwidth(r) * 1.2, rr, r);
    if (a <= 0.01) discard;
  }
  vec3 base = vCol.rgb;
  if (vStyle.x > 2.5 && vStyle.x < 3.5) {
    /* PAVED (walked): light stone; a darker kerb along both edges; close up cobbles in three offset rows, far away plain stone. */
    float kerb = smoothstep(1.0 - 2.0 * KERB_SHARE - edge, 1.0 - 2.0 * KERB_SHARE, abs(vSide));
    float across = (vSide * 0.5 + 0.5) * 3.0, u = vAlong / max(w * 0.36, 0.6) + floor(across) * 0.5;
    float du = max(fwidth(u), 1e-4), dv = max(fwidth(across), 1e-4);
    float lu = min(fract(u), 1.0 - fract(u)) / du, lv = min(fract(across), 1.0 - fract(across)) / dv;
    float mortar = (1.0 - smoothstep(0.5, 1.5, min(lu, lv))) * (1.0 - smoothstep(0.15, 0.4, du));
    base = mix(base * (1.0 - 0.14 * mortar), base * uKerb, kerb);
  } else if (vStyle.x > 3.5) {
    /* TRODDEN (not walked yet): brown earth, its edges a little ragged, a lighter worn middle, a calm mottle — all fading far away. */
    float near = 1.0 - smoothstep(0.2, 0.6, fwidth(vAlong) / max(w, 0.5));
    float nz = vnoise(vec2(vAlong * 0.45, vSide * 1.3 + 3.0));
    a *= 1.0 - near * smoothstep(0.72 + 0.22 * nz, 1.0, abs(vSide)) * 0.6;
    base *= 1.0 + near * (0.07 * (1.0 - abs(vSide)) - 0.06 * (nz - 0.5));
  }
  vec3 c = shade(base, normalize(normalize(vN) + vec3(0.0, 0.7, 0.0)), 1.0);
  gl_FragColor = vec4(fogged(c, vW), a * vStyle.z * uFade);
}
`,r0=`
attribute float aPart;
attribute vec3 aVCol;
attribute vec4 aCol;
uniform float uTime;
uniform float uSway;
varying vec3 vN;
varying vec3 vW;
varying vec3 vC;
varying float vGlow;
varying float vPart;
void main() {
  mat4 im = instanceMatrix;
  vec3 p = position;
#ifdef SWAY
  float ph = float(gl_InstanceID) * 1.731;
  float k = max(p.y, 0.0);
  p.x += sin(uTime * 1.3 + ph) * 0.05 * k * k * uSway;
  p.z += cos(uTime * 1.1 + ph * 0.7) * 0.035 * k * k * uSway;
#endif
  vec4 w = modelMatrix * im * vec4(p, 1.0);
  vW = w.xyz;
  vN = normalize(mat3(modelMatrix) * mat3(im) * normal);
  vec3 ic = aCol.rgb;
#ifdef JITTER
  float j = fract(sin(float(gl_InstanceID) * 12.9898) * 43758.5453);
  ic *= 0.88 + 0.24 * j;
#endif
  vC = aPart < 0.5 ? ic : aPart < 1.5 ? aVCol : ic;
  vGlow = aPart > 1.5 ? 1.0 : aCol.a;
  vPart = aPart;
  gl_Position = projectionMatrix * viewMatrix * w;
}
`,s0=`
${En}
varying vec3 vN;
varying vec3 vW;
varying vec3 vC;
varying float vGlow;
varying float vPart;
void main() {
  vec3 n = normalize(vN);
  if (!gl_FrontFacing) n = -n;
  vec3 c = rimmed(shade(vC, n, 1.0), n, vW);
  c = mix(c, vC * 1.15 + 0.08, clamp(vGlow, 0.0, 1.0));
  gl_FragColor = vec4(fogged(c, vW), 1.0);
}
`,o0=`
attribute vec4 aBody;
attribute vec3 aTCol;
varying vec3 vN;
varying vec3 vW;
varying float vY;
varying vec4 vBody;
varying vec3 vC;
varying float vTop;
void main() {
  vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.0);
  vW = w.xyz;
  vN = normalize(mat3(modelMatrix) * mat3(instanceMatrix) * normal);
  vY = position.y * aBody.x;
  vBody = aBody;
  vC = aTCol;
  vTop = normal.y;
  gl_Position = projectionMatrix * viewMatrix * w;
}
`,a0=`
${En}
uniform vec3 uFloor;
uniform float uBands;
varying vec3 vN;
varying vec3 vW;
varying float vY;
varying vec4 vBody;
varying vec3 vC;
varying float vTop;
void main() {
  vec3 col = vC;
  float discTop = vBody.y * vBody.z;
  if (vTop < 0.5 && vBody.y > 0.5 && vY < discTop) {
    col = mix(col, uFloor, 0.22);
    float f = vY / max(vBody.z, 0.01);
    float fr = fract(f);
    float d = min(fr, 1.0 - fr) / max(fwidth(f), 1e-4);
    col *= mix(1.0, 0.84, (1.0 - smoothstep(0.5, 1.5, d)) * uBands);
  }
  if (vTop > 0.5) col = col * 1.1 + 0.04;
  float l = dot(col, vec3(0.3, 0.59, 0.11));
  col = mix(col, vec3(l), vBody.w * 0.5);
  vec3 nn = normalize(vN);
  vec3 c = rimmed(shade(col, nn, 1.0), nn, vW);
  gl_FragColor = vec4(fogged(c, vW), 1.0);
}
`,Oo=`
attribute vec4 aRing;
attribute vec3 aBand;
varying vec2 vP;
varying vec4 vRing;
varying vec3 vBand;
varying vec3 vW;
void main() {
  vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.0);
  vW = w.xyz;
  vP = position.xz;
  vRing = aRing;
  vBand = aBand;
  gl_Position = projectionMatrix * viewMatrix * w;
}
`,l0=`
${En}
uniform vec3 uLit;
uniform vec3 uFaint;
varying vec2 vP;
varying vec4 vRing;
varying vec3 vBand;
varying vec3 vW;
void main() {
  float a = atan(vP.x, -vP.y);
  float t = fract(a / 6.2831853 + 1.0);
  vec3 col;
  if (vRing.w > 0.5) {
    col = t <= vRing.z ? vBand : uFaint;
  } else {
    float n = max(vRing.x, 1.0);
    float s = t * n;
    float f = fract(s);
    float edge = fwidth(s);
    if (n > 1.5 && (f < edge * 1.2 + 0.03 || f > 1.0 - edge * 1.2 - 0.03)) discard;
    col = floor(s) < vRing.y ? uLit : uFaint;
  }
  vec3 c = col * (uSkyCol + uSunCol * 0.75);
  gl_FragColor = vec4(fogged(c, vW), 1.0);
}
`,c0=`
${Yl}
attribute vec4 aCol;
varying vec2 vP;
varying vec4 vCol;
varying vec3 vW;
void main() {
  vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.0);
  /* r8 Part 3: draped on the ground (a halo on a slope neither sinks nor floats). */
  w.y = groundH(vec2(w.x, -w.z)) + 0.25;
  vW = w.xyz;
  vP = position.xz;
  vCol = aCol;
  gl_Position = projectionMatrix * viewMatrix * w;
}
`,u0=`
varying vec2 vP;
varying vec4 vCol;
varying vec3 vW;
void main() {
  float r = length(vP);
  float a;
  if (vCol.a < 0.0) {
    /* A halo ring (chosen / goal). */
    float e = fwidth(r);
    a = (1.0 - smoothstep(0.08, 0.08 + e * 1.5, abs(r - 0.86))) * -vCol.a;
  } else if (vCol.a >= 2.0) {
    /* 2026-12-24 (guardians order §6, the mood) — a LONG SOFT SHADOW away from the low sun: an ellipse from the foot (x = −1) to the
       tip (x = +1), its edge soft all round and lighter towards the tip (a = 2 + strength). */
    a = (1.0 - smoothstep(0.3, 1.0, r)) * mix(1.0, 0.35, smoothstep(-0.6, 1.0, vP.x)) * (vCol.a - 2.0);
  } else {
    a = (1.0 - smoothstep(0.25, 1.0, r)) * vCol.a;
  }
  if (a < 0.004) discard;
  gl_FragColor = vec4(vCol.rgb, a);
}
`,h0=`
attribute vec4 aBody;
attribute vec4 aState;
varying vec3 vN;
varying vec3 vW;
varying vec2 vLocal;
varying float vY;
varying vec4 vBody;
varying vec4 vState;
varying float vTop;
void main() {
  vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.0);
  vW = w.xyz;
  vN = normalize(mat3(modelMatrix) * mat3(instanceMatrix) * normal);
  vLocal = position.xz;
  vY = position.y * aBody.x;
  vBody = aBody;
  vState = aState;
  vTop = normal.y;
  gl_Position = projectionMatrix * viewMatrix * w;
}
`,f0=`
${En}
uniform vec3 uGlass;
uniform vec3 uKnow;
uniform vec3 uAttn;
uniform vec3 uStruct;
uniform vec3 uGround;
uniform float uTime;
uniform float uPulse;
varying vec3 vN;
varying vec3 vW;
varying vec2 vLocal;
varying float vY;
varying vec4 vBody;
varying vec4 vState;
varying float vTop;
void main() {
  vec3 n = normalize(vN);
  vec3 v = normalize(cameraPosition - vW);
  float fres = pow(1.0 - abs(dot(n, v)), 3.0);
  int st = int(vState.x + 0.5);
  float pulse = (0.5 + 0.5 * sin(uTime * 1.7)) * uPulse;
  /* The fill: dark glass; discovered a dim inner light; conquered a little more; fading an amber breath. */
  vec3 fill = uGlass;
  vec3 edgeC = uStruct * 1.7;
  if (st == 1) { fill += uKnow * 0.13; edgeC = uKnow * 0.55; }
  else if (st == 2) { fill += uKnow * 0.2; edgeC = uKnow * 0.95; }
  else if (st == 3) { fill += uAttn * (0.05 + 0.08 * pulse); edgeC = mix(uKnow * 0.4, uAttn, 0.3 + 0.5 * pulse); }
  /* Locked discs: deeper glass with a groove per disc. */
  float discTop = vBody.y * vBody.z;
  if (vTop < 0.5 && vBody.y > 0.5 && vY < discTop) {
    fill = mix(fill, uGround, 0.35);
    float f = vY / max(vBody.z, 0.01);
    float fr = fract(f);
    float dg = min(fr, 1.0 - fr) / max(fwidth(f), 1e-4);
    fill = mix(fill, uStruct * 1.4, (1.0 - smoothstep(0.5, 1.5, dg)) * 0.8);
  }
  vec3 col = fill * (0.7 + 0.3 * max(dot(n, uSun), 0.0)) + uKnow * fres * 0.22;
  /* The outline: the six vertical edges and the top rim (the top face carries the emissive ring). */
  if (vTop < 0.5) {
    float a = atan(vLocal.x, vLocal.y) / 1.0471976;
    float f = fract(a);
    float de = min(f, 1.0 - f) / max(fwidth(a), 1e-4);
    float dt = (vBody.x - vY) / max(fwidth(vY), 1e-4);
    float e = 1.0 - smoothstep(0.6 * uDpr, 0.6 * uDpr + 1.0, min(de, dt));
    col = mix(col, edgeC, e);
  } else col = fill * 0.8;
  col = mix(col, uGround * 1.2, vBody.w * 0.65);
  gl_FragColor = vec4(fogged(col, vW), 1.0);
}
`,d0=`
${En}
uniform vec3 uKnow;
uniform vec3 uAttn;
uniform vec3 uStruct;
uniform vec3 uGround;
uniform float uTime;
uniform float uPulse;
varying vec2 vP;
varying vec4 vRing;
varying vec3 vBand;
varying vec3 vW;
void main() {
  int st = int(vRing.w + 0.5);
  float pulse = (0.5 + 0.5 * sin(uTime * 1.7)) * uPulse;
  vec3 col;
  if (st == 2) col = uKnow * 1.12 + 0.04;
  else if (st == 3) col = mix(uKnow * 0.32, uAttn, 0.3 + 0.5 * pulse);
  else if (st == 1) {
    float t = fract(atan(vP.x, -vP.y) / 6.2831853 + 1.0);
    float nn = max(vRing.x, 1.0), s = t * nn, f = fract(s), edge = fwidth(s);
    if (nn > 1.5 && (f < edge * 1.2 + 0.03 || f > 1.0 - edge * 1.2 - 0.03)) discard;
    col = floor(s) < vRing.y ? uKnow * 0.8 : uKnow * 0.3;
  } else col = uStruct * 1.6;
  col = mix(col, vec3(1.0), vBand.x * 0.6);
  col = mix(col, uGround, vBand.y * 0.6);
  gl_FragColor = vec4(fogged(col, vW), 1.0);
}
`,p0=`
${En}
uniform vec3 uKnow;
uniform vec3 uStruct;
uniform vec3 uGround;
varying vec2 vP;
varying vec4 vRing;
varying vec3 vBand;
varying vec3 vW;
void main() {
  float t = fract(atan(vP.x, -vP.y) / 6.2831853 + 1.0);
  vec3 col = t < vRing.x ? uKnow * 1.05 : t < vRing.y ? mix(uStruct, uKnow, 0.42) : uStruct * 1.25;
  col = mix(col, uGround, vRing.z * 0.6);
  gl_FragColor = vec4(fogged(col, vW), 1.0);
}
`,Fe=i=>[i[0]/255,i[1]/255,i[2]/255],Oe=(i,e,t)=>[i[0]+(e[0]-i[0])*t,i[1]+(e[1]-i[1])*t,i[2]+(e[2]-i[2])*t];function m0(){return{uSun:{value:[0,1,0]},uSunCol:{value:[.5,.5,.5]},uSkyCol:{value:[.5,.5,.5]},uBounce:{value:[.3,.3,.3]},uFogCol:{value:[1,1,1]},uFog:{value:[1e6,2e6]},uAir:{value:[1e6,2e6,0]},uTime:{value:0},uAmp:{value:0},uAmpM:{value:0},uRim:{value:.32},uDpr:{value:1},uSway:{value:1}}}const as={day:.6,dark:.5},el={day:[1,.9,.76],dark:[1,.95,.86]},g0=[.97,.99,1.03],Bo=-135*Math.PI/180;function Kl(i){const e=i.dark?as.dark:as.day;return{dx:-Math.sin(Bo),dy:-Math.cos(Bo),perH:.62/Math.tan(e)}}function $l(i){return i.dark?[10,14,28]:Oe(Oe(i.ink,[0,0,0],.5),[24,34,64],.3)}function jl(i){const e=i.dark?as.dark:as.day,t=Bo,n=Math.sin(t),r=Math.cos(t),s=Math.cos(e),o=Fe(i.sky),a=i.dark?.4:.62,l=i.dark?.57:.63,u=i.dark?el.dark:el.day,c=Fe(i.glow.colour),h=Fe(i.land);return{sun:[n*s,Math.sin(e),-r*s],sunCol:[0,1,2].map(d=>a*u[d]*(.75+.25*(c[d]*i.glow.a+(1-i.glow.a)))),skyCol:[0,1,2].map(d=>l*g0[d]*(.8+.2*o[d])),bounce:[0,1,2].map(d=>l*.62*(.75+.25*h[d])),fogCol:o}}function v0(i,e){const t=jl(e);i.uSun.value=t.sun,i.uSunCol.value=t.sunCol,i.uSkyCol.value=t.skyCol,i.uBounce.value=t.bounce,i.uFogCol.value=t.fogCol}const xt={trunk:0,stone:1,roof:2,dark:3,ink:4,wood:6,sand:7};function _r(i){const e=Oe(i.land,i.floor,.55);return[i.trunk,Oe(e,i.ink,.08),Oe([168,84,58],i.tint,i.tintK),Oe(i.ink,i.land,.25),i.ink,Oe(i.surface,i.floor,.2),Oe(i.trunk,i.sand,.35),i.sand]}function dt(i,e=!1){const t=[],n=[],r=[],s=[];for(const a of i){const l=a.geo.index!==null?a.geo.toNonIndexed():a.geo.clone();a.at!==void 0&&l.applyMatrix4(a.at),e||(l.deleteAttribute("normal"),l.computeVertexNormals());const u=l.getAttribute("position"),c=l.getAttribute("normal");for(let h=0;h<u.count;h+=1)t.push(u.getX(h),u.getY(h),u.getZ(h)),n.push(c.getX(h),c.getY(h),c.getZ(h)),r.push(a.part),s.push(a.role??0);l.dispose(),a.geo.dispose()}const o=new Tt;return o.setAttribute("position",new Ye(t,3)),o.setAttribute("normal",new Ye(n,3)),o.setAttribute("aPart",new Ye(r,1)),o.setAttribute("aRole",new Ye(s,1)),o.setAttribute("aVCol",new Ye(new Float32Array(t.length),3)),o}function fs(i,e){const t=i.getAttribute("aRole"),n=i.getAttribute("aVCol");for(let r=0;r<t.count;r+=1){const s=e[t.getX(r)]??e[0];n.setXYZ(r,s[0]/255,s[1]/255,s[2]/255)}n.needsUpdate=!0}const Mt=()=>new je;function Ht(i,e={}){const t={};return e.sway===!0&&(t.SWAY="1"),e.jitter===!0&&(t.JITTER="1"),new At({vertexShader:r0,fragmentShader:s0,uniforms:{...i},defines:t,side:pn})}class Ze{constructor(e,t,n,r,s=16){Qi(this,"mesh");Qi(this,"cap");Qi(this,"attrs",{});Qi(this,"sizes");this.parent=e,this.geo=t,this.mat=n,this.sizes=r,this.cap=s,this.mesh=this.make(s)}make(e){for(const[n,r]of Object.entries(this.sizes)){const s=new pr(new Float32Array(e*r),r);this.attrs[n]=s,this.geo.setAttribute(n,s)}const t=new Uo(this.geo,this.mat,e);return t.frustumCulled=!1,t.count=0,t.matrixAutoUpdate=!1,this.parent.add(t),t}ensure(e){if(e<=this.cap)return;let t=this.cap;for(;t<e;)t*=2;this.parent.remove(this.mesh),this.mesh.dispose(),this.cap=t,this.mesh=this.make(t)}setMatrix(e,t){this.mesh.setMatrixAt(e,t)}set(e,t,...n){const r=this.attrs[e];r.array.set(n,t*r.itemSize)}commit(e){this.mesh.count=e,this.mesh.visible=e>0,this.mesh.instanceMatrix.needsUpdate=!0;for(const t of Object.values(this.attrs))t.needsUpdate=!0}dispose(){this.parent.remove(this.mesh),this.mesh.dispose(),this.geo.dispose(),this.mat.dispose()}}function rt(i,e,t,n,r,s,o,a=0){const l=Math.cos(a),u=Math.sin(a);return i.set(l*r,0,-u*o,e,0,s,0,n,u*r,0,l*o,-t,0,0,0,1)}const qn=(i,e,t,n,r=0)=>{const s=new $o(i,e,t,tn,Sn);return s.magFilter=n?cn:Dt,s.minFilter=n?r>0?Kn:cn:Dt,s.wrapS=In,s.wrapT=In,s.generateMipmaps=n&&r>0,r>0&&(s.anisotropy=r),s.flipY=!1,s.needsUpdate=!0,s};function tl(i){const e=new Float32Array(i.nx*i.ny*4);for(let n=0;n<i.nx*i.ny;n+=1)e[n*4]=i.base[n],e[n*4+1]=i.relief[n],e[n*4+2]=i.massif[n];const t=new $o(e,i.nx,i.ny,tn,gn);return t.magFilter=Dt,t.minFilter=Dt,t.generateMipmaps=!1,t.flipY=!1,t.needsUpdate=!0,t}function nl(i,e,t,n){var v;const r=e.i1-e.i0+1,s=e.j1-e.j0+1,o=new Float32Array(r*s*3),a=new Float32Array(r*s),l=new Float32Array(r*s),u=new Float32Array(r*s),c=new Float32Array(r*s),h=new Float32Array(r*s),d=new Float32Array(r*s*4),m=new Float32Array(r*s*2);let _=-1/0,M=1/0,p=0;for(let g=0;g<s;g+=1)for(let y=0;y<r;y+=1){const P=(e.j0+g)*i.nx+(e.i0+y),U=g*r+y,B=i.x0+(e.i0+y)*i.step,V=i.y0+(e.j0+g)*i.step;o[U*3]=B,o[U*3+1]=i.base[P],o[U*3+2]=-V,a[U]=i.relief[P],l[U]=i.massif[P],u[U]=i.ao[P],c[U]=i.depth[P],h[U]=((v=i.wide)==null?void 0:v[P])??i.margin??0,d.set([i.grad[P*6],i.grad[P*6+1],i.grad[P*6+2],i.grad[P*6+3]],U*4),m.set([i.grad[P*6+4],i.grad[P*6+5]],U*2),_=Math.max(_,i.base[P]),M=Math.min(M,i.base[P]),p=Math.max(p,i.relief[P]+i.massif[P])}const f=new(r*s>65535?Uint32Array:Uint16Array)((r-1)*(s-1)*6);let T=0;for(let g=0;g+1<s;g+=1)for(let y=0;y+1<r;y+=1){const P=g*r+y,U=P+1,B=P+r,V=B+1;f[T++]=P,f[T++]=U,f[T++]=B,f[T++]=U,f[T++]=V,f[T++]=B}const w=new Tt;w.setAttribute("position",new wt(o,3)),w.setAttribute("aRel",new wt(a,1)),w.setAttribute("aMas",new wt(l,1)),w.setAttribute("aGradM",new wt(m,2)),w.setAttribute("aAo",new wt(u,1)),w.setAttribute("aDepth",new wt(c,1)),w.setAttribute("aWide",new wt(h,1)),w.setAttribute("aGrad",new wt(d,4)),w.setIndex(new wt(f,1));const x=i.x0+e.i0*i.step,L=i.x0+e.i1*i.step,C=i.y0+e.j0*i.step,b=i.y0+e.j1*i.step;w.boundingBox=new Zn(new X(x,M,-b),new X(L,_+p*t,-C)),w.boundingSphere=w.boundingBox.getBoundingSphere(new Yi);const A=new zt(w,n);return A.matrixAutoUpdate=!1,A}function _0(i,e,t=0){const n={uHeight:{value:null},uHGrid:{value:[0,0,1]},uHN:{value:[2,2]},uHeightF:{value:null},uHGridF:{value:[0,0,1]},uHNF:{value:[2,2]},uHFBox:{value:[1,1,0,0]}},r=new Ot;r.matrixAutoUpdate=!1,i.add(r);const s={uIds:{value:null},uBorders:{value:null},uPal:{value:null},uRaster:{value:[0,0,1,1]},uRasterN:{value:[1,1]},uReach:{value:18},uLand:{value:[.5,.6,.4]},uSand:{value:[.9,.85,.7]},uBorderTop:{value:[.2,.2,.2]},uBorderSub:{value:[.3,.3,.3]},uSubK:{value:1},uContourK:{value:1},uContourStep:{value:3},uBeach:{value:14},uRock:{value:[.45,.4,.35]},uHill:{value:.9},uAoK:{value:1},uBordersF:{value:null},uIdsF:{value:null},uRasterF:{value:[0,0,0,0]},uRasterNF:{value:[1,1]},uReachF:{value:4},uRevealC:{value:[0,0,1]},uRevealK:{value:1},uScan:{value:[1,1,1]},uOwn:{value:null},uOwnOn:{value:0},uOwnReach:{value:18},uMetaRow:{value:0},uHoverRow:{value:1},uOwnNot:{value:xr(cr).not},uOwnMine:{value:xr(cr).mine},uGlowPx:{value:cr.glowPx},uPlayer:{value:xr(cr).player},uLose:{value:[ms[0]/255,ms[1]/255,ms[2]/255]},uAttn:{value:[.95,.64,.23]},uKnow:{value:[.18,.84,.92]},uFieldK:{value:0},uPulse:{value:1},uStation:{value:0},uLatR:{value:112},uLatCol:{value:[.07,.1,.16]},uMargin:{value:0},uGrass:{value:null},uGrassC:{value:[.44,.6,.29]},uMark:{value:[0,0,0,0]},uNext:{value:[0,0,0,0]},uRingC:{value:[1,1,1]},uRingK:{value:[0,0,0]},uGlowC:{value:[1,.95,.7]}};{const D=qn(jm(),No,No,!0,Math.max(1,t));D.wrapS=fr,D.wrapT=fr,s.uGrass.value=D}const o=new At({vertexShader:Jm,fragmentShader:Qm,uniforms:{...e,...s}}),a=new zt(new Tt,o);a.visible=!1,a.matrixAutoUpdate=!1,r.add(a);let l=[],u=null,c=null,h=null,d=null;const m={uShore:{value:null},uShoreBox:{value:[0,0,1,1]},uWater:{value:[.3,.5,.7]},uSand:s.uSand,uRipple:{value:0},uBeach:s.uBeach,uStation:s.uStation,uCoast:{value:[.2,.25,.3]}},_=new At({vertexShader:e0,fragmentShader:t0,uniforms:{...e,...m}}),M=new zt(new Ki(1,1).rotateX(-Math.PI/2),_);M.frustumCulled=!1,M.matrixAutoUpdate=!1,r.add(M);let p=null,f=null,T=null,w=new Uint8Array(4),x=null,L=null,C=null,b=-1,A=0,v=new Uint8Array(0),g=0,y="",P=new Map;const U=D=>{var G,ne;if(u===D.terrain)return;u=D.terrain,h=null;for(const F of l)r.remove(F.mesh),F.mesh.geometry.dispose();const N=D.terrain;(G=n.uHeight.value)==null||G.dispose(),n.uHeight.value=tl(N),n.uHGrid.value=[N.x0,N.y0,N.step],n.uHN.value=[N.nx,N.ny];const $=((ne=D.input.relief)==null?void 0:ne.ampMax)??200,Z=nc(N);l=ic(N,Z).map(F=>{const j=nl(N,F,$,o);return r.add(j),{mesh:j,...F}})},B=D=>{var Z,G;const N=D.terrain.fine;if(h===(N??D.terrain)&&c!==null==(N!==null))return;if(h=N??D.terrain,c!==null&&(r.remove(c),c.geometry.dispose(),c=null),(Z=n.uHeightF.value)==null||Z.dispose(),n.uHeightF.value=null,N===null){n.uHFBox.value=[1,1,0,0];for(const ne of l)ne.mesh.visible=!0;return}const $=N.t;n.uHeightF.value=tl($),n.uHGridF.value=[$.x0,$.y0,$.step],n.uHNF.value=[$.nx,$.ny],n.uHFBox.value=[N.box[0],N.box[1],N.box[2],N.box[3]],c=nl($,{i0:0,j0:0,i1:$.nx-1,j1:$.ny-1},((G=D.input.relief)==null?void 0:G.ampMax)??200,o),r.add(c);for(const ne of l)ne.mesh.visible=!(ne.i0>=N.i0&&ne.i1<=N.i1&&ne.j0>=N.j0&&ne.j1<=N.j1)},V=D=>{var ye,Q,Ne;const N=D.raster,$=p!==N;p!==N&&(p=N,(ye=s.uIds.value)==null||ye.dispose(),(Q=s.uBorders.value)==null||Q.dispose(),s.uIds.value=qn(N.ids,N.w,N.h,!1),s.uBorders.value=qn(N.borders,N.w,N.h,!0,t),s.uRaster.value=[N.x0,N.y0,N.w*N.texel,N.h*N.texel],s.uRasterN.value=[N.w,N.h],s.uReach.value=N.reach),T!==D.own&&(T=D.own,(Ne=s.uOwn.value)==null||Ne.dispose(),s.uOwn.value=null,D.own!==null&&(s.uOwn.value=qn(D.own.data,D.own.w,D.own.h,!0),s.uOwnReach.value=D.own.reach));const Z=N.leaves.length,G=Math.max(1,Math.ceil(Z/256)),ne=D.own!==null&&N.fields!==void 0?D.input.own:void 0,F=ne===void 0?G*2:G*3;w.length!==256*F*4&&(w=new Uint8Array(256*F*4));const j=new Map(D.input.regions.map(Re=>[Re.key,Re])),le=D.input.palette.land,ce=D.input.look==="station"?le:Qa(le,D.input.palette.dark),pe=Re=>Re[0]===le[0]&&Re[1]===le[1]&&Re[2]===le[2];for(let Re=1;Re<Z;Re+=1){const te=j.get(N.fields!==void 0?N.fields.region[Re]:N.leaves[Re]),I=te===void 0||pe(te.tint)?ce:te.tint;if(w.set([Math.round(I[0]),Math.round(I[1]),Math.round(I[2]),(te==null?void 0:te.inFocus)===!0?255:0],Re*4),ne!==void 0){const fe=ne.state[Re-1],be=ne.share[Re-1]??0,_e=fe==="held"||fe==="contested";w.set([_e?255:0,_e?255:Math.round(Math.sqrt(Math.max(0,Math.min(1,be)))*255),fe==="contested"?255:0,fe==="lost"?255:0],(G*256+Re)*4)}}s.uOwnOn.value=ne===void 0?0:1,s.uMetaRow.value=G,s.uHoverRow.value=ne===void 0?G:G*2,g=(ne===void 0?G:G*2)*256*4,A=G*256*4;{const Re=new Map(D.input.regions.map(te=>[te.key,te.parent]));P=new Map;for(let te=1;te<Z;te+=1)for(let I=N.fields!==void 0?N.fields.region[te]:N.leaves[te],fe=0;I!=null&&fe<16;I=Re.get(I),fe+=1){const be=P.get(I);be===void 0?P.set(I,[te]):be.push(te)}v=new Uint8Array(Z),y=""}x=C!==null&&C.length===w.length&&!$?C.slice():w.slice(),L=w.slice(),b=-1,W(1)},W=D=>{if(L===null||x===null||D===b&&C!==null)return;b=D,(C===null||C.length!==L.length)&&(C=new Uint8Array(L.length));for(let Z=0;Z<L.length;Z+=1)C[Z]=(Z&3)===3&&Z<A?L[Z]:Math.round(x[Z]+(L[Z]-x[Z])*D);for(let Z=0;Z<v.length;Z+=1)C[g+Z*4]=v[Z];const N=L.length/1024,$=s.uPal.value;$!==null&&$.image.width===256&&$.image.height===N?($.image.data.set(C),$.needsUpdate=!0):($==null||$.dispose(),s.uPal.value=qn(C.slice(),256,N,!1))},oe=D=>{var ne;if(f===D.shore)return;f=D.shore,(ne=m.uShore.value)==null||ne.dispose(),m.uShore.value=qn(D.shore.data,D.shore.w,D.shore.h,!0,t);const N=D.shore.box;m.uShoreBox.value=[N[0],N[1],N[2]-N[0],N[3]-N[1]];const $=(D.input.box[0]+D.input.box[2])/2,Z=(D.input.box[1]+D.input.box[3])/2,G=D.span*14;M.matrix.makeScale(G,1,G).premultiply(new je().makeTranslation($,0,-Z)),M.matrixWorldNeedsUpdate=!0};return{group:r,update(D,N,$){U(D),B(D),V(D),oe(D),s.uLand.value=Fe(N.land),s.uSand.value=Fe(N.sand),s.uRock.value=Fe(Oe(Oe(N.land,N.floor,.5),N.trunk,.35)),s.uHill.value=N.dark?.5:.6,s.uGrassC.value=Fe(Qa(N.land,N.dark));const Z=dl(N.dark);s.uBorderTop.value=Fe(Z.border),s.uBorderSub.value=Fe(Z.borderSub),s.uRingC.value=Fe(Z.ring),s.uRingK.value=Fe(Z.ringCasing),s.uGlowC.value=Fe(Z.glow);const G=D.input.mark,ne=D.input.next;s.uMark.value=G===void 0?[0,0,0,0]:[G.x,G.y,Math.max(1,G.r),1],s.uNext.value=ne===void 0?[0,0,0,0]:[ne.x,ne.y,Lc,1],s.uBeach.value=D.input.beach,s.uMargin.value=D.terrain.margin??0,m.uWater.value=Fe(N.water);const F=D.input.look==="station",j=D.input.roles;s.uStation.value=F?1:0,F&&(s.uRock.value=Fe(N.land),s.uSand.value=Fe(N.land),s.uHill.value=.18,s.uBorderTop.value=Fe(Oe(j.chain,N.ink,.12)),s.uBorderSub.value=Fe(j.structure),s.uLatR.value=D.input.lattice??112,s.uLatCol.value=Fe(j.lattice),m.uCoast.value=Fe(j.chain))},owners(D,N,$,Z){s.uFieldK.value=D,s.uPulse.value=N?1:0,s.uAttn.value=Fe($),s.uKnow.value=Fe(Z)},frame(D,N,$,Z,G=$){s.uSubK.value=D,s.uContourK.value=N,s.uContourStep.value=Math.max(1.5,(G>0?G:$)/7),m.uRipple.value=Z,s.uAoK.value=G>0?Math.min(1,Math.max(.25,$/G)):1},tint(D){W(D)},ownLook(D){const N=xr(D);s.uOwnNot.value=N.not,s.uOwnMine.value=N.mine,s.uGlowPx.value=N.glowPx,s.uPlayer.value=N.player},hover(D,N,$,Z){const G=Math.round(N*20),ne=Math.round(Z*20),F=`${D??""}:${G}|${$??""}:${ne}`;if(F===y||L===null)return;y=F,v.fill(0);for(const[le,ce]of[[$,ne/20],[D,G/20]])if(!(le===null||ce<=0))for(const pe of P.get(le)??[])v[pe]=Math.max(v[pe],Math.round(ce*255));const j=b;b=-2,W(j<0?1:j)},reveal(D,N){s.uRevealC.value=[D.x,D.y,Math.max(1,D.r)],s.uRevealK.value=D.k,s.uScan.value=Fe(N)},tiles(){return l.filter(D=>D.mesh.visible).length+(c===null?0:1)},syncFine(D){B(D)},fineBorders(D){var N,$;if(d!==D){if(d=D,(N=s.uBordersF.value)==null||N.dispose(),s.uBordersF.value=null,($=s.uIdsF.value)==null||$.dispose(),s.uIdsF.value=null,D===null){s.uRasterF.value=[0,0,0,0];return}s.uBordersF.value=qn(D.borders,D.w,D.h,!0,t),s.uIdsF.value=qn(D.ids,D.w,D.h,!1),s.uRasterF.value=[D.x0,D.y0,D.w*D.texel,D.h*D.texel],s.uRasterNF.value=[D.w,D.h],s.uReachF.value=D.reach}},fineBorderField(){return d},hU:n,dispose(){var D,N,$,Z,G,ne,F,j,le;for(const ce of l)ce.mesh.geometry.dispose();c==null||c.geometry.dispose(),(D=n.uHeightF.value)==null||D.dispose(),(N=s.uBordersF.value)==null||N.dispose(),($=s.uIdsF.value)==null||$.dispose(),o.dispose(),a.geometry.dispose(),_.dispose(),M.geometry.dispose(),(Z=s.uIds.value)==null||Z.dispose(),(G=s.uBorders.value)==null||G.dispose(),(ne=s.uPal.value)==null||ne.dispose(),(F=s.uOwn.value)==null||F.dispose(),(j=m.uShore.value)==null||j.dispose(),(le=n.uHeight.value)==null||le.dispose(),i.remove(r)}}}const il={solid:0,dash:1,dot:2},x0={paved:3,trodden:4},rl=i=>i.kind==="focus"?1.6:i.material!==void 0?Math.max(Dc.minPx,i.strength>=.9&&i.casing?3:0):i.strength>=.9?2.6:1.3;function M0(i){const e=i.raster,t=i.input,n=t.palette.land,r=new Map(t.regions.map(a=>[a.key,a])),s=e.fields!==void 0?t.own:void 0,o=new Uint8Array(e.leaves.length);for(let a=1;a<e.leaves.length;a+=1){const l=r.get(e.fields!==void 0?e.fields.region[a]:e.leaves[a]),u=l===void 0||l.tint[0]===n[0]&&l.tint[1]===n[1]&&l.tint[2]===n[2],c=s==null?void 0:s.state[a-1];o[a]=u||c==="held"||c==="contested"?1:0}return(a,l)=>{const u=Math.floor((a-e.x0)/e.texel),c=Math.floor((l-e.y0)/e.texel);if(u<0||c<0||u>=e.w||c>=e.h)return 1;const h=(c*e.w+u)*4,d=e.ids[h]+256*e.ids[h+1];return d===0?1:o[d]??1}}function ar(i,e,t,n={value:1},r=2){const s={uPxK:{value:.001},uFade:n,uKerb:{value:[.7,.7,.7]},...t},o=new At({vertexShader:n0,fragmentShader:i0,uniforms:{...e,...s},transparent:!0,depthWrite:!1,side:pn,polygonOffset:!0,polygonOffsetFactor:-2,polygonOffsetUnits:-4}),a=new Tt,l=new zt(a,o);l.frustumCulled=!1,l.matrixAutoUpdate=!1,l.renderOrder=r,i.add(l);let u=null;return{mesh:l,update(c,h){var g;{const y=dl(h.dark);s.uKerb.value=[0,1,2].map(P=>y.kerb[P]/Math.max(1,y.paved[P]))}const d=[c.input.ribbons,c.terrain,c.raster,((g=c.input.own)==null?void 0:g.key)??"",c.input.regions];if(Array.isArray(u)&&d.every((y,P)=>u[P]===y))return;u=d;const _=c.terrain.step/3,M=[],p=[],f=[],T=[],w=[],x=[],L=[...c.input.ribbons].sort((y,P)=>y.rank-P.rank),C=Oe(h.surface,h.floor,.3);let b=null;const A=(y,P,U,B,V,W,oe)=>{const D=y.onTint;D!==void 0&&b===null&&(b=M0(c));const N=y.points,$=[];for(let ne=0;ne+3<N.length;ne+=2){const F=N[ne],j=N[ne+1],le=N[ne+2],ce=N[ne+3],pe=Math.max(1,Math.ceil(Math.hypot(le-F,ce-j)/_));for(let ye=0;ye<pe;ye+=1)$.push(F+(le-F)*ye/pe,j+(ce-j)*ye/pe)}N.length>=2&&$.push(N[N.length-2],N[N.length-1]);const Z=$.length/2;if(Z<2)return;let G=0;for(let ne=0;ne<Z;ne+=1){const F=$[ne*2],j=$[ne*2+1];ne>0&&(G+=Math.hypot(F-$[ne*2-2],j-$[ne*2-1]));const le=$[Math.max(0,ne-1)*2],ce=$[Math.max(0,ne-1)*2+1],pe=$[Math.min(Z-1,ne+1)*2],ye=$[Math.min(Z-1,ne+1)*2+1],Q=Math.hypot(pe-le,ye-ce)||1,Ne=-(ye-ce)/Q,Re=(pe-le)/Q,te=M.length/3;for(const I of[-1,1])M.push(F,W,-j),p.push(Ne,Re),f.push(V,U,D===void 0||b===null?B:B*(D+(1-D)*b(F,j)),I),T.push(P[0]/255,P[1]/255,P[2]/255,oe),w.push(G);ne>0&&x.push(te-2,te-1,te,te-1,te+1,te)}};for(const y of L){const P=.6+y.rank*.05;y.casing&&A(y,y.edge??C,y.width+2.6,.9*Math.max(.5,y.strength),il.solid,P-.02,rl(y)+1.6),A(y,y.colour,y.width,y.material!==void 0?y.strength:.35+.65*y.strength,y.material!==void 0?x0[y.material]:il[y.style],P,rl(y))}a.dispose();const v=new Tt;v.setAttribute("position",new Ye(M,3)),v.setAttribute("aSideDir",new Ye(p,2)),v.setAttribute("aStyle",new Ye(f,4)),v.setAttribute("aCol",new Ye(T,4)),v.setAttribute("aAlong",new Ye(w,1)),v.setIndex(x),l.geometry.dispose(),l.geometry=v,l.visible=x.length>0},frame(c){s.uPxK.value=c},dispose(){l.geometry.dispose(),o.dispose(),i.remove(l)}}}function S0(i,e,t,n,r){const s=e.r+t/2,o=e.r,a=s-e.r*.85;return i.set(n*s,0,r*o,e.x+n*a,0,1,0,e.foot+.12,-r*s,0,n*o,-(e.y+r*a),0,0,0,1)}function Zl(i,e,t,n=3){const r=new Ki(2,2,n,n).rotateX(-Math.PI/2),s=new At({vertexShader:c0,fragmentShader:u0,uniforms:{uAmp:e.uAmp,uAmpM:e.uAmpM,...t},transparent:!0,depthWrite:!1,polygonOffset:!0,polygonOffsetFactor:-3,polygonOffsetUnits:-6});let o=64,a=new Uo(r,s,o),l=new pr(new Float32Array(o*4),4);const u=()=>{r.setAttribute("aCol",l),a.frustumCulled=!1,a.matrixAutoUpdate=!1,a.renderOrder=3,a.count=0,i.add(a)};u();const c=new je;return{update(h,d={dx:.7071,dy:.7071}){if(h.length>o){for(;o<h.length;)o*=2;i.remove(a),a.dispose(),a=new Uo(r,s,o),l=new pr(new Float32Array(o*4),4),u()}h.forEach((m,_)=>{const M=!m.halo&&m.long!==void 0&&m.long>.5;M?S0(c,m,m.long,d.dx,d.dy):c.makeScale(m.r,1,m.r).setPosition(m.x,m.foot+.12,-m.y),a.setMatrixAt(_,c),l.setXYZW(_,m.colour[0]/255,m.colour[1]/255,m.colour[2]/255,m.halo?-m.a:M?2+Math.min(.999,m.a):m.a)}),a.count=h.length,a.instanceMatrix.needsUpdate=!0,l.needsUpdate=!0},dispose(){i.remove(a),a.dispose(),r.dispose(),s.dispose()}}}const y0={unexplored:0,discovered:1,conquered:2,fading:3},E0={few:[47,158,87],some:[226,112,27],many:[211,58,44]},Gr=1.12,w0=.86;function hr(i,e){const t=[],n=[];for(let s=0;s+1<i.length;s+=1){const[o,a]=i[s],[l,u]=i[s+1];let c=u-a,h=-(l-o);const d=Math.hypot(c,h)||1;c/=d,h/=d;for(let m=0;m<e;m+=1){const _=m*Math.PI*2/e,M=(m+1)*Math.PI*2/e,p=[[Math.sin(_)*o,a,Math.cos(_)*o],[Math.sin(_)*l,u,Math.cos(_)*l],[Math.sin(M)*l,u,Math.cos(M)*l],[Math.sin(M)*o,a,Math.cos(M)*o]],f=[_,_,M,M],T=x=>{t.push(...p[x]),n.push(Math.sin(f[x])*c,h,Math.cos(f[x])*c)},w=o===0?[0,2,1]:l===0?[0,3,2]:[0,2,1,0,3,2];for(const x of w)T(x)}}const r=new Tt;return r.setAttribute("position",new Ye(t,3)),r.setAttribute("normal",new Ye(n,3)),r}const li=.12,ts=.3,sl=.5,ol=.62,ns=.74,T0=.97,b0=[[[1.04,0],[1.04,li],[ns,li],[0,ts]],[[1.04,0],[1.04,.1],[.98,li],[ns,li],[.42,.24],[0,ts]],[[.88,0],[1.04,.04],[1.04,.1],[.98,li],[ns,li],[.6,.16],[.44,.23],[.22,.28],[0,ts]]],Vr={bodyLit:1.6,bodyShade:1.25,ring:2},qs=i=>{const e=i/255;return e<=.03928?e/12.92:((e+.055)/1.055)**2.4};function Wr(i,e){const t=s=>.2126*qs(s[0])+.7152*qs(s[1])+.0722*qs(s[2]),n=t(i),r=t(e);return(Math.max(n,r)+.05)/(Math.min(n,r)+.05)}function A0(i){const e=jl(i),t=e.sun,n=Math.hypot(t[0],t[2]),r=(o,a)=>e.bounce[a]+(e.skyCol[a]-e.bounce[a])*(o*.5+.5),s=(o,a)=>[0,1,2].map(l=>r(o,l)+e.sunCol[l]*a);return{lit:s(0,n),shade:s(0,0),top:s(1,t[1]),ring:[0,1,2].map(o=>e.skyCol[o]+e.sunCol[o]*.75)}}const Li=(i,e)=>[i[0]*e[0],i[1]*e[1],i[2]*e[2]],Jl=i=>Oe(i.floor,i.ink,i.dark?.5:.22);function R0(i,e){const t=A0(e),n=Li(e.land,t.top);let r=i;for(let l=0;l<=.9001&&(r=Oe(i,e.ink,l),!(Wr(Li(r,t.lit),n)>=Vr.bodyLit&&Wr(Li(r,t.shade),n)>=Vr.bodyShade));l+=.05);const s=Li(Jl(e),t.ring),o=Li(e.lit,t.ring);let a=r;for(let l=.3;l<=.8001;l+=.05){a=Oe(r,[0,0,0],l);const u=Li(a,t.top);if(Wr(s,u)>=Vr.ring&&Wr(o,u)>=Vr.ring)break}return{body:r,crown:a}}function C0(i,e){const t=hr(i,e),n=t.getAttribute("position").count;return t.setAttribute("aPart",new Ye(new Float32Array(n),1)),t.setAttribute("aRole",new Ye(new Float32Array(n),1)),t.setAttribute("aVCol",new Ye(new Float32Array(n*3),3)),t}function P0(i,e,t){const n=new Ot;n.matrixAutoUpdate=!1,i.add(n);const r={uFloor:{value:[.9,.9,.9]},uBands:{value:1}},s=()=>new At({vertexShader:o0,fragmentShader:a0,uniforms:{...e,...r}}),o={uLit:{value:[1,.8,0]},uFaint:{value:[.5,.5,.5]}},a=new At({vertexShader:Oo,fragmentShader:l0,uniforms:{...e,...o},polygonOffset:!0,polygonOffsetFactor:-1,polygonOffsetUnits:-2}),l=Ht(e),c=(t==="phone"?[8,16,32]:[10,20,44]).map((P,U)=>{const B=C0(b0[U],P),V=new Xi(ns+.01,T0,Math.max(16,P*2),1);return V.rotateX(-Math.PI/2),{body:new Ze(n,hr([[1,0],[w0,1],[0,1]],P),s(),{aBody:4,aTCol:3},U===0?128:32),plate:new Ze(n,hr([[Gr,0],[Gr,1],[1-.04,1]],P),s(),{aBody:4,aTCol:3},U===0?64:16),capGeo:B,cap:new Ze(n,B,l,{aCol:4},U===0?128:32),ring:new Ze(n,V,a,{aRing:4,aBand:3},U===0?128:32),nb:0,np:0,nc:0,nr:0}}),h=dt([{geo:new xn(.035,.035,1,5),at:Mt().makeTranslation(0,.5,0),part:1,role:xt.ink},{geo:new ft(.62,.36,.04),at:Mt().makeTranslation(.33,.8,0),part:0}]),d=new Ze(n,h,Ht(e),{aCol:4},32),m=dt([{geo:new di(1,0),at:Mt().makeScale(.8,1.25,.8),part:2}]),_=new Ze(n,m,Ht(e),{aCol:4},32),M={uGlass:{value:[.05,.07,.1]},uKnow:{value:[.18,.84,.92]},uAttn:{value:[.95,.64,.23]},uStruct:{value:[.16,.21,.28]},uGround:{value:[.04,.06,.09]},uPulse:{value:1}},p=new At({vertexShader:h0,fragmentShader:f0,uniforms:{...e,...M}}),f=new At({vertexShader:Oo,fragmentShader:d0,uniforms:{...e,...M},polygonOffset:!0,polygonOffsetFactor:-1,polygonOffsetUnits:-2}),T=new Xi(.6,.97,6,1,Math.PI/6);T.rotateX(-Math.PI/2);const w=new Ze(n,hr([[1,0],[1,1],[0,1]],6),p,{aBody:4,aState:4},32),x=new Ze(n,hr([[Gr,0],[Gr,1],[.96,1]],6),p,{aBody:4,aState:4},16),L=new Ze(n,T,f,{aRing:4,aBand:3},32),C=new Ze(n,dt([{geo:new di(1,0),at:Mt().makeScale(.8,1.25,.8),part:2}]),Ht(e),{aCol:4},16),b=(P,U,B,V)=>{const W=V.roles;M.uKnow.value=Fe(W.knowledge),M.uAttn.value=Fe(W.attention),M.uStruct.value=Fe(W.structure),M.uGround.value=Fe(W.ground),M.uGlass.value=Fe(Oe(W.ground,W.structure,.45)),M.uPulse.value=V.pulse?1:0,w.ensure(P.length),x.ensure(P.length),L.ensure(P.length),C.ensure(P.length);let oe=0,D=0,N=0,$=0;for(const Z of P){const G=Z.t,ne=Math.max(.3,Z.h),F=y0[G.light??(G.conquered?"conquered":"discovered")],j=!G.conquered&&!G.attackable&&G.discs===0&&ne<=sl*G.discH,le=j?G.r*ol:G.r*.92,ce=Z.dimK??(G.dim?1:0),pe=Math.min(ne,G.discs*G.discH);pe>.05&&(x.setMatrix(D,rt(A,G.x,G.y,Z.foot-.2,le,pe+.2,le)),x.set("aBody",D,pe,G.discs,G.discH,ce),x.set("aState",D,F,0,0,0),D+=1);const ye=Math.max(.05,ne-pe);w.setMatrix(oe,rt(A,G.x,G.y,Z.foot+pe,le,ye,le)),w.set("aBody",oe,ye,0,G.discH,ce),w.set("aState",oe,F,0,0,0),oe+=1;const Q=Z.ringK??(B>0||G.attackable||G.conquered?1:0);!j&&Q>.01&&(L.setMatrix(N,rt(A,G.x,G.y,Z.foot+ne+.08,le*Q,1,le*Q)),L.set("aRing",N,G.levels,G.level,G.conquered?G.share:0,F),L.set("aBand",N,0,ce,0),N+=1),G.attackable&&!G.conquered&&!G.dim&&(C.setMatrix($,rt(A,G.x,G.y,Z.foot+ne+7,2.2,2.2,2.2,Math.PI/4)),C.set("aCol",$,...Fe(W.knowledge),.9),$+=1)}w.commit(oe),x.commit(D),L.commit(N),C.commit($);for(const Z of c)Z.body.commit(0),Z.plate.commit(0),Z.cap.commit(0),Z.ring.commit(0);d.commit(0),_.commit(0)},A=new je;let v="";const g=new Map,y=(P,U)=>{const B=P.map(W=>Math.round(W)).join(",");let V=g.get(B);return V===void 0&&(V=R0(P,U),g.set(B,V)),V};return{group:n,update(P,U,B,V,W){if(W!=null){b(P,U,B,W);return}if(w.commit(0),x.commit(0),L.commit(0),C.commit(0),U.key!==v){v=U.key,g.clear();const G=_r(U);fs(h,G),r.uFloor.value=Fe(U.floor),o.uLit.value=Fe(U.lit),o.uFaint.value=Fe(Jl(U))}const oe=G=>{const ne=V==null?void 0:V.viewProj;if(ne===void 0)return!1;const F=G.t.x,j=G.foot+G.h*.5,le=-G.t.y,ce=ne[0]*F+ne[4]*j+ne[8]*le+ne[12],pe=ne[1]*F+ne[5]*j+ne[9]*le+ne[13],ye=ne[3]*F+ne[7]*j+ne[11]*le+ne[15];if(ye<=0)return!0;const Q=1.15+(G.t.r+G.h)/Math.max(1,ye)*1.2;return Math.abs(ce/ye)>Q||Math.abs(pe/ye)>Q},D=G=>{if(oe(G))return-1;if(V===void 0)return 1;const ne=V.eye,F=Math.hypot(G.t.x-ne[0],G.foot+G.h*.5-ne[1],-G.t.y-ne[2]),j=G.t.r/(Math.max(1,F)*V.pxK);return j<9?0:j<26?1:2},N=P.map(D);for(let G=0;G<c.length;G+=1){const ne=N.filter(j=>j===G).length,F=c[G];F.body.ensure(ne),F.plate.ensure(ne),F.cap.ensure(ne),F.ring.ensure(ne),F.nb=0,F.np=0,F.nc=0,F.nr=0}d.ensure(P.length),_.ensure(P.length);let $=0,Z=0;P.forEach((G,ne)=>{if(N[ne]<0)return;const F=G.t,j=c[N[ne]],le=j.body,ce=j.plate,pe=j.cap,ye=j.ring;let{nb:Q,np:Ne,nc:Re,nr:te}=j;const I=Math.max(.3,G.h),fe=y(F.colour,U),be=!F.conquered&&!F.attackable&&F.discs===0&&I<=sl*F.discH,_e=be?F.r*ol:F.r,xe=be?Math.min(F.wash,.2):F.wash,Me=Math.min(I,F.discs*F.discH);Me>.05&&(ce.setMatrix(Ne,rt(A,F.x,F.y,G.foot-.2,F.r,Me+.2,F.r)),ce.set("aBody",Ne,Me,F.discs,F.discH,F.wash),ce.set("aTCol",Ne,...Fe(Oe(fe.body,U.floor,.3))),Ne+=1);const ae=I-Me;if((ae>.05||Me<=.05)&&(le.setMatrix(Q,rt(A,F.x,F.y,G.foot+Me,_e,Math.max(.05,ae),_e)),le.set("aBody",Q,Math.max(.05,ae),0,F.discH,xe),le.set("aTCol",Q,...Fe(fe.body)),Q+=1),!be){pe.setMatrix(Re,rt(A,F.x,F.y,G.foot+I,F.r,F.r,F.r));const ie=fe.crown[0]*.3+fe.crown[1]*.59+fe.crown[2]*.11;pe.set("aCol",Re,...Fe(Oe(fe.crown,[ie,ie,ie],F.wash*.5)),0),Re+=1}const R=G.foot+I+li*F.r,S=G.foot+I+ts*F.r,H=G.ringK??((B>0||F.attackable||F.conquered)&&!F.dim?1:0);if(!be&&F.levels>0&&H>.01&&(ye.setMatrix(te,rt(A,F.x,F.y,R+.06,F.r*H,1,F.r*H)),ye.set("aRing",te,F.levels,F.level,F.conquered?F.share:0,F.conquered?1:0),ye.set("aBand",te,...Fe(F.perfect?U.star:F.band)),te+=1),F.conquered&&G.flag>.01){const ie=F.due!==null?E0[F.due]:F.perfect?U.star:F.band,re=12*G.flag;d.setMatrix($,rt(A,F.x,F.y,S,12,Math.max(.01,re),12,.6)),d.set("aCol",$,...Fe(ie),.15),$+=1}F.attackable&&!F.conquered&&!F.dim&&(_.setMatrix(Z,rt(A,F.x,F.y,S+7,2.6,2.6,2.6,Math.PI/4)),_.set("aCol",Z,...Fe(U.lit),1),Z+=1),j.nb=Q,j.np=Ne,j.nc=Re,j.nr=te});for(const G of c)G.body.commit(G.nb),G.plate.commit(G.np),G.cap.commit(G.nc),G.ring.commit(G.nr);d.commit($),_.commit(Z)},bands(P){r.uBands.value=P},dispose(){for(const P of c)P.body.dispose(),P.plate.dispose(),P.cap.dispose(),P.ring.dispose();d.dispose(),_.dispose(),w.dispose(),x.dispose(),L.dispose(),C.dispose(),i.remove(n)}}}const ko=i=>i<0?0:i>1?1:i,L0=i=>i<=0?0:i>=1?1:i<.5?2*i*i:1-(-2*i+2)**2/2,qt=(i,e)=>L0(ko(i-(e-1))),Yt=i=>{const e=Math.sin(i*12.9898+4.1414)*43758.5453;return e-Math.floor(e)},D0={A:.56,B:.4,T:.075,H:.6,P:.085,R:.46,O:.07},Di={X:.76,Z:.6,S:.04},al=.012,lr=[{axis:"x",side:1,openings:[{at:-.33,w:.16,lo:.16,hi:.44},{at:0,w:.16,lo:0,hi:.4,door:!0},{at:.33,w:.16,lo:.16,hi:.44}]},{axis:"x",side:-1,openings:[{at:-.25,w:.16,lo:.16,hi:.44},{at:.25,w:.16,lo:.16,hi:.44}]},{axis:"z",side:-1,openings:[{at:0,w:.15,lo:.16,hi:.44}]},{axis:"z",side:1,openings:[{at:0,w:.15,lo:.16,hi:.44}]}],I0=[[0,-.56,-.24,.3],[0,.06,.22,.12],[0,.4,.56,.2],[1,-.56,.08,.36],[1,-.56,-.22,.42],[1,.3,.56,.17],[2,-.33,.1,.38],[2,.1,.33,.21],[3,-.33,-.08,.15]],U0=[{x:.8,z:.3,n:3,gone:9},{x:.8,z:-.26,n:3,gone:5},{x:-.3,z:-.6,n:2,gone:4}];function F0(i){const e=Math.max(0,Math.min(10,Number.isFinite(i)?i:0)),{A:t,B:n,T:r,H:s,P:o,R:a,O:l}=D0,u=[],c=(b,A,v,g,y,P,U,B,V={})=>{y<=1e-4||P<=1e-4||U<=1e-4||u.push({shape:b,x:A,y:v,z:g,sx:y,sy:P,sz:U,yaw:V.yaw??0,tilt:V.tilt??0,roll:V.roll??0,tone:B,glow:V.glow??0})},h=(b,A,v,g,y,P)=>{if(v-A<=1e-4||y-g<=1e-4)return;const U=lr[b],B=(A+v)/2,V=v-A;U.axis==="x"?c("block",B,o+g,U.side*(n-r/2),V,y-g,r,P):c("block",U.side*(t-r/2),o+g,B,r,y-g,V,P)},d=b=>lr[b].axis==="x"?[-t,t]:[-n+r,n-r],m=qt(e,1),_=qt(e,2),M=qt(e,3)*(1-qt(e,9)),p=qt(e,10);if(_<1){I0.forEach(([A,v,g,y])=>{const[P,U]=d(A),B=y+(Math.min(y,.06+y*.3)-y)*m,V=1-_;h(A,Math.max(P,v),Math.min(U,g),-o,-o+(B+o)*V,m>.5?"stone":"ruin"),y>.2&&m<1&&h(A,Math.max(P,v)+(g-v)*.15,Math.max(P,v)+(g-v)*.45,B-o*.2,B+.05*(1-m),"ruin")});const b=m*(1-_);if(b>0){const A=t+.05,v=n+.05;for(const[g,y]of[[-A,-v],[A,-v],[-A,v],[A,v]])c("block",g,0,y,.03,.09*b,.03,"wood");for(const g of[-v,v])c("block",0,.07*b,g,2*A,.008,.008,"line");for(const g of[-A,A])c("block",g,.07*b,0,.008,.008,2*v,"line")}}if(_>0){const b=o,A=(2*t+2*al)*(.8+.2*_),v=(2*n+2*al)*(.8+.2*_);c("block",0,-.02,0,A,(b+.02)*_,v,"newStone"),c("block",0,-.02+(b+.02)*_*.45,0,A+.006,.01*_,v+.006,"base")}const f=1-m;if(f>0){for(let b=0;b<14;b+=1){const A=.25+.7*Yt(b),v=Yt(b+40)*Math.PI*2,g=.06+.07*Yt(b+80);c("block",Math.cos(v)*A*Di.X,-.01,Di.S+Math.sin(v)*A*(Di.Z-.08),g*1.3*f,g*.75*f,g*f,"ruin",{yaw:Yt(b+120)*3,tilt:(Yt(b+160)-.5)*.9,roll:(Yt(b+200)-.5)*.7})}for(let b=0;b<24;b+=1){const A=(Yt(b+300)*2-1)*(Di.X-.05),v=Di.S+(Yt(b+340)*2-1)*(Di.Z-.08),g=(.07+.09*Yt(b+380))*f;c("cone",A,-.01,v,.07+.05*Yt(b+420),g,.07+.05*Yt(b+460),"grass",{yaw:Yt(b)*3})}}if(U0.forEach((b,A)=>{const v=qt(e,1)*(1-qt(e,b.gone));if(v<=0)return;const g=.075;for(let y=0;y<b.n;y+=1){const P=b.n-y;for(let U=0;U<P;U+=1)for(let B=0;B<Math.max(1,P-1);B+=1)c("block",b.x+(U-(P-1)/2)*g*1.05,y*g*.85*v,b.z+(B-(Math.max(1,P-1)-1)/2)*g*1.1,g*v,g*.8*v,g*v,"stone",{yaw:(Yt(A*31+y*7+U*3+B)-.5)*.4})}}),M>0){const b=t+.1,A=n+.1,v=(s+.2)*M,g=.03,y=-.2,P=[[-b,-A],[-b,0],[-b,A],[y,A]];for(const[U,B]of P)c("block",U,0,B,g,v,g,"wood");for(const U of[.3,.62])U>v||(c("block",-b,U,0,.08,.022,2*A+.04,"wood"),c("block",(y-b)/2,U,A,y+b+.04,.022,.08,"wood"));c("block",-b-.005,.02,-A,.022,Math.hypot(2*A,.6)*M,.022,"wood",{tilt:Math.atan2(2*A,.6)})}const T=s*(.5*qt(e,4)+.5*qt(e,5)),w=qt(e,6);if(T>.001){lr.forEach((A,v)=>{const[g,y]=d(v),P="newStone";if(w<=0){h(v,g,y,0,T,P);return}let U=g;for(const B of A.openings){const V=B.w*w,W=(B.lo+B.hi)/2,oe=(B.hi-B.lo)/2*w,D=B.door===!0?0:W-oe,N=B.door===!0?B.hi*w:W+oe,$=B.at-V/2,Z=B.at+V/2;h(v,U,$,0,T,P),D>0&&h(v,$,Z,0,Math.min(D,T),P),N<T&&h(v,$,Z,N,T,P),U=Z}h(v,U,y,0,T,P)});const b=qt(e,5);if(b>0&&lr.forEach((A,v)=>{const[g,y]=d(v);h(v,g,y,T,T+.025*b,"base")}),w>0){const A=qt(e,9);lr.forEach(v=>{for(const g of v.openings){const y=g.w*w,P=g.door===!0?0:(g.lo+g.hi)/2-(g.hi-g.lo)/2*w,U=g.door===!0?g.hi*w:(g.hi-g.lo)*w,B=A>.5?r*.45:r*.85,V=A<=.5?"dark":g.door===!0?"wood":p>.5?"light":"glass",W=V==="light"?.95*p:0;v.axis==="x"?c("block",g.at,o+P,v.side*(n-B),y,U,.012,V,{glow:W}):c("block",v.side*(t-B),o+P,g.at,.012,U,y,V,{glow:W}),A>.5&&g.door!==!0&&(v.axis==="x"?c("block",g.at,o+P+U/2-.006,v.side*(n-B+.004*v.side),y,.012,.016,"wood"):c("block",v.side*(t-B+.004*v.side),o+P+U/2-.006,g.at,.016,.012,y,"wood"))}})}}const x=qt(e,7),L=o+s;if(x>0){const b=n+l,A=Math.hypot(b,a),v=Math.atan2(a,b);for(const y of[-1,1])c("block",0,L,y*(n-r/2),2*t,.025*x,.05,"wood");c("block",0,L+a*x-.03,0,(2*t+2*l)*x,.035,.04,"wood");const g=7;for(let y=0;y<g;y+=1){const P=ko((x*(g+2)-y)/3),U=-t-l*.5+y*(2*t+l)/(g-1);if(!(P<=0))for(const B of[-1,1])c("block",U,L-.03*Math.cos(v),B*(b-.03*Math.sin(v)),.035,A*P,.035,"wood",{tilt:-B*(Math.PI/2-v)})}}const C=qt(e,8);if(C>0&&(c("roof",0,L-.01,0,2*t+2*l,a*C+.012,2*(n+l)*(.92+.08*C),"roof"),c("block",.3,L+a*.35,-.12,.075,(a*.5+.06)*C,.075,"stone")),p>0){for(let A=0;A<3;A+=1){const v=ko(p*3-A);c("puff",.3+.04*A,L+a*.85+.06+A*.1,-.12-.05*A,(.07+.035*A)*v,(.06+.03*A)*v,(.07+.035*A)*v,"smoke",{glow:.3})}c("block",-t-l*.4,L+a-.04,0,.02,.38*p,.02,"trunk"),c("block",-t-l*.4+.1,L+a+.22*p,0,.18*p,.1*p,.012,"cloth",{glow:.25});const b=[[-.95,-.34,1],[.97,-.46,.85],[-.9,.5,.7]];for(const[A,v,g]of b){const y=p*g;c("block",A,0,v,.035,.12*y,.035,"trunk"),c("cone",A,.08*y,v,.26*y,.3*y,.26*y,"leaf"),c("cone",A,.24*y,v,.19*y,.26*y,.19*y,"leaf")}for(let A=0;A<3;A+=1)c("block",0,.002,n+.1+A*.13,.1*p,.012,.08,"stone",{yaw:(Yt(A+600)-.5)*.5})}return u}function N0(){const i=(c,h,d)=>[c,h,d],e=(...c)=>c.flat(),t=i(-.5,0,.5),n=i(.5,0,.5),r=i(.5,1,0),s=i(-.5,1,0),o=i(.5,0,-.5),a=i(-.5,0,-.5),l=[...e(t,n,r),...e(t,r,s),...e(o,a,s),...e(o,s,r),...e(a,t,s),...e(n,o,r)],u=new Tt;return u.setAttribute("position",new Ye(l,3)),u.computeVertexNormals(),u}const ll=i=>.2126*i[0]+.7152*i[1]+.0722*i[2];function O0(i,e){const t=_r(i),n=t[xt.stone];switch(e){case"ruin":return Oe(Oe(n,i.ink,.12),i.tree,.16);case"stone":return n;case"newStone":return Oe(Oe(n,t[xt.sand],.45),i.surface,.12);case"base":return Oe(n,i.ink,.18);case"line":return Oe(i.surface,[255,255,255],.4);case"wood":return t[xt.wood];case"roof":return t[xt.roof];case"grass":return Oe(i.tree,i.treeLight,.45);case"leaf":return i.tree;case"trunk":return i.trunk;case"dark":return Oe(ll(i.ink)<ll(i.land)?i.ink:i.land,[0,0,0],.55);case"glass":return Oe(i.ink,i.sky,.55);case"light":return[255,208,122];case"cloth":return i.lit;case"smoke":return Oe(i.surface,i.sky,.35);default:return n}}const Ys=["block","roof","cone","puff"];function B0(i,e,t){const n=new Ot;n.matrixAutoUpdate=!1,i.add(n);const r=t==="phone"?5:6,s={block:dt([{geo:new ft(1,1,1),at:Mt().makeTranslation(0,.5,0),part:0}]),roof:dt([{geo:N0(),part:0}]),cone:dt([{geo:new $n(.5,1,r,1),at:Mt().makeTranslation(0,.5,0),part:0}]),puff:dt([{geo:new Mn(.5,0),at:Mt().makeTranslation(0,.5,0),part:0}])},o={block:new Ze(n,s.block,Ht(e),{aCol:4},256),roof:new Ze(n,s.roof,Ht(e),{aCol:4},16),cone:new Ze(n,s.cone,Ht(e),{aCol:4},128),puff:new Ze(n,s.puff,Ht(e),{aCol:4},16)},a=new je,l=new je,u=new yn(0,0,0,"YXZ"),c=new Map,h=_=>{const M=Math.round(_*100)/100;let p=c.get(M);return p===void 0&&(p=F0(M),c.size>64&&c.clear(),c.set(M,p)),p};let d="",m=new Map;return{group:n,update(_,M){M.key!==d&&(d=M.key,m=new Map);const p=x=>{let L=m.get(x);return L===void 0&&(L=O0(M,x),m.set(x,L)),L},f=_.map(x=>({d:x,pieces:h(x.stage)})),T={block:0,roof:0,cone:0,puff:0};for(const x of f)for(const L of x.pieces)T[L.shape]+=1;for(const x of Ys)o[x].ensure(T[x]);const w={block:0,roof:0,cone:0,puff:0};for(const{d:x,pieces:L}of f){const C=x.l,b=Kr().half,A=.55*(x.dimK??(C.dim?1:0));for(const v of L){const g=o[v.shape],y=w[v.shape];a.makeTranslation(C.x+v.x*b,x.foot+v.y*b,-C.y+v.z*b),(v.yaw!==0||v.tilt!==0||v.roll!==0)&&(u.set(v.tilt,-v.yaw,v.roll,"YXZ"),a.multiply(l.makeRotationFromEuler(u))),a.multiply(l.makeScale(v.sx*b,v.sy*b,v.sz*b)),g.setMatrix(y,a),g.set("aCol",y,...Fe(Oe(p(v.tone),M.floor,A)),v.glow*(1-A)),w[v.shape]=y+1}}for(const x of Ys)o[x].commit(w[x])},counts(){return{block:o.block.mesh.count,roof:o.roof.mesh.count,cone:o.cone.mesh.count,puff:o.puff.mesh.count}},dispose(){for(const _ of Ys)o[_].dispose();i.remove(n)}}}const si=(i,e)=>{const t=Math.sin(i*12.9898+e*78.233)*43758.5453;return t-Math.floor(t)},cl=64;function k0(i,e,t,n){const r=new Ot;r.matrixAutoUpdate=!1,i.add(r);const s=t==="phone"?6:7,o=(T,w,x)=>({geo:new xn(T,w,x,5,1,!0),at:Mt().makeTranslation(0,x/2,0),part:1,role:xt.trunk}),a=(T,w,x)=>({geo:new $n(T,w,s,1,!0),at:Mt().makeTranslation(0,x,0),part:0}),l=dt([o(.05,.07,.25),a(.36,.42,.4),a(.28,.38,.65),a(.19,.34,.88)]),u=dt([o(.05,.07,.35),{geo:new Mn(.36,0),at:Mt().makeScale(1,.85,1).premultiply(Mt().makeTranslation(0,.6,0)),part:0},...t==="phone"?[]:[{geo:new Mn(.22,0),at:Mt().makeTranslation(.14,.92,-.05),part:0}]]),c=dt([o(.04,.06,.25),{geo:new Mn(.3,0),at:Mt().makeScale(.75,2,.75).premultiply(Mt().makeTranslation(0,.72,0)),part:0}]),h=[l,u,c].map(T=>new Ze(r,T,Ht(e,{sway:!0,jitter:!0}),{aCol:4},256)),d=n!==void 0?Zl(r,e,n,1):null,m=[],_=new je;let M="",p=null,f=-1;return{group:r,update(T,w,x,L=!1){const C=x.key!==M;if(C){M=x.key;const y=_r(x);for(const P of[l,u,c])fs(P,y)}if(!L&&!C&&T===p&&Math.abs(w-f)<.02)return;p=T,f=w;const b=[Oe(x.tree,x.treeShade,.35),x.tree,Oe(x.tree,x.treeLight,.3)],A=[0,0,0],v=Kl(x),g=$l(x);m.length=0;for(const y of h)y.ensure(T.length);for(const y of T){const P=si(y.x,y.y);if(si(y.y+3.1,y.x-7.7)>w)continue;const U=si(Math.floor(y.x/cl)+.37,Math.floor(y.y/cl)-.61),B=P<.75?U:si(y.x-1.3,y.y+2.9),V=B<.42?0:B<.8?1:2,W=y.size*(V===2?2.1:1.85)*(.9+.2*si(y.x+5.3,y.y-1.7)),oe=W*(.88+.24*si(y.y-4.1,y.x+8.3));h[V].setMatrix(A[V],rt(_,y.x,y.y,y.foot-.3,W,oe,W,P*6.28));const D=si(y.x*.7+9.1,y.y*.7-2.3)-.5;if(h[V].set("aCol",A[V],...Fe(Oe(b[V],D>0?x.treeLight:x.treeShade,Math.abs(D)*.3)),0),A[V]+=1,d!==null){const N=oe*(V===2?1.25:.95);m.push({x:y.x,y:y.y,foot:y.foot,r:W*(V===2?.24:.34),colour:g,a:.34,halo:!1,long:N*v.perH*.9})}}h.forEach((y,P)=>y.commit(A[P])),d==null||d.update(m,v)},count(){return h.reduce((T,w)=>T+w.mesh.count,0)},dispose(){for(const T of h)T.dispose();d==null||d.dispose(),i.remove(r)}}}const zo=7,z0=[196,62,48];function H0(i){if(i===sc)return[[.09,.11,.08,.2,-.13,.3],[.09,.11,.08,.2,.13,.3],[.23,.24,.23,.22,0,0],[.59,.15,.15,.15,0,.04]];const e=i>=0,t=e?Math.sin(i*2*Math.PI):0,n=.1,r=.13,s=.06,o=[n+(e?Math.max(0,t)*s:0),n*1.1,n*.8,n*1.3,-.11,t*r],a=[n+(e?Math.max(0,-t)*s:0),n*1.1,n*.8,n*1.3,.11,-t*r],l=e?Math.abs(Math.cos(i*2*Math.PI))*.02:0;return[o,a,[.45+l,.22,.27,.2,0,0],[.84+l,.15,.15,.15,0,.01]]}function G0(i,e){const t=new Ot;t.matrixAutoUpdate=!1,i.add(t);const n=dt([{geo:new Mn(1,2),part:0}]),r=new Ze(t,n,Ht(e),{aCol:4},64),s=new je;let o="";return{group:t,update(a,l){l.key!==o&&(o=l.key,fs(n,_r(l))),r.ensure(a.length*4);let u=0;for(const c of a){if(c.here<=.01)continue;const h=zo*(c.scale??1)*(.4+.6*c.here),d=rc(c.state),m=c.colour??(c.defender?Oe(l.floor,z0,d):Oe(l.floor,l.lit,d)),_=c.colour!==void 0?Oe(c.colour,[255,250,240],.55):m,M=Oe(m,l.floor,.35),p=Math.sin(c.yaw),f=Math.cos(c.yaw),T=Math.cos(c.yaw),w=-Math.sin(c.yaw);H0(c.step??-1).forEach(([x,L,C,b,A,v],g)=>{const y=c.x+(T*A+p*v)*h,P=c.y+(w*A+f*v)*h;r.setMatrix(u,rt(s,y,P,c.foot+x*h,L*h,C*h,b*h,c.yaw)),r.set("aCol",u,...Fe(g<2?M:g===2?m:_),c.colour!==void 0?.25:0),u+=1})}r.commit(u)},dispose(){r.dispose(),i.remove(t)}}}function V0(i,e){const t=i>=0,n=t?Math.sin(i*2*Math.PI):0,r=.1,s=.13,o=.06,a=t?Math.abs(Math.cos(i*2*Math.PI))*.02:0;return Xr(e,0,r+(t?Math.max(0,n)*o:0),r*1.1,r*.8,r*1.3,-.11,n*s),Xr(e,6,r+(t?Math.max(0,-n)*o:0),r*1.1,r*.8,r*1.3,.11,-n*s),Xr(e,12,.45+a,.22,.27,.2,0,0),Xr(e,18,.84+a,.15,.15,.15,0,.01),e}function Xr(i,e,t,n,r,s,o,a){i[e]=t,i[e+1]=n,i[e+2]=r,i[e+3]=s,i[e+4]=o,i[e+5]=a}const W0=`
attribute vec4 aCol;
attribute float aFade;
varying vec3 vN;
varying vec3 vW;
varying vec3 vC;
varying float vGlow;
varying float vA;
void main() {
  vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.0);
  vW = w.xyz;
  vN = normalize(mat3(modelMatrix) * mat3(instanceMatrix) * normal);
  vC = aCol.rgb;
  vGlow = aCol.a;
  vA = aFade;
  gl_Position = projectionMatrix * viewMatrix * w;
}
`,X0=`
${En}
varying vec3 vN;
varying vec3 vW;
varying vec3 vC;
varying float vGlow;
varying float vA;
void main() {
  vec3 n = normalize(vN);
  if (!gl_FrontFacing) n = -n;
  vec3 c = rimmed(shade(vC, n, 1.0), n, vW);
  c = mix(c, vC * 1.15 + 0.08, clamp(vGlow, 0.0, 1.0));
  gl_FragColor = vec4(fogged(c, vW), vA);
}
`;function q0(i,e,t){const n=new Ot;n.name="guardians",n.matrixAutoUpdate=!1,i.add(n);const r=dt([{geo:new Mn(1,t==="phone"?1:2),part:0}]),s=new At({vertexShader:W0,fragmentShader:X0,uniforms:{...e},transparent:!0,depthWrite:!0,side:On}),o=new Ze(n,r,s,{aCol:4,aFade:1},64);o.mesh.renderOrder=6;const a=new je,l=new Array(24).fill(0);return{group:n,update(u,c,h){o.ensure(u.n*4),o.mesh.renderOrder!==6&&(o.mesh.renderOrder=6);let d=0;for(let m=0;m<u.n;m+=1){const _=u.poses[m];if(_.here<=.01||_.alpha<=.01)continue;const M=c*_.scale*(.55+.45*_.here),p=h(m),f=Math.sin(_.yaw),T=Math.cos(_.yaw),w=Math.cos(_.yaw),x=-Math.sin(_.yaw);V0(_.step,l);for(let L=0;L<4;L+=1){let C=l[L*6],b=l[L*6+5];L===2&&(C-=.03*_.bow,b+=.06*_.bow),L===3&&(C-=.1*_.bow,b+=.17*_.bow);const A=l[L*6+4],v=_.x+(w*A+f*b)*M,g=_.y+(x*A+T*b)*M;o.setMatrix(d,rt(a,v,g,_.foot+C*M,l[L*6+1]*M,l[L*6+2]*M,l[L*6+3]*M,_.yaw));const y=L<2?p.feet:L===2?p.body:p.head;o.set("aCol",d,y[0]/255,y[1]/255,y[2]/255,L===3?.12:.04),o.set("aFade",d,_.alpha),d+=1}}o.commit(d)},clear(){o.commit(0)},dispose(){o.dispose(),i.remove(n)}}}function Y0(i,e){const t=new Ot;t.name="flowers",t.matrixAutoUpdate=!1,i.add(t);const n=dt([{geo:new Mn(1,0),part:0}]),r=new Ze(t,n,Ht(e),{aCol:4},32),s=new je;return{group:t,update(o,a){r.ensure(o.nFlowers);for(let l=0;l<o.nFlowers;l+=1){const u=o.flowers[l],c=1.9*u.size*u.k;r.setMatrix(l,rt(s,u.x,u.y,a(u.x,u.y)+.6*u.k,c,c*.42,c,l*.7)),r.set("aCol",l,u.tone[0]/255,u.tone[1]/255,u.tone[2]/255,.18)}r.commit(o.nFlowers)},clear(){r.commit(0)},dispose(){r.dispose(),i.remove(t)}}}const _t=(i,e,t)=>Mt().makeTranslation(i,e,t);function K0(i){switch(i){case"start":return[{geo:new ft(.22,1,.22),at:_t(-.75,.5,0),part:1,role:xt.stone},{geo:new ft(.22,1,.22),at:_t(.75,.5,0),part:1,role:xt.stone},{geo:new ft(1.8,.18,.3),at:_t(0,.98,0),part:1,role:xt.stone},{geo:new ft(1.1,.34,.06),at:_t(0,.72,.02),part:0},{geo:new xn(1.55,1.7,.05,10),at:_t(0,.025,.55),part:1,role:xt.sand},{geo:new xn(1,1.1,.07,10),at:_t(0,.06,.55),part:1,role:xt.stone},{geo:new ft(.07,.34,.07),at:_t(-1.25,.17,.9),part:1,role:xt.wood},{geo:new ft(.07,.34,.07),at:_t(1.25,.17,.9),part:1,role:xt.wood},{geo:new $n(.1,.22,4),at:_t(-1.25,.45,.9),part:2},{geo:new $n(.1,.22,4),at:_t(1.25,.45,.9),part:2}];case"story":return[{geo:new ft(1.8,.62,.9),at:_t(0,.31,0),part:1,role:xt.wood},{geo:new ft(.6,.42,.05),at:_t(0,.21,.46),part:1,role:xt.dark},{geo:new $n(1.35,.42,4),at:Mt().makeRotationY(Math.PI/4).premultiply(_t(0,.83,0)),part:0}];case"lesson":return[{geo:new ft(.1,.6,.1),at:_t(-.65,.3,0),part:1,role:xt.wood},{geo:new ft(.1,.6,.1),at:_t(.65,.3,0),part:1,role:xt.wood},{geo:new ft(1.7,.55,.08),at:_t(0,.72,0),part:0},{geo:new ft(1.45,.36,.02),at:_t(0,.72,.05),part:1,role:xt.dark}];case"station":return[{geo:new ft(1.5,.55,1.3),at:_t(0,.275,0),part:1,role:xt.wood},{geo:new $n(1.2,.45,4),at:Mt().makeRotationY(Math.PI/4).premultiply(_t(0,.77,0)),part:0},{geo:new ft(.34,.36,.05),at:_t(0,.18,.66),part:1,role:xt.dark},{geo:new ft(.2,.5,.2),at:_t(.45,.85,-.25),part:1,role:xt.stone}]}}const qr=["start","story","lesson","station"];function $0(i,e){const t=new Ot;t.matrixAutoUpdate=!1,i.add(t);const n=new Map,r=new Map;for(const a of qr){const l=dt(K0(a));n.set(a,l),r.set(a,new Ze(t,l,Ht(e),{aCol:4},8))}const s=new je;let o="";return{group:t,update(a,l){if(l.key!==o){o=l.key;const c=_r(l);for(const h of n.values())fs(h,c)}const u=new Map(qr.map(c=>[c,0]));for(const c of qr)r.get(c).ensure(a.filter(h=>h.b.kind===c).length);for(const c of a){const h=c.b,d=oc[h.kind],m=r.get(h.kind),_=u.get(h.kind);m.setMatrix(_,rt(s,h.x,h.y,c.foot-.2,d.half,d.h,d.half*(h.kind==="lesson"?.6:1)));const M=h.kind==="start"?l.lit:h.colour,p=Oe(M,l.floor,.6*(c.dimK??(h.dim?1:0)));m.set("aCol",_,...Fe(p),0),u.set(h.kind,_+1)}for(const c of qr)r.get(c).commit(u.get(c))},dispose(){for(const a of r.values())a.dispose();i.remove(t)}}}const ul=[214,198,168],hl=[132,122,106],j0=[247,243,232],Z0=[178,172,158];function J0(i,e){const t=new Ot;t.matrixAutoUpdate=!1,i.add(t);const n=new Ze(t,dt([{geo:new ft(1,1,1),at:Mt().makeTranslation(0,.5,0),part:0}]),Ht(e),{aCol:4},64),r=new je;return{group:t,update(s,o,a){const l=s.map(c=>({l:c,b:ac(c.wall,c.built)}));n.ensure(l.reduce((c,h)=>c+h.b.length,0));let u=0;for(const{l:c,b:h}of l)h.forEach((d,m)=>{const _=c.wall.begun?a.dark?Z0:j0:a.dark?hl:ul,M=lc*c.height,p=d.course===0||d.post?6:0;if(d.post){n.setMatrix(u,rt(r,d.x,d.y,o(d.x,d.y)-p,d.len,(d.course*M+2.5*c.height)*d.up+p,c.wall.thick+2.5,d.yaw)),n.set("aCol",u,...Fe(Oe(a.dark?hl:ul,a.dark?[40,38,34]:[96,84,66],.3)),0),u+=1;return}n.setMatrix(u,rt(r,d.x,d.y,o(d.x,d.y)-p+d.course*M,d.len,(M-.5)*d.up+p,c.wall.thick,d.yaw)),n.set("aCol",u,...Fe(Oe(_,a.floor,.06+.07*(m*7%4)-.05*d.course)),0),u+=1});n.commit(u)},dispose(){n.dispose(),i.remove(t)}}}const Ql=(i,e)=>({quiet:i.emph===0?1:0,sel:i.emph===2?1:0,up:(i.lift??0)>0?1:0,size:Jo[i.lift??0][0],rise:Jo[i.lift??0][1],gem:i.gem??e}),Ln=(i,e,t)=>Mt().makeTranslation(i,e,t);function Yr(i,e,t=0){const n=new Xi(i,1,e,1,t);return n.rotateX(-Math.PI/2),n}function is(i){const e=i.getAttribute("position").count;return i.setAttribute("aPart",new Ye(new Float32Array(e),1)),i.setAttribute("aRole",new Ye(new Float32Array(e),1)),i.setAttribute("aVCol",new Ye(new Float32Array(e*3),3)),i}function Q0(i,e){const t=pl(i,e),n=t.length/2,r=[],s=(a,l)=>[t[2*a%t.length],l,-t[(2*a+1)%t.length]];for(let a=0;a<n;a+=1)r.push(0,1,0,...s(a,1),...s(a+1,1)),r.push(...s(a,0),...s(a+1,0),...s(a+1,1),...s(a,0),...s(a+1,1),...s(a,1));const o=new Tt;return o.setAttribute("position",new Ye(r,3)),dt([{geo:o,part:0}])}function eg(i,e,t){const n=pl(i,e),r=n.length/2,s=[],o=[],a=(u,c)=>[n[2*u%n.length]*c,0,-n[(2*u+1)%n.length]*c];for(let u=0;u<r;u+=1)s.push(...a(u,t),...a(u+1,t),...a(u+1,1),...a(u,t),...a(u+1,1),...a(u,1));for(let u=0;u<s.length/3;u+=1)o.push(0,1,0);const l=new Tt;return l.setAttribute("position",new Ye(s,3)),l.setAttribute("normal",new Ye(o,3)),is(l)}const tg=i=>.7+1.6*(i.plinthK-1);function ng(i,e,t){const n=new Ot;n.matrixAutoUpdate=!1,i.add(n);const r=t==="phone"?20:32,s=()=>Ht(e),o=new Map,a=b=>{let A=o.get(b.key);return A===void 0&&(A={tier:new Ze(n,Q0(b,r),s(),{aCol:4},8),band:new Ze(n,eg(b,r,.94),s(),{aCol:4},8)},o.set(b.key,A)),A},l=new Ze(n,is(Yr(.9,r*2)),s(),{aCol:4},8),u=new Ze(n,is(Yr(.92,6,Math.PI/6)),s(),{aCol:4},8),c={uKnow:{value:[.18,.84,.92]},uStruct:{value:[.16,.21,.28]},uGround:{value:[.04,.06,.09]}},h=Yr(.66,r*2),d=new Ze(n,h,new At({vertexShader:Oo,fragmentShader:p0,uniforms:{...e,...c},polygonOffset:!0,polygonOffsetFactor:-1,polygonOffsetUnits:-2}),{aRing:4,aBand:3},8),m=new Ze(n,dt([{geo:new xn(.86,1,1,r/2,1),at:Ln(0,.5,0),part:0}]),s(),{aCol:4},8),_=new Ze(n,dt([{geo:new xn(.86,1,1,6,1),at:Ln(0,.5,0),part:0}]),s(),{aCol:4},8),M=new jo(.78,.13,6,14,Math.PI),p=new Ze(n,dt([{geo:M,at:Ln(0,.55,0),part:0},{geo:new ft(.26,.58,.26),at:Ln(-.78,.29,0),part:0},{geo:new ft(.26,.58,.26),at:Ln(.78,.29,0),part:0}]),s(),{aCol:4},16),f=new Ze(n,dt([{geo:new ft(.16,.5,.16),at:Ln(0,.25,0),part:0},{geo:new ft(1.6,1.05,.14),at:Ln(0,.98,0),part:0}]),s(),{aCol:4},16),T=new Ze(n,is(Yr(.62,24)),s(),{aCol:4},8),w=new Ze(n,dt([{geo:new di(1,0),at:Mt().makeScale(.62,.5,.62).premultiply(Ln(0,.5,0)),part:0}]),s(),{aCol:4},8),x=new Ze(n,dt([{geo:new xn(1,1,.06,r,1),at:Ln(0,.03,0),part:0}]),s(),{aCol:4},8),L=[l,u,d,m,_,p,f,T,w,x],C=new je;return{group:n,update(b,A,v,g,y,P,U=0,B=(V,W)=>W){var ye;c.uKnow.value=Fe(y.knowledge),c.uStruct.value=Fe(y.structure),c.uGround.value=Fe(y.ground);const V=(Q,Ne)=>Ne>0?Oe(Q,g.floor,.6*Ne):Q,W=P?u:l,oe=P?_:m;for(const Q of L)Q.ensure(Math.max(1,b.length+A.length));const D=b.map(({h:Q})=>Ic(Q.rank)),N=new Map;for(const Q of D)N.set(Q.key,(N.get(Q.key)??0)+Q.rings);for(const[Q,Ne]of N){const Re=a(D.find(te=>te.key===Q));Re.tier.ensure(Ne),Re.band.ensure(Ne)}const $=new Map;let Z=0,G=0,ne=0,F=0,j=0,le=0,ce=0,pe=0;b.forEach(({h:Q,foot:Ne,look:Re},te)=>{const I=D[te],fe=cc(Q)*I.sizeK,be=Uc(I),_e=Fc(I),xe=tg(I),Me=a(I),ae=Re??Ql(Q,y.choice),R=ae.sel,S=De=>ae.quiet>0?Oe(De,g.floor,.5*ae.quiet):De,H=Oe(y.structure,y.choice,R),ie=(De,Ee)=>De+(Ee-De)*R;let re=$.get(I.key)??0;_e.forEach((De,Ee)=>{const Ke=Ne+.7+(_e.length===1?0:(xe-.7)*Ee/(_e.length-1));Me.tier.setMatrix(re,rt(C,Q.x,Q.y,Ne-.4,fe*De,Ke-Ne+.4,fe*De)),Me.tier.set("aCol",re,...Fe(S(Oe(g.land,H,(P?.32:.28)+.08*Ee))),0),Me.band.setMatrix(re,rt(C,Q.x,Q.y,Ke+.03,fe*De,1,fe*De)),Me.band.set("aCol",re,...Fe(S(H)),ie(P?.5:.25,.7)),re+=1}),$.set(I.key,re);const ee=Ne+xe;W.setMatrix(Z,rt(C,Q.x,Q.y,Ne+.75,Q.ring,1,Q.ring)),W.set("aCol",Z,...Fe(S(H)),ie(P?.5:.2,.8)),Z+=1,d.setMatrix(G,rt(C,Q.x,Q.y,ee+.08,fe*be.progress,1,fe*be.progress));const Ie=Q.total===0?0:Q.shares[0]/100,de=Q.total===0?0:(Q.shares[0]+Q.shares[1])/100;d.set("aRing",G,Ie,de,ae.quiet,0),d.set("aBand",G,0,0,0),G+=1;const me=Q.total===0?0:Q.done/Q.total,Ve=fe*be.core,ue=uc(Q);oe.setMatrix(ne,rt(C,Q.x,Q.y,ee-.2,Ve,ue,Ve)),oe.set("aCol",ne,...Fe(S(Oe(Oe(g.land,y.structure,.9),y.knowledge,.15+.85*me))),ie(.15,.35)+.7*me),ne+=1;const Ae=Q.total===0?0:B(Q.key,me);if(Ae>.005){const De=Ve*.9*Math.sqrt(Ae);x.setMatrix(pe,rt(C,Q.x,Q.y,ee-.2+ue+.02,De,1,De)),x.set("aCol",pe,...Fe(S(g.water)),.25),pe+=1}const Le=Math.max(2.4,Ve*1.2)*(1+(ae.size-1)*.7);w.setMatrix(ce,rt(C,Q.x,Q.y,Ne+fc({...Q,lift:0})+ae.rise,Le,hc.h*ae.size,Le,U+te*.7)),w.set("aCol",ce,...Fe(Oe(S(Oe(Oe(y.structure,y.knowledge,.35+.65*me),y.choice,R)),ae.gem,ae.up)),(.35+.4*me)*(1-Math.max(R,ae.up))+.6*Math.max(R,ae.up)),ce+=1,Q.intro!==null&&(T.setMatrix(le,rt(C,Q.intro.x,Q.intro.y,v(Q.intro.x,Q.intro.y)+.85,4.2,1,4.2)),T.set("aCol",le,...Fe(S(y.knowledge)),.7),le+=1)});for(const[Q,Ne]of o){const Re=$.get(Q)??0;Ne.tier.commit(Re),Ne.band.commit(Re)}for(const{b:Q,foot:Ne,dimK:Re=Q.dim?1:0}of A){const te=Q.hub===void 0||(ye=b.find(_e=>_e.h.key===Q.hub))==null?void 0:ye.h,I=te===void 0?0:Math.atan2(Q.x-te.x,Q.y-te.y)+Math.PI,fe=dc,be=V(Q.kind==="lesson"?y.klass:Q.colour,Re);Q.kind==="lesson"?(f.setMatrix(j,rt(C,Q.x,Q.y,Ne,fe.half*.9,fe.h*.7,fe.half*.9,I)),f.set("aCol",j,...Fe(be),.3),j+=1):(p.setMatrix(F,rt(C,Q.x,Q.y,Ne,fe.half,fe.h*1.05,fe.half,I)),p.set("aCol",F,...Fe(be),.6),F+=1)}for(const[Q,Ne]of[[l,P?0:Z],[u,P?Z:0],[d,G],[m,P?0:ne],[_,P?ne:0],[p,F],[f,j],[T,le],[w,ce],[x,pe]])Q.commit(Ne)},dispose(){for(const b of L)b.dispose();for(const b of o.values())b.tier.dispose(),b.band.dispose();i.remove(n)}}}function ig(i,e){const t=new Ot;t.matrixAutoUpdate=!1,i.add(t);const n=()=>Ht(e),r=new Ze(t,dt([{geo:new di(1,0),at:Mt().makeScale(.8,1.3,.8),part:2}]),n(),{aCol:4},4),s=new Ze(t,dt([{geo:new di(1,0),part:2}]),n(),{aCol:4},16),o=new Ze(t,dt([{geo:new Mn(1,1),part:0}],!0),n(),{aCol:4},16),a=new Xi(.96,1,48,1);a.rotateX(-Math.PI/2);const l=new Ze(t,dt([{geo:a,part:0}],!0),n(),{aCol:4},4),u=new je;return{group:t,update(c){const{R:h}=c;r.ensure(1),s.ensure(c.pulses.length),o.ensure(c.orbs.length),l.ensure(1);let d=0,m=0,_=0,M=0;if(c.chosen!==null){const p=c.moving?Math.sin(c.t*2.2)*1.2:0;r.setMatrix(0,rt(u,c.chosen.x,c.chosen.y,c.chosen.top+11+p,3,3,3,c.moving?c.t*.8:Math.PI/4)),r.set("aCol",0,...Fe(h.choice),1),d=1}c.pulses.forEach((p,f)=>{s.setMatrix(f,rt(u,p.x,p.y,p.foot+2.2,1.7,1.7,1.7,Math.PI/4)),s.set("aCol",f,...Fe(h.choice),1),m=f+1}),c.orbit!==null&&c.orbs.length>0&&(l.setMatrix(0,rt(u,c.orbit.x,c.orbit.y,c.orbit.foot+.5,c.orbit.r,1,c.orbit.r)),l.set("aCol",0,...Fe(h.structure),.4),M=1),c.orbs.forEach((p,f)=>{const T=p.state==="full"?h.knowledge:p.state==="half"?Oe(h.knowledge,h.ground,.5):Oe(h.structure,h.ground,.2),w=2.1*Math.max(.05,p.here);o.setMatrix(f,rt(u,p.x,p.y,p.foot+3,w,w,w)),o.set("aCol",f,...Fe(T),p.state==="full"?.85:p.state==="half"?.4:.05),_=f+1}),r.commit(d),s.commit(m),o.commit(_),l.commit(M)},dispose(){for(const c of[r,s,o,l])c.dispose();i.remove(t)}}}const rg=i=>i.ink;function cg(i,e,t){let n;try{n=new Xm({canvas:i,antialias:!0,alpha:!1,powerPreference:e==="phone"?"low-power":"default",preserveDrawingBuffer:globalThis.__m3Keep===!0})}catch{return"nowebgl"}n.outputColorSpace=Kt,n.toneMapping=Fn,n.sortObjects=!0;let r=null;n.debug.onShaderError=(te,I,fe,be)=>{const _e=`${te.getProgramInfoLog(I)??""} ${te.getShaderInfoLog(fe)??""} ${te.getShaderInfoLog(be)??""}`.trim();r=_e.length>0?_e.slice(0,400):"shader"};let s=!1;const o=te=>{te.preventDefault(),s||t()};i.addEventListener("webglcontextlost",o);const a=new eh;a.matrixAutoUpdate=!1;const l=new ln(Qo,1,1,10);l.matrixAutoUpdate=!1,l.matrixWorldAutoUpdate=!1;const u=m0(),c=_0(a,u,Math.min(8,n.capabilities.getMaxAnisotropy())),h=ar(a,u,c.hU),d=new _c,m={value:0},_={value:0},M=ar(a,u,c.hU,_,2.1),p=ar(a,u,c.hU,m,2.2),f=[];let T={shown:null,split:null,t0:0};const w=new Map,x=[{value:0},{value:0}],L=[ar(a,u,c.hU,x[0]),ar(a,u,c.hU,x[1])],C=["",""];let b=null;const A=te=>{const I=new Ot;return I.name=te,I.matrixAutoUpdate=!1,a.add(I),I},v=Zl(A("blobs"),u,c.hU),g=P0(A("towers"),u,e),y=B0(A("labs"),u,e),P=$0(A("buildings"),u),U=k0(A("trees"),u,e,c.hU),B=G0(A("figures"),u),V=q0(a,u,e),W=Y0(a,u),oe=J0(A("wall"),u),D=ng(A("hubs"),u,e),N=ig(A("station"),u);let $="",Z=[0,0,0],G=null,ne=NaN,F=[],j=-1,le=null,ce=0;const pe=performance.now(),ye=n.compileAsync(a,l).then(()=>performance.now()-pe,()=>performance.now()-pe);let Q={w:0,h:0,dpr:0};const Ne=te=>{l.matrixWorld.fromArray(te.world),l.matrixWorldInverse.fromArray(te.view),l.projectionMatrix.fromArray(te.proj),l.projectionMatrixInverse.copy(l.projectionMatrix).invert(),l.near=te.near,l.far=te.far,l.aspect=te.aspect};return{ready:ye,frame:te=>{var J,se,we,Se,He,pt,bt,et,Vt,rn,ji,Zi,vn,pi;if(s)return;const I=performance.now(),{model:fe,anim:be,now:_e,vp:xe}=te,Me=fe.input,ae=Me.palette;(Q.w!==xe.w||Q.h!==xe.h||Q.dpr!==xe.dpr)&&(Q={w:xe.w,h:xe.h,dpr:xe.dpr},n.setPixelRatio(xe.dpr),n.setSize(xe.w,xe.h,!1)),Ne(te.cam),ae.key!==$&&($=ae.key,v0(u,ae),a.background=new ut().setRGB(ae.sky[0]/255,ae.sky[1]/255,ae.sky[2]/255,Kt),Z=[ae.sky[0],ae.sky[1],ae.sky[2]]),u.uFog.value=[te.cam.far*.5,te.cam.far*.97],u.uAir.value=[te.cam.dist*1.05,te.cam.dist*4.5,ae.dark?.3:.4];const R=be.ampAt(_e);u.uAmp.value=R,u.uAmpM.value=Oc(R,fe.terrain.ampRef),u.uTime.value=0,u.uDpr.value=xe.dpr,u.uSway.value=te.motion==="full"?1:0;const S=fe!==G,H=te.motion==="full",ie=(K,Ue)=>d.to(K,[Ue],_e,H)[0];if(S&&(c.update(fe,ae,rg(ae)),Me.ribbons!==T.shown)){const K=T.shown===null||!H?null:pc(T.shown,Me.ribbons);T={shown:Me.ribbons,split:K!==null&&K.come.length+K.gone.length>0?K:null,t0:_e}}{const K=T.split===null?1:mc(_e-T.t0);K>=1&&(T.split=null);const Ue=(Xe,st)=>Xe.update(st===Me.ribbons?fe:{...fe,input:{...Me,ribbons:st}},ae);Ue(h,((J=T.split)==null?void 0:J.kept)??Me.ribbons),Ue(p,((se=T.split)==null?void 0:se.come)??f),Ue(M,((we=T.split)==null?void 0:we.gone)??f),m.value=K,_.value=1-K,p.mesh.visible=M.mesh.visible=T.split!==null}c.syncFine(fe);const re=fe.terrain.fineV!==j;j=fe.terrain.fineV,c.frame(te.detail.subBorders,te.detail.contours,R,te.ripple?1:0,fe.terrain.ampRef),c.owners(Me.level>=2?1:Me.level===1?.3:0,te.motion==="full",Me.roles.losing,Me.roles.knowledge),c.tint(be.tintAt(_e)),c.ownLook(globalThis.__m3OwnLook??cr);{const K=Ue=>{const Xe=Ue==null?null:Ac(Ue.key);return Xe!==null&&"region"in Xe?Xe.region:null};c.hover(K((Se=te.outline)==null?void 0:Se.now),((He=te.outline)==null?void 0:He.nowA)??0,K((pt=te.outline)==null?void 0:pt.was),((bt=te.outline)==null?void 0:bt.wasA)??0)}c.reveal(be.revealAt(_e),Oe(ae.lit,[255,255,255],.45));const ee=2*Math.tan(Qo*Math.PI/360)/Math.max(1,xe.h);h.frame(ee),p.frame(ee),M.frame(ee);{const K=te.outline,Ue=b!==fe.terrain;b=fe.terrain;const Xe=ae.dark?Oe(ae.ink,[255,255,255],.35):Oe(ae.ink,[0,0,0],.2);[[(K==null?void 0:K.now)??null,(K==null?void 0:K.nowA)??0],[(K==null?void 0:K.was)??null,(K==null?void 0:K.wasA)??0]].forEach(([It,ot],Ut)=>{const wn=It===null||ot<=.01?"":It.key;if(wn!==C[Ut]||Ue){C[Ut]=wn;const jt=wn===""||It===null?[]:It.lines.map((Tn,gt)=>({key:`ol:${gt}`,kind:"focus",points:Tn,colour:Xe,width:1.2,style:"solid",strength:1,casing:!0,rank:30,target:null}));L[Ut].update({...fe,input:{...Me,ribbons:jt}},ae)}x[Ut].value=ot,L[Ut].frame(ee)})}if(te.sharp===!0&&te.focus!==void 0){const K=fe.raster,Ue=te.focus,Xe=1/(ee*Math.max(1,Ue.dist));if(K.texel*Xe>2.5){const st=Math.max(120,Ue.dist*1.5),It=e==="phone"?768:1024,ot=le===K?c.fineBorderField():null,Ut=2*st/It;if(!(ot!==null&&Ue.x-st*.8>=ot.x0&&Ue.x+st*.8<=ot.x0+ot.w*ot.texel&&Ue.y-st*.8>=ot.y0&&Ue.y+st*.8<=ot.y0+ot.h*ot.texel&&ot.texel<Ut*1.5)){le=K;const jt=[Ue.x-st,Ue.y-st,Ue.x+st,Ue.y+st];c.fineBorders(fe.input.fields!==void 0?gc(fe.input.regions,fe.input.fields,jt,It,!1):vc(fe.input.regions,jt,It))}}else c.fineBorderField()!==null&&c.fineBorders(null)}S&&le!==fe.raster&&c.fineBorderField()!==null&&(c.fineBorders(null),le=null);const Ie=[],de=[],me=Me.look==="station",Ve=$l(ae),ue=Kl(ae),Ae=(K,Ue)=>me?0:Math.min(K*ue.perH,Ue*9);for(const K of Me.towers){const Ue=Jt(fe,K.x,K.y,R),Xe=be.heightAt(K.id,_e)*(1-(((et=te.guardians)==null?void 0:et.frame.sink.get(K.id))??0)),st=d.to(`t:${K.id}`,[K.colour[0],K.colour[1],K.colour[2],K.wash,K.dim?1:0,(Me.level>0||K.attackable||K.conquered)&&(me||!K.dim)?1:0],_e,H),It=st[0]===K.colour[0]&&st[1]===K.colour[1]&&st[2]===K.colour[2]&&st[3]===K.wash;Ie.push({t:It?K:{...K,colour:[st[0],st[1],st[2]],wash:st[3]},foot:Ue,h:Xe,flag:be.flagAt(K.id,_e),dimK:st[4],ringK:st[5]}),Xe>1.5&&de.push({x:K.x,y:K.y,foot:Ue,r:K.r*(me?1.6:1.3),colour:Ve,a:.3,halo:!1,long:Ae(Xe,K.r)});const ot=ie(`c:${K.id}`,K.id===Me.chosen?1:0),Ut=K.id===Me.goal?1-ot:0;ot>.01&&de.push({x:K.x,y:K.y,foot:Ue,r:K.r*(1.5+.5*ot),colour:ae.lit,a:.95*ot,halo:!0}),Ut>.01&&de.push({x:K.x,y:K.y,foot:Ue,r:K.r*2,colour:ae.star,a:.85*Ut,halo:!0}),((Vt=te.highlight)==null?void 0:Vt.has(K.id))===!0&&de.push({x:K.x,y:K.y,foot:Ue,r:K.r*2.2,colour:ae.lit,a:.7,halo:!0})}const Le=me;g.update(Ie,ae,Me.level,{eye:te.cam.eye,pxK:ee,viewProj:te.cam.viewProj},Le?{roles:Me.roles,pulse:te.motion==="full"}:null),g.bands(te.detail.contours>0?1:.4);const De=[],Ee=[];for(const K of Me.labs){const Ue=Jt(fe,K.x,K.y,R);De.push({l:K,foot:Ue,dimK:ie(`l:${K.id}`,K.dim?1:0),stage:be.labStageAt(K.id,_e)}),de.push({x:K.x,y:K.y,foot:Ue,r:Kr().half*.85,colour:Ve,a:.3,halo:!1,long:Ae(Kr().half*1.1,Kr().half)})}y.update(De,ae);const Ke=[];P.update(Me.buildings.flatMap(K=>{const Ue=Jt(fe,K.x,K.y,R),Xe=ie(`b:${K.kind}:${K.id}`,K.dim?1:0);return de.push({x:K.x,y:K.y,foot:Ue,r:ps(K).half*1.3,colour:Ve,a:.3,halo:!1,long:Ae(ps(K).half*1.4,ps(K).half)}),K.hub!==void 0||Le&&(K.kind==="story"||K.kind==="lesson")?(Ke.push({b:K,foot:Ue,dimK:Xe}),[]):[{b:K,foot:Ue,dimK:Xe}]}),ae);const We=Me.hubs.map(K=>{K.gem!==void 0&&w.set(K.key,K.gem);const Ue=Ql(K,w.get(K.key)??Me.roles.choice),Xe=d.to(`h:${K.key}`,[Ue.quiet,Ue.sel,Ue.up,Ue.size,Ue.rise,...Ue.gem],_e,H);return{h:K,foot:Jt(fe,K.x,K.y,R),look:{quiet:Xe[0],sel:Xe[1],up:Xe[2],size:Xe[3],rise:Xe[4],gem:[Xe[5],Xe[6],Xe[7]]}}});if(D.update(We,Ke,(K,Ue)=>Jt(fe,K,Ue,R),ae,Me.roles,Le,0,(K,Ue)=>Nc.water(K,Ue,_e,te.motion)),Le){const K=Me.chosen===null?void 0:fe.towers.get(Me.chosen),Ue=K===void 0?null:{x:K.x,y:K.y,top:Jt(fe,K.x,K.y,R)+be.heightAt(K.id,_e)+xc},Xe=te.motion==="full",st=[];Me.ribbons.filter(jt=>jt.kind==="way").slice(0,48).forEach((jt,Tn)=>{const gt=jt.points;let Bn=0;for(let E=2;E<gt.length;E+=2)Bn+=Math.hypot(gt[E]-gt[E-2],gt[E+1]-gt[E-1]);if(Bn<=0)return;let kn=Xe?(_e/1e3*70+Tn*37)%Bn:Bn*.5;for(let E=2;E<gt.length;E+=2){const k=Math.hypot(gt[E]-gt[E-2],gt[E+1]-gt[E-1]);if(kn<=k||E===gt.length-2){const q=k>0?Math.min(1,kn/k):0,Y=gt[E-2]+(gt[E]-gt[E-2])*q,z=gt[E-1]+(gt[E+1]-gt[E-1])*q;st.push({x:Y,y:z,foot:Jt(fe,Y,z,R)});break}kn-=k}});const ot=Me.gather===null?void 0:fe.towers.get(Me.gather),Ut=[];let wn=null;if(ot!==void 0){const jt=be.figuresAt(_e).filter(E=>!E.home),Tn=ot.r*1.9,gt=Math.max(1,jt.length),Bn=Xe?_e/1e3*.35:0,kn=Jt(fe,ot.x,ot.y,R);wn={x:ot.x,y:ot.y,foot:kn,r:Tn},jt.forEach((E,k)=>{const q=Bn+k*2*Math.PI/gt;Ut.push({x:ot.x+Math.cos(q)*Tn,y:ot.y+Math.sin(q)*Tn,foot:kn,state:E.fig.state,here:Math.min(1,Math.max(.2,Mc((_e-E.born)/Sc)))})})}N.update({chosen:Ue,pulses:st,orbit:wn,orbs:Ut,R:Me.roles,t:0,moving:Xe})}else N.update({chosen:null,pulses:[],orbit:null,orbs:[],R:Me.roles,t:0,moving:!1});const ct=Le?[]:be.figuresAt(_e);if(oe.update(ct.flatMap(K=>K.walls),(K,Ue)=>Jt(fe,K,Ue,R),ae),!Le)for(const K of ct)Ee.push({x:K.x,y:K.y,foot:Jt(fe,K.x,K.y,R),yaw:K.yaw,state:K.fig.state,here:K.here,defender:!1,scale:yc/zo,step:te.motion==="full"&&K.moving?_e/360%1:-1});if(!Le){const K=Ec(ee*Math.max(1,((rn=te.focus)==null?void 0:rn.dist)??1),e)/zo;for(const Ue of wc(Me.walkers,e)){const Xe=Tc(Ue,_e,te.motion);Ee.push({x:Xe.x,y:Xe.y,foot:Jt(fe,Xe.x,Xe.y,R),yaw:Xe.yaw,state:"full",here:1,defender:!1,step:Xe.step,scale:K,colour:bc(((Zi=(ji=te.near)==null?void 0:ji.get(Ue.key))==null?void 0:Zi.over)===!0,((pi=(vn=te.near)==null?void 0:vn.get(Ue.key))==null?void 0:pi.ms)??null,te.motion,Ue.waits!==void 0)})}}B.update(Ee,ae);const O=Le?null:te.guardians??null;O!==null&&O.frame.n>0?V.update(O.frame,O.height,O.colours):V.clear(),O!==null&&O.frame.nFlowers>0?W.update(O.frame,(K,Ue)=>Jt(fe,K,Ue,R)):W.clear(),v.update(de,ue);const ge=Le?0:Math.min(te.detail.trees,(e==="phone"?900:1300)/Math.max(1,fe.trees.length));S||re||Math.abs(R-ne)>.01?(F=fe.trees.map(K=>({x:K[0],y:K[1],foot:Jt(fe,K[0],K[1],R),size:K[2]})),U.update(F,ge,ae,!0)):U.update(F,ge,ae),ne=R,G=fe,n.render(a,l),ce=performance.now()-I},verify(){const te=n.getContext(),I=te.drawingBufferWidth,fe=te.drawingBufferHeight,be=new Uint8Array(4),_e=Z,xe=new Set;let Me=0,ae=0;for(let R=1;R<=5;R+=1)for(let S=1;S<=5;S+=1)te.readPixels(Math.floor(I*S/6),Math.floor(fe*R/6),1,1,te.RGBA,te.UNSIGNED_BYTE,be),ae+=1,Math.abs(be[0]-_e[0])+Math.abs(be[1]-_e[1])+Math.abs(be[2]-_e[2])>6&&(Me+=1),xe.add(`${be[0]>>3},${be[1]>>3},${be[2]>>3}`);return{samples:ae,painted:Me,distinct:xe.size}},info(){var I;const te=n.info.render;return{calls:te.calls,triangles:te.triangles,programs:((I=n.info.programs)==null?void 0:I.length)??0,ms:ce,trees:U.count(),tiles:c.tiles(),samples:n.getContext().getParameter(n.getContext().SAMPLES),fine:(G==null?void 0:G.terrain.fine)!=null,fineBorders:c.fineBorderField()!==null}},failed:()=>r,lost:()=>{try{return n.getContext().isContextLost()}catch{return!0}},dispose(){s||(s=!0,i.removeEventListener("webglcontextlost",o),c.dispose(),h.dispose(),p.dispose(),M.dispose(),L[0].dispose(),L[1].dispose(),v.dispose(),g.dispose(),y.dispose(),P.dispose(),U.dispose(),B.dispose(),V.dispose(),W.dispose(),oe.dispose(),D.dispose(),N.dispose(),n.dispose(),n.forceContextLoss())}}}export{cg as createMap3DRenderer};
