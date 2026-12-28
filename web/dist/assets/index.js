(function polyfill() {
  const relList = document.createElement("link").relList;
  if (relList && relList.supports && relList.supports("modulepreload")) return;
  for (const link of document.querySelectorAll('link[rel="modulepreload"]')) processPreload(link);
  new MutationObserver((mutations) => {
    for (const mutation of mutations) {
      if (mutation.type !== "childList") continue;
      for (const node of mutation.addedNodes) if (node.tagName === "LINK" && node.rel === "modulepreload") processPreload(node);
    }
  }).observe(document, {
    childList: true,
    subtree: true
  });
  function getFetchOpts(link) {
    const fetchOpts = {};
    if (link.integrity) fetchOpts.integrity = link.integrity;
    if (link.referrerPolicy) fetchOpts.referrerPolicy = link.referrerPolicy;
    if (link.crossOrigin === "use-credentials") fetchOpts.credentials = "include";
    else if (link.crossOrigin === "anonymous") fetchOpts.credentials = "omit";
    else fetchOpts.credentials = "same-origin";
    return fetchOpts;
  }
  function processPreload(link) {
    if (link.ep) return;
    link.ep = true;
    const fetchOpts = getFetchOpts(link);
    fetch(link.href, fetchOpts);
  }
})();
// @__NO_SIDE_EFFECTS__
function makeMap(str) {
  const map = /* @__PURE__ */ Object.create(null);
  for (const key of str.split(",")) map[key] = 1;
  return (val) => val in map;
}
const EMPTY_OBJ = {};
const EMPTY_ARR = [];
const NOOP = () => {
};
const NO = () => false;
const isOn = (key) => key.charCodeAt(0) === 111 && key.charCodeAt(1) === 110 && // uppercase letter
(key.charCodeAt(2) > 122 || key.charCodeAt(2) < 97);
const isModelListener = (key) => key.startsWith("onUpdate:");
const extend = Object.assign;
const remove = (arr, el) => {
  const i = arr.indexOf(el);
  if (i > -1) {
    arr.splice(i, 1);
  }
};
const hasOwnProperty$b = Object.prototype.hasOwnProperty;
const hasOwn = (val, key) => hasOwnProperty$b.call(val, key);
const isArray$1 = Array.isArray;
const isMap = (val) => toTypeString(val) === "[object Map]";
const isSet = (val) => toTypeString(val) === "[object Set]";
const isDate = (val) => toTypeString(val) === "[object Date]";
const isRegExp = (val) => toTypeString(val) === "[object RegExp]";
const isFunction$1 = (val) => typeof val === "function";
const isString$1 = (val) => typeof val === "string";
const isSymbol$1 = (val) => typeof val === "symbol";
const isObject$1 = (val) => val !== null && typeof val === "object";
const isPromise = (val) => {
  return (isObject$1(val) || isFunction$1(val)) && isFunction$1(val.then) && isFunction$1(val.catch);
};
const objectToString$1 = Object.prototype.toString;
const toTypeString = (value) => objectToString$1.call(value);
const toRawType = (value) => {
  return toTypeString(value).slice(8, -1);
};
const isPlainObject = (val) => toTypeString(val) === "[object Object]";
const isIntegerKey = (key) => isString$1(key) && key !== "NaN" && key[0] !== "-" && "" + parseInt(key, 10) === key;
const isReservedProp = /* @__PURE__ */ makeMap(
  // the leading comma is intentional so empty string "" is also included
  ",key,ref,ref_for,ref_key,onVnodeBeforeMount,onVnodeMounted,onVnodeBeforeUpdate,onVnodeUpdated,onVnodeBeforeUnmount,onVnodeUnmounted"
);
const STRING_CACHE_MAX_SIZE = 1e4;
const cacheStringFunction = (fn2) => {
  let cache = /* @__PURE__ */ Object.create(null);
  let size = 0;
  return ((str) => {
    const hit = cache[str];
    if (hit !== void 0) return hit;
    if (++size > STRING_CACHE_MAX_SIZE) {
      cache = /* @__PURE__ */ Object.create(null);
      size = 1;
    }
    return cache[str] = fn2(str);
  });
};
const camelizeRE = /-\w/g;
const camelize = /* @__PURE__ */ cacheStringFunction((str) => {
  return str.replace(camelizeRE, (c) => c.slice(1).toUpperCase());
});
const hyphenateRE = /\B([A-Z])/g;
const hyphenate = /* @__PURE__ */ cacheStringFunction(
  (str) => str.replace(hyphenateRE, "-$1").toLowerCase()
);
const capitalize = /* @__PURE__ */ cacheStringFunction((str) => {
  return str.charAt(0).toUpperCase() + str.slice(1);
});
const toHandlerKey = /* @__PURE__ */ cacheStringFunction((str) => {
  const s = str ? `on${capitalize(str)}` : ``;
  return s;
});
const hasChanged = (value, oldValue) => !Object.is(value, oldValue);
const invokeArrayFns = (fns, ...arg) => {
  for (let i = 0; i < fns.length; i++) {
    fns[i](...arg);
  }
};
const def = (obj, key, value, writable = false) => {
  Object.defineProperty(obj, key, {
    configurable: true,
    enumerable: false,
    writable,
    value
  });
};
const looseToNumber$1 = (val) => {
  const n = parseFloat(val);
  return isNaN(n) ? val : n;
};
const toNumber$1 = (val) => {
  const n = isString$1(val) ? Number(val) : NaN;
  return isNaN(n) ? val : n;
};
let _globalThis;
const getGlobalThis = () => {
  return _globalThis || (_globalThis = typeof globalThis !== "undefined" ? globalThis : typeof self !== "undefined" ? self : typeof window !== "undefined" ? window : typeof global !== "undefined" ? global : {});
};
function normalizeStyle(value) {
  if (isArray$1(value)) {
    const res = {};
    for (let i = 0; i < value.length; i++) {
      const item = value[i];
      const normalized = isString$1(item) ? parseStringStyle(item) : normalizeStyle(item);
      if (normalized) {
        for (const key in normalized) {
          res[key] = normalized[key];
        }
      }
    }
    return res;
  } else if (isString$1(value) || isObject$1(value)) {
    return value;
  }
}
const listDelimiterRE = /;(?![^(]*\))/g;
const propertyDelimiterRE = /:([^]+)/;
const styleCommentRE = /"(?:[^"\\]|\\[^])*"|'(?:[^'\\]|\\[^])*'|\\[^]|\/\*[^]*?\*\//g;
function parseStringStyle(cssText) {
  const ret = {};
  cssText.replace(styleCommentRE, (match) => match.startsWith("/*") ? "" : match).split(listDelimiterRE).forEach((item) => {
    if (item) {
      const tmp = item.split(propertyDelimiterRE);
      tmp.length > 1 && (ret[tmp[0].trim()] = tmp[1].trim());
    }
  });
  return ret;
}
function normalizeClass(value) {
  let res = "";
  if (isString$1(value)) {
    res = value;
  } else if (isArray$1(value)) {
    for (let i = 0; i < value.length; i++) {
      const normalized = normalizeClass(value[i]);
      if (normalized) {
        res += normalized + " ";
      }
    }
  } else if (isObject$1(value)) {
    for (const name in value) {
      if (value[name]) {
        res += name + " ";
      }
    }
  }
  return res.trim();
}
function normalizeProps(props) {
  if (!props) return null;
  let { class: klass, style } = props;
  if (klass && !isString$1(klass)) {
    props.class = normalizeClass(klass);
  }
  if (style) {
    props.style = normalizeStyle(style);
  }
  return props;
}
const specialBooleanAttrs = `itemscope,allowfullscreen,disablepictureinpicture,disableremoteplayback,formnovalidate,ismap,nomodule,novalidate,playsinline,readonly`;
const isSpecialBooleanAttr = /* @__PURE__ */ makeMap(specialBooleanAttrs);
function includeBooleanAttr(value) {
  return !!value || value === "";
}
function looseCompareArrays(a, b, seen2) {
  if (a.length !== b.length) return false;
  let equal = true;
  for (let i = 0; equal && i < a.length; i++) {
    equal = looseEqual(a[i], b[i], seen2);
  }
  return equal;
}
function looseCompareCollections(a, b, seen2) {
  if (a.size !== b.size) return false;
  const candidates = Array.from(b);
  const matched = new Uint8Array(candidates.length);
  for (const item of a) {
    let index = -1;
    for (let i = 0; i < candidates.length; i++) {
      if (!matched[i] && looseEqual(item, candidates[i], seen2)) {
        index = i;
        break;
      }
    }
    if (index < 0) return false;
    matched[index] = 1;
  }
  return true;
}
function looseCompareObjects(a, b, seen2) {
  let aValidType = isMap(a);
  let bValidType = isMap(b);
  if (aValidType || bValidType) {
    return aValidType && bValidType ? looseCompareCollections(a, b, seen2) : false;
  }
  aValidType = isSet(a);
  bValidType = isSet(b);
  if (aValidType || bValidType) {
    return aValidType && bValidType ? looseCompareCollections(a, b, seen2) : false;
  }
  const aKeysCount = Object.keys(a).length;
  const bKeysCount = Object.keys(b).length;
  if (aKeysCount !== bKeysCount) {
    return false;
  }
  for (const key in a) {
    const aHasKey = hasOwn(a, key);
    const bHasKey = hasOwn(b, key);
    if (aHasKey && !bHasKey || !aHasKey && bHasKey || !looseEqual(a[key], b[key], seen2)) {
      return false;
    }
  }
  return toComparableString(a) === toComparableString(b);
}
function looseCompareNested(a, b, seen2, compare) {
  if (!seen2) {
    seen2 = [/* @__PURE__ */ new Map(), /* @__PURE__ */ new Map()];
  }
  const [seenA, seenB] = seen2;
  if (seenA.has(a) || seenB.has(b)) {
    return seenA.get(a) === b && seenB.get(b) === a;
  }
  seenA.set(a, b);
  seenB.set(b, a);
  const equal = compare(a, b, seen2);
  seenA.delete(a);
  seenB.delete(b);
  return equal;
}
function looseEqual(a, b, seen2) {
  if (a === b) return true;
  let aValidType = isDate(a);
  let bValidType = isDate(b);
  if (aValidType || bValidType) {
    return aValidType && bValidType ? a.getTime() === b.getTime() : false;
  }
  aValidType = isSymbol$1(a);
  bValidType = isSymbol$1(b);
  if (aValidType || bValidType) {
    return a === b;
  }
  aValidType = isArray$1(a);
  bValidType = isArray$1(b);
  if (aValidType || bValidType) {
    return aValidType && bValidType ? looseCompareNested(a, b, seen2, looseCompareArrays) : false;
  }
  aValidType = isObject$1(a);
  bValidType = isObject$1(b);
  if (aValidType || bValidType) {
    if (!aValidType || !bValidType) {
      return false;
    }
    return looseCompareNested(a, b, seen2, looseCompareObjects);
  }
  return String(a) === String(b);
}
function looseIndexOf(arr, val) {
  return arr.findIndex((item) => looseEqual(item, val));
}
function toComparableString(value) {
  return Object.getPrototypeOf(value) === null && value[Symbol.toPrimitive] == null && typeof value.toString !== "function" && typeof value.valueOf !== "function" ? toTypeString(value) : String(value);
}
const isRef$1 = (val) => {
  return !!(val && val["__v_isRef"] === true);
};
const toDisplayString = (val) => {
  return isString$1(val) ? val : val == null ? "" : isArray$1(val) || isObject$1(val) && (val.toString === objectToString$1 || !isFunction$1(val.toString)) ? isRef$1(val) ? toDisplayString(val.value) : JSON.stringify(val, replacer, 2) : String(val);
};
const replacer = (_key, val) => {
  if (isRef$1(val)) {
    return replacer(_key, val.value);
  } else if (isMap(val)) {
    return {
      [`Map(${val.size})`]: [...val.entries()].reduce(
        (entries, [key, val2], i) => {
          entries[stringifySymbol(key, i) + " =>"] = val2;
          return entries;
        },
        {}
      )
    };
  } else if (isSet(val)) {
    return {
      [`Set(${val.size})`]: [...val.values()].map((v) => stringifySymbol(v))
    };
  } else if (isSymbol$1(val)) {
    return stringifySymbol(val);
  } else if (isObject$1(val) && !isArray$1(val) && !isPlainObject(val)) {
    return String(val);
  }
  return val;
};
const stringifySymbol = (v, i = "") => {
  var _a2;
  return (
    // Symbol.description in es2019+ so we need to cast here to pass
    // the lib: es2016 check
    isSymbol$1(v) ? `Symbol(${(_a2 = v.description) != null ? _a2 : i})` : v
  );
};
let activeEffectScope;
class EffectScope {
  // TODO isolatedDeclarations "__v_skip"
  constructor(detached = false) {
    this.detached = detached;
    this._active = true;
    this._on = 0;
    this.effects = [];
    this.cleanups = [];
    this._isPaused = false;
    this._warnOnRun = true;
    this.__v_skip = true;
    if (!detached && activeEffectScope) {
      if (activeEffectScope.active) {
        this.parent = activeEffectScope;
        this.index = (activeEffectScope.scopes || (activeEffectScope.scopes = [])).push(
          this
        ) - 1;
      } else {
        this._active = false;
        this._warnOnRun = false;
      }
    }
  }
  get active() {
    return this._active;
  }
  pause() {
    if (this._active) {
      this._isPaused = true;
      let i, l;
      if (this.scopes) {
        const scopes = this.scopes.slice();
        for (i = 0, l = scopes.length; i < l; i++) {
          scopes[i].pause();
        }
      }
      for (i = 0, l = this.effects.length; i < l; i++) {
        this.effects[i].pause();
      }
    }
  }
  /**
   * Resumes the effect scope, including all child scopes and effects.
   */
  resume() {
    if (this._active) {
      if (this._isPaused) {
        this._isPaused = false;
        let i, l;
        if (this.scopes) {
          const scopes = this.scopes.slice();
          for (i = 0, l = scopes.length; i < l; i++) {
            scopes[i].resume();
          }
        }
        const effects = this.effects.slice();
        for (i = 0, l = effects.length; i < l; i++) {
          effects[i].resume();
        }
      }
    }
  }
  run(fn2) {
    if (this._active) {
      const currentEffectScope = activeEffectScope;
      try {
        activeEffectScope = this;
        return fn2();
      } finally {
        activeEffectScope = currentEffectScope;
      }
    }
  }
  /**
   * This should only be called on non-detached scopes
   * @internal
   */
  on() {
    if (++this._on === 1) {
      this.prevScope = activeEffectScope;
      activeEffectScope = this;
    }
  }
  /**
   * This should only be called on non-detached scopes
   * @internal
   */
  off() {
    if (this._on > 0 && --this._on === 0) {
      if (activeEffectScope === this) {
        activeEffectScope = this.prevScope;
      } else {
        let current = activeEffectScope;
        while (current) {
          if (current.prevScope === this) {
            current.prevScope = this.prevScope;
            break;
          }
          current = current.prevScope;
        }
      }
      this.prevScope = void 0;
    }
  }
  stop(fromParent) {
    if (this._active) {
      this._active = false;
      let i, l;
      for (i = 0, l = this.effects.length; i < l; i++) {
        this.effects[i].stop();
      }
      this.effects.length = 0;
      for (i = 0, l = this.cleanups.length; i < l; i++) {
        this.cleanups[i]();
      }
      this.cleanups.length = 0;
      if (this.scopes) {
        const scopes = this.scopes.slice();
        for (i = 0, l = scopes.length; i < l; i++) {
          scopes[i].stop(true);
        }
        this.scopes.length = 0;
      }
      if (!this.detached && this.parent && !fromParent) {
        const last = this.parent.scopes.pop();
        if (last && last !== this) {
          this.parent.scopes[this.index] = last;
          last.index = this.index;
        }
      }
      this.parent = void 0;
    }
  }
}
function getCurrentScope() {
  return activeEffectScope;
}
function onScopeDispose(fn2, failSilently = false) {
  if (activeEffectScope) {
    if (activeEffectScope.active) {
      activeEffectScope.cleanups.push(fn2);
    } else {
      fn2();
    }
  }
}
let activeSub;
const pausedQueueEffects = /* @__PURE__ */ new WeakSet();
class ReactiveEffect {
  constructor(fn2) {
    this.fn = fn2;
    this.deps = void 0;
    this.depsTail = void 0;
    this.flags = 1 | 4;
    this.next = void 0;
    this.cleanup = void 0;
    this.scheduler = void 0;
    if (activeEffectScope) {
      if (activeEffectScope.active) {
        activeEffectScope.effects.push(this);
      } else {
        this.flags &= -2;
      }
    }
  }
  pause() {
    this.flags |= 64;
  }
  resume() {
    if (this.flags & 64) {
      this.flags &= -65;
      if (pausedQueueEffects.has(this)) {
        pausedQueueEffects.delete(this);
        this.trigger();
      }
    }
  }
  /**
   * @internal
   */
  notify() {
    if (this.flags & 2 && !(this.flags & 32)) {
      return;
    }
    if (!(this.flags & 8)) {
      batch(this);
    }
  }
  run() {
    if (!(this.flags & 1)) {
      return this.fn();
    }
    this.flags |= 2;
    cleanupEffect(this);
    prepareDeps(this);
    const prevEffect = activeSub;
    const prevShouldTrack = shouldTrack;
    activeSub = this;
    shouldTrack = true;
    try {
      return this.fn();
    } finally {
      cleanupDeps(this);
      activeSub = prevEffect;
      shouldTrack = prevShouldTrack;
      this.flags &= -3;
    }
  }
  stop() {
    if (this.flags & 1) {
      for (let link = this.deps; link; link = link.nextDep) {
        removeSub(link);
      }
      this.deps = this.depsTail = void 0;
      cleanupEffect(this);
      this.onStop && this.onStop();
      this.flags &= -2;
    }
  }
  trigger() {
    if (this.flags & 64) {
      pausedQueueEffects.add(this);
    } else if (this.scheduler) {
      this.scheduler();
    } else {
      this.runIfDirty();
    }
  }
  /**
   * @internal
   */
  runIfDirty() {
    if (isDirty(this)) {
      this.run();
    }
  }
  get dirty() {
    return isDirty(this);
  }
}
let batchDepth = 0;
let batchedSub;
let batchedComputed;
function batch(sub, isComputed = false) {
  sub.flags |= 8;
  if (isComputed) {
    sub.next = batchedComputed;
    batchedComputed = sub;
    return;
  }
  sub.next = batchedSub;
  batchedSub = sub;
}
function startBatch() {
  batchDepth++;
}
function endBatch() {
  if (--batchDepth > 0) {
    return;
  }
  if (batchedComputed) {
    let e = batchedComputed;
    batchedComputed = void 0;
    while (e) {
      const next = e.next;
      e.next = void 0;
      e.flags &= -9;
      e = next;
    }
  }
  let error;
  while (batchedSub) {
    let e = batchedSub;
    batchedSub = void 0;
    while (e) {
      const next = e.next;
      e.next = void 0;
      e.flags &= -9;
      if (e.flags & 1) {
        try {
          ;
          e.trigger();
        } catch (err) {
          if (!error) error = err;
        }
      }
      e = next;
    }
  }
  if (error) throw error;
}
function prepareDeps(sub) {
  for (let link = sub.deps; link; link = link.nextDep) {
    link.version = -1;
    link.prevActiveLink = link.dep.activeLink;
    link.dep.activeLink = link;
  }
}
function cleanupDeps(sub) {
  let head;
  let tail = sub.depsTail;
  let link = tail;
  while (link) {
    const prev = link.prevDep;
    if (link.version === -1) {
      if (link === tail) tail = prev;
      removeSub(link);
      removeDep(link);
    } else {
      head = link;
    }
    link.dep.activeLink = link.prevActiveLink;
    link.prevActiveLink = void 0;
    link = prev;
  }
  sub.deps = head;
  sub.depsTail = tail;
}
function isDirty(sub) {
  for (let link = sub.deps; link; link = link.nextDep) {
    if (link.dep.version !== link.version || link.dep.computed && (refreshComputed(link.dep.computed) || link.dep.version !== link.version)) {
      return true;
    }
  }
  if (sub._dirty) {
    return true;
  }
  return false;
}
function refreshComputed(computed2) {
  if (computed2.flags & 4 && !(computed2.flags & 16)) {
    return;
  }
  computed2.flags &= -17;
  if (computed2.globalVersion === globalVersion) {
    return;
  }
  computed2.globalVersion = globalVersion;
  if (!computed2.isSSR && computed2.flags & 128 && (!computed2.deps && !computed2._dirty || !isDirty(computed2))) {
    return;
  }
  computed2.flags |= 2;
  const dep = computed2.dep;
  const prevSub = activeSub;
  const prevShouldTrack = shouldTrack;
  activeSub = computed2;
  shouldTrack = true;
  try {
    prepareDeps(computed2);
    const value = computed2.fn(computed2._value);
    if (dep.version === 0 || hasChanged(value, computed2._value)) {
      computed2.flags |= 128;
      computed2._value = value;
      dep.version++;
    }
  } catch (err) {
    dep.version++;
    throw err;
  } finally {
    activeSub = prevSub;
    shouldTrack = prevShouldTrack;
    cleanupDeps(computed2);
    computed2.flags &= -3;
  }
}
function removeSub(link, soft = false) {
  const { dep, prevSub, nextSub } = link;
  if (prevSub) {
    prevSub.nextSub = nextSub;
    link.prevSub = void 0;
  }
  if (nextSub) {
    nextSub.prevSub = prevSub;
    link.nextSub = void 0;
  }
  if (dep.subs === link) {
    dep.subs = prevSub;
    if (!prevSub && dep.computed) {
      dep.computed.flags &= -5;
      for (let l = dep.computed.deps; l; l = l.nextDep) {
        removeSub(l, true);
      }
    }
  }
  if (!soft && !--dep.sc && dep.map) {
    dep.map.delete(dep.key);
  }
}
function removeDep(link) {
  const { prevDep, nextDep } = link;
  if (prevDep) {
    prevDep.nextDep = nextDep;
    link.prevDep = void 0;
  }
  if (nextDep) {
    nextDep.prevDep = prevDep;
    link.nextDep = void 0;
  }
}
let shouldTrack = true;
const trackStack = [];
function pauseTracking() {
  trackStack.push(shouldTrack);
  shouldTrack = false;
}
function resetTracking() {
  const last = trackStack.pop();
  shouldTrack = last === void 0 ? true : last;
}
function cleanupEffect(e) {
  const { cleanup } = e;
  e.cleanup = void 0;
  if (cleanup) {
    const prevSub = activeSub;
    activeSub = void 0;
    try {
      cleanup();
    } finally {
      activeSub = prevSub;
    }
  }
}
let globalVersion = 0;
class Link {
  constructor(sub, dep) {
    this.sub = sub;
    this.dep = dep;
    this.version = dep.version;
    this.nextDep = this.prevDep = this.nextSub = this.prevSub = this.prevActiveLink = void 0;
  }
}
class Dep {
  // TODO isolatedDeclarations "__v_skip"
  constructor(computed2) {
    this.computed = computed2;
    this.version = 0;
    this.activeLink = void 0;
    this.subs = void 0;
    this.map = void 0;
    this.key = void 0;
    this.sc = 0;
    this.__v_skip = true;
  }
  track(debugInfo) {
    if (!activeSub || !shouldTrack || activeSub === this.computed) {
      return;
    }
    let link = this.activeLink;
    if (link === void 0 || link.sub !== activeSub) {
      link = this.activeLink = new Link(activeSub, this);
      if (!activeSub.deps) {
        activeSub.deps = activeSub.depsTail = link;
      } else {
        link.prevDep = activeSub.depsTail;
        activeSub.depsTail.nextDep = link;
        activeSub.depsTail = link;
      }
      addSub(link);
    } else if (link.version === -1) {
      link.version = this.version;
      if (link.nextDep) {
        const next = link.nextDep;
        next.prevDep = link.prevDep;
        if (link.prevDep) {
          link.prevDep.nextDep = next;
        }
        link.prevDep = activeSub.depsTail;
        link.nextDep = void 0;
        activeSub.depsTail.nextDep = link;
        activeSub.depsTail = link;
        if (activeSub.deps === link) {
          activeSub.deps = next;
        }
      }
    }
    return link;
  }
  trigger(debugInfo) {
    this.version++;
    globalVersion++;
    this.notify(debugInfo);
  }
  notify(debugInfo) {
    startBatch();
    try {
      if (false) ;
      for (let link = this.subs; link; link = link.prevSub) {
        if (link.sub.notify()) {
          ;
          link.sub.dep.notify();
        }
      }
    } finally {
      endBatch();
    }
  }
}
function addSub(link) {
  link.dep.sc++;
  if (link.sub.flags & 4) {
    const computed2 = link.dep.computed;
    if (computed2 && !link.dep.subs) {
      computed2.flags |= 4 | 16;
      for (let l = computed2.deps; l; l = l.nextDep) {
        addSub(l);
      }
    }
    const currentTail = link.dep.subs;
    if (currentTail !== link) {
      link.prevSub = currentTail;
      if (currentTail) currentTail.nextSub = link;
    }
    link.dep.subs = link;
  }
}
const targetMap = /* @__PURE__ */ new WeakMap();
const ITERATE_KEY = /* @__PURE__ */ Symbol(
  ""
);
const MAP_KEY_ITERATE_KEY = /* @__PURE__ */ Symbol(
  ""
);
const ARRAY_ITERATE_KEY = /* @__PURE__ */ Symbol(
  ""
);
function track(target, type, key) {
  if (shouldTrack && activeSub) {
    let depsMap = targetMap.get(target);
    if (!depsMap) {
      targetMap.set(target, depsMap = /* @__PURE__ */ new Map());
    }
    let dep = depsMap.get(key);
    if (!dep) {
      depsMap.set(key, dep = new Dep());
      dep.map = depsMap;
      dep.key = key;
    }
    {
      dep.track();
    }
  }
}
function trigger(target, type, key, newValue, oldValue, oldTarget) {
  const depsMap = targetMap.get(target);
  if (!depsMap) {
    globalVersion++;
    return;
  }
  const run = (dep) => {
    if (dep) {
      {
        dep.trigger();
      }
    }
  };
  startBatch();
  if (type === "clear") {
    depsMap.forEach(run);
  } else {
    const targetIsArray = isArray$1(target);
    const isArrayIndex = targetIsArray && isIntegerKey(key);
    if (targetIsArray && key === "length") {
      const newLength = Number(newValue);
      depsMap.forEach((dep, key2) => {
        if (key2 === "length" || key2 === ARRAY_ITERATE_KEY || !isSymbol$1(key2) && key2 >= newLength) {
          run(dep);
        }
      });
    } else {
      if (key !== void 0 || depsMap.has(void 0)) {
        run(depsMap.get(key));
      }
      if (isArrayIndex) {
        run(depsMap.get(ARRAY_ITERATE_KEY));
      }
      switch (type) {
        case "add":
          if (!targetIsArray) {
            run(depsMap.get(ITERATE_KEY));
            if (isMap(target)) {
              run(depsMap.get(MAP_KEY_ITERATE_KEY));
            }
          } else if (isArrayIndex) {
            run(depsMap.get("length"));
          }
          break;
        case "delete":
          if (!targetIsArray) {
            run(depsMap.get(ITERATE_KEY));
            if (isMap(target)) {
              run(depsMap.get(MAP_KEY_ITERATE_KEY));
            }
          }
          break;
        case "set":
          if (isMap(target)) {
            run(depsMap.get(ITERATE_KEY));
          }
          break;
      }
    }
  }
  endBatch();
}
function getDepFromReactive(object, key) {
  const depMap = targetMap.get(object);
  return depMap && depMap.get(key);
}
function reactiveReadArray(array) {
  const raw = /* @__PURE__ */ toRaw(array);
  if (raw === array) return raw;
  track(raw, "iterate", ARRAY_ITERATE_KEY);
  if (/* @__PURE__ */ isShallow(array)) return raw;
  if (!/* @__PURE__ */ isReadonly(array)) return raw.map(toReactive);
  return /* @__PURE__ */ isReactive(array) ? raw.map((item) => toReadonly(toReactive(item))) : raw.map(toReadonly);
}
function shallowReadArray(arr) {
  track(arr = /* @__PURE__ */ toRaw(arr), "iterate", ARRAY_ITERATE_KEY);
  return arr;
}
const toReadonlyReactive = (item) => toReadonly(toReactive(item));
function getWrapper(target) {
  if (/* @__PURE__ */ isReadonly(target)) {
    return /* @__PURE__ */ isReactive(target) ? toReadonlyReactive : toReadonly;
  }
  return toReactive;
}
const arrayInstrumentations = {
  __proto__: null,
  [Symbol.iterator]() {
    return iterator(this, Symbol.iterator, getWrapper(this));
  },
  concat(...args) {
    return reactiveReadArray(this).concat(
      ...args.map((x) => isArray$1(x) ? reactiveReadArray(x) : x)
    );
  },
  entries() {
    const wrap = getWrapper(this);
    return iterator(this, "entries", (value) => {
      value[1] = wrap(value[1]);
      return value;
    });
  },
  every(fn2, thisArg) {
    return apply$1(this, "every", fn2, thisArg, void 0, arguments);
  },
  filter(fn2, thisArg) {
    return apply$1(
      this,
      "filter",
      fn2,
      thisArg,
      (v) => v.map(getWrapper(this)),
      arguments
    );
  },
  find(fn2, thisArg) {
    return apply$1(
      this,
      "find",
      fn2,
      thisArg,
      // only the found item is wrapped, so read the flags only then
      (item) => getWrapper(this)(item),
      arguments
    );
  },
  findIndex(fn2, thisArg) {
    return apply$1(this, "findIndex", fn2, thisArg, void 0, arguments);
  },
  findLast(fn2, thisArg) {
    return apply$1(
      this,
      "findLast",
      fn2,
      thisArg,
      // only the found item is wrapped, so read the flags only then
      (item) => getWrapper(this)(item),
      arguments
    );
  },
  findLastIndex(fn2, thisArg) {
    return apply$1(this, "findLastIndex", fn2, thisArg, void 0, arguments);
  },
  // flat, flatMap could benefit from ARRAY_ITERATE but are not straight-forward to implement
  forEach(fn2, thisArg) {
    return apply$1(this, "forEach", fn2, thisArg, void 0, arguments);
  },
  includes(...args) {
    return searchProxy(this, "includes", args);
  },
  indexOf(...args) {
    return searchProxy(this, "indexOf", args);
  },
  join(separator) {
    return reactiveReadArray(this).join(separator);
  },
  // keys() iterator only reads `length`, no optimization required
  lastIndexOf(...args) {
    return searchProxy(this, "lastIndexOf", args);
  },
  map(fn2, thisArg) {
    return apply$1(this, "map", fn2, thisArg, void 0, arguments);
  },
  pop() {
    return noTracking(this, "pop");
  },
  push(...args) {
    return noTracking(this, "push", args);
  },
  reduce(fn2, ...args) {
    return reduce(this, "reduce", fn2, args);
  },
  reduceRight(fn2, ...args) {
    return reduce(this, "reduceRight", fn2, args);
  },
  shift() {
    return noTracking(this, "shift");
  },
  // slice could use ARRAY_ITERATE but also seems to beg for range tracking
  some(fn2, thisArg) {
    return apply$1(this, "some", fn2, thisArg, void 0, arguments);
  },
  splice(...args) {
    return noTracking(this, "splice", args);
  },
  toReversed() {
    return reactiveReadArray(this).toReversed();
  },
  toSorted(comparer) {
    return reactiveReadArray(this).toSorted(comparer);
  },
  toSpliced(...args) {
    return reactiveReadArray(this).toSpliced(...args);
  },
  unshift(...args) {
    return noTracking(this, "unshift", args);
  },
  values() {
    return iterator(this, "values", getWrapper(this));
  }
};
function iterator(self2, method, wrapValue) {
  const arr = shallowReadArray(self2);
  const methodFn = arr[method];
  const iter = methodFn.call(arr);
  if (arr !== self2 && !/* @__PURE__ */ isShallow(self2)) {
    if (iter[Symbol.toStringTag] === "Array Iterator") {
      const wrapped = Object.create(Object.getPrototypeOf(iter));
      wrapped.next = () => wrapResult(iter.next(), wrapValue);
      if (methodFn !== arrayProto$1[method]) {
        Object.defineProperties(wrapped, {
          return: {
            get() {
              const fn2 = iter.return;
              return typeof fn2 === "function" ? fn2.bind(iter) : fn2;
            }
          },
          throw: {
            get() {
              const fn2 = iter.throw;
              return typeof fn2 === "function" ? fn2.bind(iter) : fn2;
            }
          }
        });
      }
      return wrapped;
    }
    iter._next = iter.next;
    iter.next = () => wrapResult(iter._next(), wrapValue);
  }
  return iter;
}
function wrapResult(result, wrapValue) {
  if (!result.done) {
    result.value = wrapValue(result.value);
  }
  return result;
}
const arrayProto$1 = Array.prototype;
function apply$1(self2, method, fn2, thisArg, wrappedRetFn, args) {
  const arr = shallowReadArray(self2);
  const needsWrap = arr !== self2 && !/* @__PURE__ */ isShallow(self2);
  const methodFn = arr[method];
  if (methodFn !== arrayProto$1[method]) {
    const result2 = methodFn.apply(self2, args);
    return needsWrap ? toReactive(result2) : result2;
  }
  let wrappedFn = fn2;
  if (arr !== self2) {
    if (needsWrap) {
      const wrap = getWrapper(self2);
      wrappedFn = function(item, index) {
        return fn2.call(this, wrap(item), index, self2);
      };
    } else if (fn2.length > 2) {
      wrappedFn = function(item, index) {
        return fn2.call(this, item, index, self2);
      };
    }
  }
  const result = methodFn.call(arr, wrappedFn, thisArg);
  return needsWrap && wrappedRetFn ? wrappedRetFn(result) : result;
}
function reduce(self2, method, fn2, args) {
  const arr = shallowReadArray(self2);
  const needsWrap = arr !== self2 && !/* @__PURE__ */ isShallow(self2);
  let wrappedFn = fn2;
  let wrapInitialAccumulator = false;
  if (arr !== self2) {
    if (needsWrap) {
      const wrap = getWrapper(self2);
      wrapInitialAccumulator = args.length === 0;
      wrappedFn = function(acc, item, index) {
        if (wrapInitialAccumulator) {
          wrapInitialAccumulator = false;
          acc = wrap(acc);
        }
        return fn2.call(this, acc, wrap(item), index, self2);
      };
    } else if (fn2.length > 3) {
      wrappedFn = function(acc, item, index) {
        return fn2.call(this, acc, item, index, self2);
      };
    }
  }
  const result = arr[method](wrappedFn, ...args);
  return wrapInitialAccumulator ? getWrapper(self2)(result) : result;
}
function searchProxy(self2, method, args) {
  const arr = /* @__PURE__ */ toRaw(self2);
  track(arr, "iterate", ARRAY_ITERATE_KEY);
  const res = arr[method](...args);
  if ((res === -1 || res === false) && /* @__PURE__ */ isProxy(args[0])) {
    args[0] = /* @__PURE__ */ toRaw(args[0]);
    return arr[method](...args);
  }
  return res;
}
function noTracking(self2, method, args = []) {
  pauseTracking();
  startBatch();
  const res = (/* @__PURE__ */ toRaw(self2))[method].apply(self2, args);
  endBatch();
  resetTracking();
  return res;
}
const isNonTrackableKeys = /* @__PURE__ */ makeMap(`__proto__,__v_isRef,__isVue`);
const builtInSymbols = /* @__PURE__ */ new Set(
  /* @__PURE__ */ Object.getOwnPropertyNames(Symbol).filter((key) => key !== "arguments" && key !== "caller").map((key) => Symbol[key]).filter(isSymbol$1)
);
function hasOwnProperty$a(key) {
  if (!isSymbol$1(key)) key = String(key);
  const obj = /* @__PURE__ */ toRaw(this);
  track(obj, "has", key);
  return obj.hasOwnProperty(key);
}
class BaseReactiveHandler {
  constructor(_isReadonly = false, _isShallow = false) {
    this._isReadonly = _isReadonly;
    this._isShallow = _isShallow;
  }
  get(target, key, receiver) {
    if (key === "__v_skip") return target["__v_skip"];
    const isReadonly2 = this._isReadonly, isShallow2 = this._isShallow;
    if (key === "__v_isReactive") {
      return !isReadonly2;
    } else if (key === "__v_isReadonly") {
      return isReadonly2;
    } else if (key === "__v_isShallow") {
      return isShallow2;
    } else if (key === "__v_raw") {
      if (receiver === (isReadonly2 ? isShallow2 ? shallowReadonlyMap : readonlyMap : isShallow2 ? shallowReactiveMap : reactiveMap).get(target) || // receiver is not the reactive proxy, but has the same prototype
      // this means the receiver is a user proxy of the reactive proxy
      Object.getPrototypeOf(target) === Object.getPrototypeOf(receiver)) {
        return target;
      }
      return;
    }
    const targetIsArray = isArray$1(target);
    if (!isReadonly2) {
      let fn2;
      if (targetIsArray && (fn2 = arrayInstrumentations[key])) {
        return fn2;
      }
      if (key === "hasOwnProperty") {
        return hasOwnProperty$a;
      }
    }
    const res = Reflect.get(
      target,
      key,
      // if this is a proxy wrapping a ref, return methods using the raw ref
      // as receiver so that we don't have to call `toRaw` on the ref in all
      // its class methods
      /* @__PURE__ */ isRef(target) ? target : receiver
    );
    if (isSymbol$1(key) ? builtInSymbols.has(key) : isNonTrackableKeys(key)) {
      return res;
    }
    if (!isReadonly2) {
      track(target, "get", key);
    }
    if (isShallow2) {
      return res;
    }
    if (/* @__PURE__ */ isRef(res)) {
      const value = targetIsArray && isIntegerKey(key) ? res : res.value;
      return isReadonly2 && isObject$1(value) ? /* @__PURE__ */ readonly(value) : value;
    }
    if (isObject$1(res)) {
      return isReadonly2 ? /* @__PURE__ */ readonly(res) : /* @__PURE__ */ reactive(res);
    }
    return res;
  }
}
class MutableReactiveHandler extends BaseReactiveHandler {
  constructor(isShallow2 = false) {
    super(false, isShallow2);
  }
  set(target, key, value, receiver) {
    let oldValue = target[key];
    const isArrayWithIntegerKey = isArray$1(target) && isIntegerKey(key);
    if (!this._isShallow) {
      const isOldValueReadonly = /* @__PURE__ */ isReadonly(oldValue);
      if (!/* @__PURE__ */ isShallow(value) && !/* @__PURE__ */ isReadonly(value)) {
        oldValue = /* @__PURE__ */ toRaw(oldValue);
        value = /* @__PURE__ */ toRaw(value);
      }
      if (!isArrayWithIntegerKey && /* @__PURE__ */ isRef(oldValue) && !/* @__PURE__ */ isRef(value)) {
        if (isOldValueReadonly) {
          return true;
        } else {
          oldValue.value = value;
          return true;
        }
      }
    }
    const hadKey = isArrayWithIntegerKey ? Number(key) < target.length : hasOwn(target, key);
    const result = Reflect.set(
      target,
      key,
      value,
      /* @__PURE__ */ isRef(target) ? target : receiver
    );
    if (target === /* @__PURE__ */ toRaw(receiver) && result) {
      if (!hadKey) {
        trigger(target, "add", key, value);
      } else if (hasChanged(value, oldValue)) {
        trigger(target, "set", key, value);
      }
    }
    return result;
  }
  deleteProperty(target, key) {
    const hadKey = hasOwn(target, key);
    target[key];
    const result = Reflect.deleteProperty(target, key);
    if (result && hadKey) {
      trigger(target, "delete", key, void 0);
    }
    return result;
  }
  has(target, key) {
    const result = Reflect.has(target, key);
    if (!isSymbol$1(key) || !builtInSymbols.has(key)) {
      track(target, "has", key);
    }
    return result;
  }
  ownKeys(target) {
    track(
      target,
      "iterate",
      isArray$1(target) ? "length" : ITERATE_KEY
    );
    return Reflect.ownKeys(target);
  }
}
class ReadonlyReactiveHandler extends BaseReactiveHandler {
  constructor(isShallow2 = false) {
    super(true, isShallow2);
  }
  set(target, key) {
    return true;
  }
  deleteProperty(target, key) {
    return true;
  }
}
const mutableHandlers = /* @__PURE__ */ new MutableReactiveHandler();
const readonlyHandlers = /* @__PURE__ */ new ReadonlyReactiveHandler();
const shallowReactiveHandlers = /* @__PURE__ */ new MutableReactiveHandler(true);
const shallowReadonlyHandlers = /* @__PURE__ */ new ReadonlyReactiveHandler(true);
const toShallow = (value) => value;
const getProto = (v) => Reflect.getPrototypeOf(v);
function createIterableMethod(method, isReadonly2, isShallow2) {
  return function(...args) {
    const target = this["__v_raw"];
    const rawTarget = /* @__PURE__ */ toRaw(target);
    const targetIsMap = isMap(rawTarget);
    const isPair = method === "entries" || method === Symbol.iterator && targetIsMap;
    const isKeyOnly = method === "keys" && targetIsMap;
    const innerIterator = target[method](...args);
    const wrap = isShallow2 ? toShallow : isReadonly2 ? toReadonly : toReactive;
    !isReadonly2 && track(
      rawTarget,
      "iterate",
      isKeyOnly ? MAP_KEY_ITERATE_KEY : ITERATE_KEY
    );
    return extend(
      // inheriting all iterator properties
      Object.create(innerIterator),
      {
        // iterator protocol
        next() {
          const { value, done } = innerIterator.next();
          return done ? { value, done } : {
            value: isPair ? [wrap(value[0]), wrap(value[1])] : wrap(value),
            done
          };
        }
      }
    );
  };
}
function createReadonlyMethod(type) {
  return function(...args) {
    return type === "delete" ? false : type === "clear" ? void 0 : this;
  };
}
function createInstrumentations(readonly2, shallow) {
  const instrumentations = {
    get(key) {
      const target = this["__v_raw"];
      const rawTarget = /* @__PURE__ */ toRaw(target);
      const rawKey = /* @__PURE__ */ toRaw(key);
      if (!readonly2) {
        if (hasChanged(key, rawKey)) {
          track(rawTarget, "get", key);
        }
        track(rawTarget, "get", rawKey);
      }
      const { has } = getProto(rawTarget);
      const wrap = shallow ? toShallow : readonly2 ? toReadonly : toReactive;
      if (has.call(rawTarget, key)) {
        return wrap(target.get(key));
      } else if (has.call(rawTarget, rawKey)) {
        return wrap(target.get(rawKey));
      } else if (target !== rawTarget) {
        target.get(key);
      }
    },
    get size() {
      const target = this["__v_raw"];
      !readonly2 && track(/* @__PURE__ */ toRaw(target), "iterate", ITERATE_KEY);
      return target.size;
    },
    has(key) {
      const target = this["__v_raw"];
      const rawTarget = /* @__PURE__ */ toRaw(target);
      const rawKey = /* @__PURE__ */ toRaw(key);
      if (!readonly2) {
        if (hasChanged(key, rawKey)) {
          track(rawTarget, "has", key);
        }
        track(rawTarget, "has", rawKey);
      }
      return key === rawKey ? target.has(key) : target.has(key) || target.has(rawKey);
    },
    forEach(callback, thisArg) {
      const observed = this;
      const target = observed["__v_raw"];
      const rawTarget = /* @__PURE__ */ toRaw(target);
      const wrap = shallow ? toShallow : readonly2 ? toReadonly : toReactive;
      !readonly2 && track(rawTarget, "iterate", ITERATE_KEY);
      return target.forEach((value, key) => {
        return callback.call(thisArg, wrap(value), wrap(key), observed);
      });
    }
  };
  extend(
    instrumentations,
    readonly2 ? {
      add: createReadonlyMethod("add"),
      set: createReadonlyMethod("set"),
      delete: createReadonlyMethod("delete"),
      clear: createReadonlyMethod("clear")
    } : {
      add(value) {
        const target = /* @__PURE__ */ toRaw(this);
        const proto = getProto(target);
        const rawValue = /* @__PURE__ */ toRaw(value);
        const valueToAdd = !shallow && !/* @__PURE__ */ isShallow(value) && !/* @__PURE__ */ isReadonly(value) ? rawValue : value;
        const hadKey = proto.has.call(target, valueToAdd) || hasChanged(value, valueToAdd) && proto.has.call(target, value) || hasChanged(rawValue, valueToAdd) && proto.has.call(target, rawValue);
        if (!hadKey) {
          target.add(valueToAdd);
          trigger(target, "add", valueToAdd, valueToAdd);
        }
        return this;
      },
      set(key, value) {
        if (!shallow && !/* @__PURE__ */ isShallow(value) && !/* @__PURE__ */ isReadonly(value)) {
          value = /* @__PURE__ */ toRaw(value);
        }
        const target = /* @__PURE__ */ toRaw(this);
        const { has, get: get2 } = getProto(target);
        let hadKey = has.call(target, key);
        if (!hadKey) {
          key = /* @__PURE__ */ toRaw(key);
          hadKey = has.call(target, key);
        }
        const oldValue = get2.call(target, key);
        target.set(key, value);
        if (!hadKey) {
          trigger(target, "add", key, value);
        } else if (hasChanged(value, oldValue)) {
          trigger(target, "set", key, value);
        }
        return this;
      },
      delete(key) {
        const target = /* @__PURE__ */ toRaw(this);
        const { has, get: get2 } = getProto(target);
        let hadKey = has.call(target, key);
        if (!hadKey) {
          key = /* @__PURE__ */ toRaw(key);
          hadKey = has.call(target, key);
        }
        get2 ? get2.call(target, key) : void 0;
        const result = target.delete(key);
        if (hadKey) {
          trigger(target, "delete", key, void 0);
        }
        return result;
      },
      clear() {
        const target = /* @__PURE__ */ toRaw(this);
        const hadItems = target.size !== 0;
        const result = target.clear();
        if (hadItems) {
          trigger(
            target,
            "clear",
            void 0,
            void 0
          );
        }
        return result;
      }
    }
  );
  const iteratorMethods = [
    "keys",
    "values",
    "entries",
    Symbol.iterator
  ];
  iteratorMethods.forEach((method) => {
    instrumentations[method] = createIterableMethod(method, readonly2, shallow);
  });
  return instrumentations;
}
function createInstrumentationGetter(isReadonly2, shallow) {
  const instrumentations = createInstrumentations(isReadonly2, shallow);
  return (target, key, receiver) => {
    if (key === "__v_isReactive") {
      return !isReadonly2;
    } else if (key === "__v_isReadonly") {
      return isReadonly2;
    } else if (key === "__v_isShallow") {
      return shallow;
    } else if (key === "__v_raw") {
      return target;
    }
    return Reflect.get(
      hasOwn(instrumentations, key) && key in target ? instrumentations : target,
      key,
      receiver
    );
  };
}
const mutableCollectionHandlers = {
  get: /* @__PURE__ */ createInstrumentationGetter(false, false)
};
const shallowCollectionHandlers = {
  get: /* @__PURE__ */ createInstrumentationGetter(false, true)
};
const readonlyCollectionHandlers = {
  get: /* @__PURE__ */ createInstrumentationGetter(true, false)
};
const shallowReadonlyCollectionHandlers = {
  get: /* @__PURE__ */ createInstrumentationGetter(true, true)
};
const reactiveMap = /* @__PURE__ */ new WeakMap();
const shallowReactiveMap = /* @__PURE__ */ new WeakMap();
const readonlyMap = /* @__PURE__ */ new WeakMap();
const shallowReadonlyMap = /* @__PURE__ */ new WeakMap();
function targetTypeMap(rawType) {
  switch (rawType) {
    case "Object":
    case "Array":
      return 1;
    case "Map":
    case "Set":
    case "WeakMap":
    case "WeakSet":
      return 2;
    default:
      return 0;
  }
}
// @__NO_SIDE_EFFECTS__
function reactive(target) {
  if (/* @__PURE__ */ isReadonly(target)) {
    return target;
  }
  return createReactiveObject(
    target,
    false,
    mutableHandlers,
    mutableCollectionHandlers,
    reactiveMap
  );
}
// @__NO_SIDE_EFFECTS__
function shallowReactive(target) {
  return createReactiveObject(
    target,
    false,
    shallowReactiveHandlers,
    shallowCollectionHandlers,
    shallowReactiveMap
  );
}
// @__NO_SIDE_EFFECTS__
function readonly(target) {
  return createReactiveObject(
    target,
    true,
    readonlyHandlers,
    readonlyCollectionHandlers,
    readonlyMap
  );
}
// @__NO_SIDE_EFFECTS__
function shallowReadonly(target) {
  return createReactiveObject(
    target,
    true,
    shallowReadonlyHandlers,
    shallowReadonlyCollectionHandlers,
    shallowReadonlyMap
  );
}
function createReactiveObject(target, isReadonly2, baseHandlers, collectionHandlers, proxyMap) {
  if (!isObject$1(target)) {
    return target;
  }
  if (target["__v_raw"] && !(isReadonly2 && target["__v_isReactive"])) {
    return target;
  }
  if (target["__v_skip"] || !Object.isExtensible(target)) {
    return target;
  }
  const existingProxy = proxyMap.get(target);
  if (existingProxy) {
    return existingProxy;
  }
  const targetType = targetTypeMap(toRawType(target));
  if (targetType === 0) {
    return target;
  }
  const proxy = new Proxy(
    target,
    targetType === 2 ? collectionHandlers : baseHandlers
  );
  proxyMap.set(target, proxy);
  return proxy;
}
// @__NO_SIDE_EFFECTS__
function isReactive(value) {
  if (/* @__PURE__ */ isReadonly(value)) {
    return /* @__PURE__ */ isReactive(value["__v_raw"]);
  }
  return !!(value && value["__v_isReactive"]);
}
// @__NO_SIDE_EFFECTS__
function isReadonly(value) {
  return !!(value && value["__v_isReadonly"]);
}
// @__NO_SIDE_EFFECTS__
function isShallow(value) {
  return !!(value && value["__v_isShallow"]);
}
// @__NO_SIDE_EFFECTS__
function isProxy(value) {
  return value ? !!value["__v_raw"] : false;
}
// @__NO_SIDE_EFFECTS__
function toRaw(observed) {
  const raw = observed && observed["__v_raw"];
  return raw ? /* @__PURE__ */ toRaw(raw) : observed;
}
function markRaw(value) {
  if (!hasOwn(value, "__v_skip") && Object.isExtensible(value)) {
    def(value, "__v_skip", true);
  }
  return value;
}
const toReactive = (value) => isObject$1(value) ? /* @__PURE__ */ reactive(value) : value;
const toReadonly = (value) => isObject$1(value) ? /* @__PURE__ */ readonly(value) : value;
// @__NO_SIDE_EFFECTS__
function isRef(r) {
  return r ? r["__v_isRef"] === true : false;
}
// @__NO_SIDE_EFFECTS__
function ref(value) {
  return createRef(value, false);
}
// @__NO_SIDE_EFFECTS__
function shallowRef(value) {
  return createRef(value, true);
}
function createRef(rawValue, shallow) {
  if (/* @__PURE__ */ isRef(rawValue)) {
    return rawValue;
  }
  return new RefImpl(rawValue, shallow);
}
class RefImpl {
  constructor(value, isShallow2) {
    this.dep = new Dep();
    this["__v_isRef"] = true;
    this["__v_isShallow"] = false;
    this._rawValue = isShallow2 ? value : /* @__PURE__ */ toRaw(value);
    this._value = isShallow2 ? value : toReactive(value);
    this["__v_isShallow"] = isShallow2;
  }
  get value() {
    {
      this.dep.track();
    }
    return this._value;
  }
  set value(newValue) {
    const oldValue = this._rawValue;
    const useDirectValue = this["__v_isShallow"] || /* @__PURE__ */ isShallow(newValue) || /* @__PURE__ */ isReadonly(newValue);
    newValue = useDirectValue ? newValue : /* @__PURE__ */ toRaw(newValue);
    if (hasChanged(newValue, oldValue)) {
      this._rawValue = newValue;
      this._value = useDirectValue ? newValue : toReactive(newValue);
      {
        this.dep.trigger();
      }
    }
  }
}
function unref(ref2) {
  return /* @__PURE__ */ isRef(ref2) ? ref2.value : ref2;
}
const shallowUnwrapHandlers = {
  get: (target, key, receiver) => key === "__v_raw" ? target : unref(Reflect.get(target, key, receiver)),
  set: (target, key, value, receiver) => {
    const oldValue = target[key];
    if (/* @__PURE__ */ isRef(oldValue) && !/* @__PURE__ */ isRef(value)) {
      oldValue.value = value;
      return true;
    } else {
      return Reflect.set(target, key, value, receiver);
    }
  }
};
function proxyRefs(objectWithRefs) {
  return /* @__PURE__ */ isReactive(objectWithRefs) ? objectWithRefs : new Proxy(objectWithRefs, shallowUnwrapHandlers);
}
// @__NO_SIDE_EFFECTS__
function toRefs(object) {
  const ret = isArray$1(object) ? new Array(object.length) : {};
  for (const key in object) {
    ret[key] = propertyToRef(object, key);
  }
  return ret;
}
class ObjectRefImpl {
  constructor(_object, key, _defaultValue) {
    this._object = _object;
    this._defaultValue = _defaultValue;
    this["__v_isRef"] = true;
    this._value = void 0;
    this._key = isSymbol$1(key) ? key : String(key);
    this._raw = /* @__PURE__ */ toRaw(_object);
    let shallow = true;
    let obj = _object;
    if (!isArray$1(_object) || isSymbol$1(this._key) || !isIntegerKey(this._key)) {
      do {
        shallow = !/* @__PURE__ */ isProxy(obj) || /* @__PURE__ */ isShallow(obj);
      } while (shallow && (obj = obj["__v_raw"]));
    }
    this._shallow = shallow;
  }
  get value() {
    let val = this._object[this._key];
    if (this._shallow) {
      val = unref(val);
    }
    return this._value = val === void 0 ? this._defaultValue : val;
  }
  set value(newVal) {
    if (this._shallow && /* @__PURE__ */ isRef(this._raw[this._key])) {
      const nestedRef = this._object[this._key];
      if (/* @__PURE__ */ isRef(nestedRef)) {
        nestedRef.value = newVal;
        return;
      }
    }
    this._object[this._key] = newVal;
  }
  get dep() {
    return getDepFromReactive(this._raw, this._key);
  }
}
class GetterRefImpl {
  constructor(_getter) {
    this._getter = _getter;
    this["__v_isRef"] = true;
    this["__v_isReadonly"] = true;
    this._value = void 0;
  }
  get value() {
    return this._value = this._getter();
  }
}
// @__NO_SIDE_EFFECTS__
function toRef(source, key, defaultValue) {
  if (/* @__PURE__ */ isRef(source)) {
    return source;
  } else if (isFunction$1(source)) {
    return new GetterRefImpl(source);
  } else if (isObject$1(source) && arguments.length > 1) {
    return propertyToRef(source, key, defaultValue);
  } else {
    return /* @__PURE__ */ ref(source);
  }
}
function propertyToRef(source, key, defaultValue) {
  return new ObjectRefImpl(source, key, defaultValue);
}
class ComputedRefImpl {
  constructor(fn2, setter, isSSR) {
    this.fn = fn2;
    this.setter = setter;
    this._value = void 0;
    this.dep = new Dep(this);
    this.__v_isRef = true;
    this.deps = void 0;
    this.depsTail = void 0;
    this.flags = 16;
    this.globalVersion = globalVersion - 1;
    this.next = void 0;
    this.effect = this;
    this["__v_isReadonly"] = !setter;
    this.isSSR = isSSR;
  }
  /**
   * @internal
   */
  notify() {
    this.flags |= 16;
    if (!(this.flags & 8) && // avoid infinite self recursion
    activeSub !== this) {
      batch(this, true);
      return true;
    }
  }
  get value() {
    const link = this.dep.track();
    refreshComputed(this);
    if (link) {
      link.version = this.dep.version;
    }
    return this._value;
  }
  set value(newValue) {
    if (this.setter) {
      this.setter(newValue);
    }
  }
}
// @__NO_SIDE_EFFECTS__
function computed$1(getterOrOptions, debugOptions, isSSR = false) {
  let getter;
  let setter;
  if (isFunction$1(getterOrOptions)) {
    getter = getterOrOptions;
  } else {
    getter = getterOrOptions.get;
    setter = getterOrOptions.set;
  }
  const cRef = new ComputedRefImpl(getter, setter, isSSR);
  return cRef;
}
const INITIAL_WATCHER_VALUE = {};
const cleanupMap = /* @__PURE__ */ new WeakMap();
let activeWatcher = void 0;
function onWatcherCleanup(cleanupFn, failSilently = false, owner = activeWatcher) {
  if (owner) {
    let cleanups = cleanupMap.get(owner);
    if (!cleanups) cleanupMap.set(owner, cleanups = []);
    cleanups.push(cleanupFn);
  }
}
function watch$1(source, cb, options = EMPTY_OBJ) {
  const { immediate, deep, once, scheduler, augmentJob, call, onStop } = options;
  const reactiveGetter = (source2) => {
    if (deep) return source2;
    if (/* @__PURE__ */ isShallow(source2) || deep === false || deep === 0)
      return traverse(source2, 1);
    return traverse(source2);
  };
  let effect2;
  let getter;
  let cleanup;
  let boundCleanup;
  let forceTrigger = false;
  let isMultiSource = false;
  if (/* @__PURE__ */ isRef(source)) {
    getter = () => source.value;
    forceTrigger = /* @__PURE__ */ isShallow(source);
  } else if (/* @__PURE__ */ isReactive(source)) {
    getter = () => reactiveGetter(source);
    forceTrigger = true;
  } else if (isArray$1(source)) {
    isMultiSource = true;
    forceTrigger = source.some((s) => /* @__PURE__ */ isReactive(s) || /* @__PURE__ */ isShallow(s));
    getter = () => source.map((s) => {
      if (/* @__PURE__ */ isRef(s)) {
        return s.value;
      } else if (/* @__PURE__ */ isReactive(s)) {
        return reactiveGetter(s);
      } else if (isFunction$1(s)) {
        return call ? call(s, 2) : s();
      } else ;
    });
  } else if (isFunction$1(source)) {
    if (cb) {
      getter = call ? () => call(source, 2) : source;
    } else {
      getter = () => {
        if (cleanup) {
          pauseTracking();
          try {
            cleanup();
          } finally {
            resetTracking();
          }
        }
        const currentEffect = activeWatcher;
        activeWatcher = effect2;
        try {
          return call ? call(source, 3, [boundCleanup]) : source(boundCleanup);
        } finally {
          activeWatcher = currentEffect;
        }
      };
    }
  } else {
    getter = NOOP;
  }
  if (cb && deep) {
    const baseGetter = getter;
    const depth = deep === true ? Infinity : deep;
    getter = () => traverse(baseGetter(), isMultiSource ? depth + 1 : depth);
  }
  const scope = getCurrentScope();
  const watchHandle = () => {
    effect2.stop();
    if (scope && scope.active) {
      remove(scope.effects, effect2);
    }
  };
  let onceCallbackInvoked = false;
  if (once && cb) {
    const _cb = cb;
    cb = (...args) => {
      onceCallbackInvoked = true;
      try {
        return _cb(...args);
      } finally {
        watchHandle();
      }
    };
  }
  let oldValue = isMultiSource ? new Array(source.length).fill(INITIAL_WATCHER_VALUE) : INITIAL_WATCHER_VALUE;
  const job = (immediateFirstRun) => {
    if (onceCallbackInvoked || !(effect2.flags & 1) || !effect2.dirty && !immediateFirstRun) {
      return;
    }
    if (cb) {
      const newValue = effect2.run();
      if (immediateFirstRun || deep || forceTrigger || (isMultiSource ? newValue.some((v, i) => hasChanged(v, oldValue[i])) : hasChanged(newValue, oldValue))) {
        const currentWatcher = activeWatcher;
        pauseTracking();
        try {
          if (cleanup) {
            cleanup();
          }
          activeWatcher = effect2;
          const args = [
            newValue,
            // pass undefined as the old value when it's changed for the first time
            oldValue === INITIAL_WATCHER_VALUE ? void 0 : isMultiSource && oldValue[0] === INITIAL_WATCHER_VALUE ? [] : oldValue,
            boundCleanup
          ];
          oldValue = newValue;
          call ? call(cb, 3, args) : (
            // @ts-expect-error
            cb(...args)
          );
        } finally {
          activeWatcher = currentWatcher;
          resetTracking();
        }
      }
    } else {
      effect2.run();
    }
  };
  if (augmentJob) {
    augmentJob(job);
  }
  effect2 = new ReactiveEffect(getter);
  effect2.scheduler = scheduler ? () => scheduler(job, false) : job;
  boundCleanup = (fn2) => onWatcherCleanup(fn2, false, effect2);
  cleanup = effect2.onStop = () => {
    const cleanups = cleanupMap.get(effect2);
    if (cleanups) {
      if (call) {
        call(cleanups, 4);
      } else {
        for (const cleanup2 of cleanups) cleanup2();
      }
      cleanupMap.delete(effect2);
    }
  };
  if (onStop) {
    effect2.onStop = () => {
      cleanup();
      onStop();
    };
  }
  if (cb) {
    if (immediate) {
      job(true);
    } else {
      oldValue = effect2.run();
    }
  } else if (scheduler) {
    scheduler(job.bind(null, true), true);
  } else {
    effect2.run();
  }
  watchHandle.pause = effect2.pause.bind(effect2);
  watchHandle.resume = effect2.resume.bind(effect2);
  watchHandle.stop = watchHandle;
  return watchHandle;
}
function traverse(value, depth = Infinity, seen2) {
  if (depth <= 0 || !isObject$1(value) || value["__v_skip"]) {
    return value;
  }
  seen2 = seen2 || /* @__PURE__ */ new Map();
  if ((seen2.get(value) || 0) >= depth) {
    return value;
  }
  seen2.set(value, depth);
  depth--;
  if (/* @__PURE__ */ isRef(value)) {
    traverse(value.value, depth, seen2);
  } else if (isArray$1(value)) {
    if (/* @__PURE__ */ isReactive(value) && !/* @__PURE__ */ isReadonly(value) && !/* @__PURE__ */ isShallow(value)) {
      const raw = /* @__PURE__ */ toRaw(value);
      track(raw, "iterate", ARRAY_ITERATE_KEY);
      for (let i = 0; i < raw.length; i++) {
        const item = raw[i];
        traverse(/* @__PURE__ */ isRef(item) ? item : toReactive(item), depth, seen2);
      }
    } else {
      for (let i = 0; i < value.length; i++) {
        traverse(value[i], depth, seen2);
      }
    }
  } else if (isSet(value) || isMap(value)) {
    value.forEach((v) => {
      traverse(v, depth, seen2);
    });
  } else if (isPlainObject(value)) {
    for (const key in value) {
      traverse(value[key], depth, seen2);
    }
    const raw = /* @__PURE__ */ toRaw(value);
    for (const key of Object.getOwnPropertySymbols(raw)) {
      if (Object.prototype.propertyIsEnumerable.call(raw, key)) {
        traverse(value[key], depth, seen2);
      }
    }
  }
  return value;
}
const stack = [];
let isWarning = false;
function warn$1(msg, ...args) {
  if (isWarning) return;
  isWarning = true;
  pauseTracking();
  const instance = stack.length ? stack[stack.length - 1].component : null;
  const appWarnHandler = instance && instance.appContext.config.warnHandler;
  const trace = getComponentTrace();
  if (appWarnHandler) {
    callWithErrorHandling(
      appWarnHandler,
      instance,
      11,
      [
        // eslint-disable-next-line no-restricted-syntax
        msg + args.map((a) => {
          var _a2, _b;
          return (_b = (_a2 = a.toString) == null ? void 0 : _a2.call(a)) != null ? _b : JSON.stringify(a);
        }).join(""),
        instance && instance.proxy,
        trace.map(
          ({ vnode }) => `at <${formatComponentName(instance, vnode.type)}>`
        ).join("\n"),
        trace
      ]
    );
  } else {
    const warnArgs = [`[Vue warn]: ${msg}`, ...args];
    if (trace.length && // avoid spamming console during tests
    true) {
      warnArgs.push(`
`, ...formatTrace(trace));
    }
    console.warn(...warnArgs);
  }
  resetTracking();
  isWarning = false;
}
function getComponentTrace() {
  let currentVNode = stack[stack.length - 1];
  if (!currentVNode) {
    return [];
  }
  const normalizedStack = [];
  while (currentVNode) {
    const last = normalizedStack[0];
    if (last && last.vnode === currentVNode) {
      last.recurseCount++;
    } else {
      normalizedStack.push({
        vnode: currentVNode,
        recurseCount: 0
      });
    }
    const parentInstance = currentVNode.component && currentVNode.component.parent;
    currentVNode = parentInstance && parentInstance.vnode;
  }
  return normalizedStack;
}
function formatTrace(trace) {
  const logs = [];
  trace.forEach((entry, i) => {
    logs.push(...i === 0 ? [] : [`
`], ...formatTraceEntry(entry));
  });
  return logs;
}
function formatTraceEntry({ vnode, recurseCount }) {
  const postfix = recurseCount > 0 ? `... (${recurseCount} recursive calls)` : ``;
  const isRoot = vnode.component ? vnode.component.parent == null : false;
  const open = ` at <${formatComponentName(
    vnode.component,
    vnode.type,
    isRoot
  )}`;
  const close = `>` + postfix;
  return vnode.props ? [open, ...formatProps(vnode.props), close] : [open + close];
}
function formatProps(props) {
  const res = [];
  const keys2 = Object.keys(props);
  keys2.slice(0, 3).forEach((key) => {
    res.push(...formatProp(key, props[key]));
  });
  if (keys2.length > 3) {
    res.push(` ...`);
  }
  return res;
}
function formatProp(key, value, raw) {
  if (isString$1(value)) {
    value = JSON.stringify(value);
    return raw ? value : [`${key}=${value}`];
  } else if (typeof value === "number" || typeof value === "boolean" || value == null) {
    return raw ? value : [`${key}=${value}`];
  } else if (/* @__PURE__ */ isRef(value)) {
    value = formatProp(key, /* @__PURE__ */ toRaw(value.value), true);
    return raw ? value : [`${key}=Ref<`, value, `>`];
  } else if (isFunction$1(value)) {
    return [`${key}=fn${value.name ? `<${value.name}>` : ``}`];
  } else {
    value = /* @__PURE__ */ toRaw(value);
    return raw ? value : [`${key}=`, value];
  }
}
function callWithErrorHandling(fn2, instance, type, args) {
  try {
    return args ? fn2(...args) : fn2();
  } catch (err) {
    handleError(err, instance, type);
  }
}
function callWithAsyncErrorHandling(fn2, instance, type, args) {
  if (isFunction$1(fn2)) {
    const res = callWithErrorHandling(fn2, instance, type, args);
    if (res && isPromise(res)) {
      res.catch((err) => {
        handleError(err, instance, type, void 0, true);
      });
    }
    return res;
  }
  if (isArray$1(fn2)) {
    const values = [];
    for (let i = 0; i < fn2.length; i++) {
      values.push(callWithAsyncErrorHandling(fn2[i], instance, type, args));
    }
    return values;
  }
}
function handleError(err, instance, type, throwInDev = true, isAsyncError = false) {
  const contextVNode = instance ? instance.vnode : null;
  const { errorHandler, throwUnhandledErrorInProduction } = instance && instance.appContext.config || EMPTY_OBJ;
  if (instance) {
    let cur = instance.parent;
    const exposedInstance = instance.proxy;
    const errorInfo = `https://vuejs.org/error-reference/#runtime-${type}`;
    while (cur) {
      const errorCapturedHooks = cur.ec;
      if (errorCapturedHooks && !cur.isUnmounted && // Async failures may outlive stopped scopes whose unmount effects
      // are deferred or discarded by Suspense.
      (!isAsyncError || cur.scope.active)) {
        for (let i = 0; i < errorCapturedHooks.length; i++) {
          if (errorCapturedHooks[i](err, exposedInstance, errorInfo) === false) {
            return;
          }
        }
      }
      cur = cur.parent;
    }
    if (errorHandler) {
      pauseTracking();
      callWithErrorHandling(errorHandler, null, 10, [
        err,
        exposedInstance,
        errorInfo
      ]);
      resetTracking();
      return;
    }
  }
  logError(err, type, contextVNode, throwInDev, throwUnhandledErrorInProduction);
}
function logError(err, type, contextVNode, throwInDev = true, throwInProd = false) {
  if (throwInProd) {
    throw err;
  } else {
    console.error(err);
  }
}
const queue = [];
let flushIndex = -1;
const pendingPostFlushCbs = [];
let activePostFlushCbs = null;
let postFlushIndex = 0;
const resolvedPromise = /* @__PURE__ */ Promise.resolve();
let currentFlushPromise = null;
function nextTick(fn2) {
  const p2 = currentFlushPromise || resolvedPromise;
  return fn2 ? p2.then(this ? fn2.bind(this) : fn2) : p2;
}
function findInsertionIndex(id) {
  let start = flushIndex + 1;
  let end = queue.length;
  while (start < end) {
    const middle = start + end >>> 1;
    const middleJob = queue[middle];
    const middleJobId = getId(middleJob);
    if (middleJobId < id || middleJobId === id && middleJob.flags & 2) {
      start = middle + 1;
    } else {
      end = middle;
    }
  }
  return start;
}
function queueJob(job) {
  if (!(job.flags & 1)) {
    const jobId = getId(job);
    const lastJob = queue[queue.length - 1];
    if (!lastJob || // fast path when the job id is larger than the tail
    !(job.flags & 2) && jobId >= getId(lastJob)) {
      queue.push(job);
    } else {
      queue.splice(findInsertionIndex(jobId), 0, job);
    }
    job.flags |= 1;
    queueFlush();
  }
}
function queueFlush() {
  if (!currentFlushPromise) {
    currentFlushPromise = resolvedPromise.then(flushJobs);
  }
}
function queuePostFlushCb(cb) {
  if (!isArray$1(cb)) {
    if (activePostFlushCbs && cb.id === -1) {
      activePostFlushCbs.splice(postFlushIndex + 1, 0, cb);
    } else if (!(cb.flags & 1)) {
      pendingPostFlushCbs.push(cb);
      cb.flags |= 1;
    }
  } else {
    for (let i = 0; i < cb.length; i++) {
      pendingPostFlushCbs.push(cb[i]);
    }
  }
  queueFlush();
}
function flushPreFlushCbs(instance, minUid, seen2, i = flushIndex + 1) {
  for (; i < queue.length; i++) {
    const cb = queue[i];
    if (cb && cb.flags & 2) {
      if (instance && cb.id !== instance.uid || minUid !== void 0 && !(cb.id >= minUid)) {
        continue;
      }
      queue.splice(i, 1);
      i = instance ? i - 1 : flushIndex;
      if (cb.flags & 4) {
        cb.flags &= -2;
      }
      cb();
      if (!(cb.flags & 4)) {
        cb.flags &= -2;
      }
    }
  }
}
function flushPostFlushCbs(seen2, skip, minUid = 0) {
  if (pendingPostFlushCbs.length) {
    let cbs = pendingPostFlushCbs;
    let kept = 0;
    if (skip) {
      cbs = [];
      for (let i = 0; i < pendingPostFlushCbs.length; i++) {
        const cb = pendingPostFlushCbs[i];
        if (cb.i !== void 0 ? !cb.i || cb.i.uid < minUid : skip.has(cb)) {
          pendingPostFlushCbs[kept++] = cb;
        } else {
          cbs.push(cb);
        }
      }
    }
    const deduped = [...new Set(cbs)].sort((a, b) => getId(a) - getId(b));
    pendingPostFlushCbs.length = kept;
    if (activePostFlushCbs) {
      for (let i = 0; i < deduped.length; i++) {
        activePostFlushCbs.push(deduped[i]);
      }
      return;
    }
    activePostFlushCbs = deduped;
    for (postFlushIndex = 0; postFlushIndex < activePostFlushCbs.length; postFlushIndex++) {
      const cb = activePostFlushCbs[postFlushIndex];
      if (cb.flags & 4) {
        cb.flags &= -2;
      }
      if (!(cb.flags & 8)) cb();
      cb.flags &= -2;
    }
    activePostFlushCbs = null;
    postFlushIndex = 0;
  }
}
let isFlushing = false;
function flushOnAppMount(fn2, minUid) {
  if (isFlushing) {
    fn2();
    return;
  }
  const queued = minUid === void 0 ? void 0 : new Set(pendingPostFlushCbs);
  fn2();
  isFlushing = true;
  try {
    flushPreFlushCbs(void 0, minUid);
    flushPostFlushCbs(void 0, queued, minUid);
  } finally {
    isFlushing = false;
  }
}
const getId = (job) => job.id == null ? job.flags & 2 ? -1 : Infinity : job.id;
function flushJobs(seen2) {
  try {
    for (flushIndex = 0; flushIndex < queue.length; flushIndex++) {
      const job = queue[flushIndex];
      if (job && !(job.flags & 8)) {
        if (false) ;
        if (job.flags & 4) {
          job.flags &= ~1;
        }
        callWithErrorHandling(
          job,
          job.i,
          job.i ? 15 : 14
        );
        if (!(job.flags & 4)) {
          job.flags &= ~1;
        }
      }
    }
  } finally {
    for (; flushIndex < queue.length; flushIndex++) {
      const job = queue[flushIndex];
      if (job) {
        job.flags &= -2;
      }
    }
    flushIndex = -1;
    queue.length = 0;
    flushPostFlushCbs();
    currentFlushPromise = null;
    if (queue.length || pendingPostFlushCbs.length) {
      flushJobs();
    }
  }
}
let currentRenderingInstance = null;
let currentScopeId = null;
function setCurrentRenderingInstance(instance) {
  const prev = currentRenderingInstance;
  currentRenderingInstance = instance;
  currentScopeId = instance && instance.type.__scopeId || null;
  return prev;
}
function withCtx(fn2, ctx = currentRenderingInstance, isNonScopedSlot) {
  if (!ctx) return fn2;
  if (fn2._n) {
    return fn2;
  }
  const renderFnWithContext = (...args) => {
    if (renderFnWithContext._d) {
      setBlockTracking(-1);
    }
    const prevInstance = setCurrentRenderingInstance(ctx);
    const prevStackSize = blockStack.length;
    let res;
    try {
      res = fn2(...args);
    } finally {
      for (let i = blockStack.length; i > prevStackSize; i--) closeBlock();
      setCurrentRenderingInstance(prevInstance);
      if (renderFnWithContext._d) {
        setBlockTracking(1);
      }
    }
    return res;
  };
  renderFnWithContext._n = true;
  renderFnWithContext._c = true;
  renderFnWithContext._d = true;
  return renderFnWithContext;
}
function withDirectives(vnode, directives) {
  if (currentRenderingInstance === null) {
    return vnode;
  }
  const instance = getComponentPublicInstance(currentRenderingInstance);
  const bindings = vnode.dirs || (vnode.dirs = []);
  for (let i = 0; i < directives.length; i++) {
    let [dir, value, arg, modifiers = EMPTY_OBJ] = directives[i];
    if (dir) {
      if (isFunction$1(dir)) {
        dir = {
          mounted: dir,
          updated: dir
        };
      }
      if (dir.deep) {
        traverse(value);
      }
      bindings.push({
        dir,
        instance,
        value,
        oldValue: void 0,
        arg,
        modifiers
      });
    }
  }
  return vnode;
}
function invokeDirectiveHook(vnode, prevVNode, instance, name) {
  let hookVNode = vnode;
  if (name === "beforeMount") {
    vnode._mount = vnode;
  } else if (name === "beforeUpdate") {
    const mount = prevVNode && prevVNode._mount;
    if (mount) {
      mount._latest = vnode;
      vnode._mount = mount;
    }
  } else if (name === "mounted") {
    const latest = vnode._latest;
    vnode._mount = vnode._latest = void 0;
    if (latest) {
      hookVNode = latest;
      latest._mount = void 0;
    }
  }
  const bindings = hookVNode.dirs;
  const oldBindings = prevVNode && prevVNode.dirs;
  for (let i = 0; i < bindings.length; i++) {
    let binding = bindings[i];
    if (oldBindings) {
      binding.oldValue = oldBindings[i].value;
    } else if (name === "mounted" && binding.oldValue !== void 0) {
      binding = extend({}, binding, { oldValue: void 0 });
    }
    let hook = binding.dir[name];
    if (hook) {
      pauseTracking();
      callWithAsyncErrorHandling(hook, instance, 8, [
        vnode.el,
        binding,
        hookVNode,
        prevVNode
      ]);
      resetTracking();
    }
  }
}
function provide(key, value) {
  if (currentInstance) {
    let provides = currentInstance.provides;
    const parentProvides = currentInstance.parent && currentInstance.parent.provides;
    if (parentProvides === provides) {
      provides = currentInstance.provides = Object.create(parentProvides);
    }
    provides[key] = value;
  }
}
function inject(key, defaultValue, treatDefaultAsFactory = false) {
  const instance = getCurrentInstance();
  if (instance || currentApp) {
    let provides = currentApp ? currentApp._context.provides : instance ? instance.parent == null || instance.ce ? instance.vnode.appContext && instance.vnode.appContext.provides : instance.parent.provides : void 0;
    if (provides && key in provides) {
      return provides[key];
    } else if (arguments.length > 1) {
      return treatDefaultAsFactory && isFunction$1(defaultValue) ? defaultValue.call(instance && instance.proxy) : defaultValue;
    } else ;
  }
}
const ssrContextKey = /* @__PURE__ */ Symbol.for("v-scx");
const useSSRContext = () => {
  {
    const ctx = inject(ssrContextKey);
    return ctx;
  }
};
function watchEffect(effect2, options) {
  return doWatch(effect2, null, options);
}
function watch(source, cb, options) {
  return doWatch(source, cb, options);
}
function doWatch(source, cb, options = EMPTY_OBJ) {
  const { immediate, deep, flush, once } = options;
  const baseWatchOptions = extend({}, options);
  const runsImmediately = cb && immediate || !cb && flush !== "post";
  let ssrCleanup;
  if (isInSSRComponentSetup) {
    if (flush === "sync") {
      const ctx = useSSRContext();
      ssrCleanup = ctx.__watcherHandles || (ctx.__watcherHandles = []);
    } else if (!runsImmediately) {
      const watchStopHandle = () => {
      };
      watchStopHandle.stop = NOOP;
      watchStopHandle.resume = NOOP;
      watchStopHandle.pause = NOOP;
      return watchStopHandle;
    }
  }
  let instance = currentInstance;
  let watcherJob;
  if (instance && getCurrentScope() !== instance.scope) {
    if (instance.scope.active) {
      const ownerScope = instance.scope.run(() => new EffectScope());
      ownerScope.run(
        () => onScopeDispose(
          () => (
            // deferred: the watchers this unmount stops still report to the owner
            Promise.resolve().then(() => {
              instance = null;
              if (watcherJob) watcherJob.i = null;
            })
          )
        )
      );
      baseWatchOptions.onStop = () => ownerScope.stop();
    } else {
      instance = null;
    }
  }
  baseWatchOptions.call = (fn2, type, args) => callWithAsyncErrorHandling(fn2, instance, type, args);
  let isPre = false;
  if (flush === "post") {
    baseWatchOptions.scheduler = (job) => {
      job.i = instance;
      queuePostRenderEffect(job, instance && instance.suspense);
    };
  } else if (flush !== "sync") {
    isPre = true;
    baseWatchOptions.scheduler = (job, isFirstRun) => {
      if (isFirstRun) {
        job();
      } else {
        queueJob(job);
      }
    };
  }
  baseWatchOptions.augmentJob = (job) => {
    watcherJob = job;
    if (cb) {
      job.flags |= 4;
    }
    if (isPre) {
      job.flags |= 2;
      if (instance) {
        job.id = instance.uid;
        job.i = instance;
      }
    }
  };
  const watchHandle = watch$1(source, cb, baseWatchOptions);
  if (isInSSRComponentSetup) {
    if (ssrCleanup) {
      ssrCleanup.push(watchHandle);
    } else if (runsImmediately) {
      watchHandle();
    }
  }
  return watchHandle;
}
function instanceWatch(source, value, options) {
  const publicThis = this.proxy;
  const getter = isString$1(source) ? source.includes(".") ? createPathGetter(publicThis, source) : () => publicThis[source] : source.bind(publicThis, publicThis);
  let cb;
  if (isFunction$1(value)) {
    cb = value;
  } else {
    cb = value.handler;
    options = value;
  }
  const reset = setCurrentInstance(this);
  const res = doWatch(getter, cb.bind(publicThis), options);
  reset();
  return res;
}
function createPathGetter(ctx, path) {
  const segments = path.split(".");
  return () => {
    let cur = ctx;
    for (let i = 0; i < segments.length && cur; i++) {
      cur = cur[segments[i]];
    }
    return cur;
  };
}
const pendingMounts = /* @__PURE__ */ new WeakMap();
const TeleportEndKey = /* @__PURE__ */ Symbol("_vte");
const isTeleport = (type) => type.__isTeleport;
const isTeleportDisabled = (props) => props && (props.disabled || props.disabled === "");
const isTeleportDeferred = (props) => props && (props.defer || props.defer === "");
const isTargetSVG = (target) => typeof SVGElement !== "undefined" && target instanceof SVGElement;
const isTargetMathML = (target) => typeof MathMLElement === "function" && target instanceof MathMLElement;
const resolveTarget = (props, select) => {
  const targetSelector = props && props.to;
  if (isString$1(targetSelector)) {
    if (!select) {
      return null;
    } else {
      const target = select(targetSelector);
      return target;
    }
  } else {
    return targetSelector;
  }
};
const TeleportImpl = {
  name: "Teleport",
  __isTeleport: true,
  process(n1, n2, container, anchor, parentComponent, parentSuspense, namespace, slotScopeIds, optimized, internals) {
    const {
      mc: mountChildren,
      pc: patchChildren,
      pbc: patchBlockChildren,
      o: { insert, querySelector, createText, createComment, parentNode }
    } = internals;
    const disabled = isTeleportDisabled(n2.props);
    let { dynamicChildren } = n2;
    const mount = (vnode, container2, anchor2) => {
      if (vnode.shapeFlag & 16) {
        mountChildren(
          vnode.children,
          container2,
          anchor2,
          parentComponent,
          parentSuspense,
          namespace,
          slotScopeIds,
          optimized
        );
      }
    };
    const mountToTarget = (vnode = n2) => {
      const disabled2 = isTeleportDisabled(vnode.props);
      const target = vnode.target = resolveTarget(vnode.props, querySelector);
      const targetAnchor = prepareAnchor(target, vnode, createText, insert);
      if (target) {
        if (namespace !== "svg" && isTargetSVG(target)) {
          namespace = "svg";
        } else if (namespace !== "mathml" && isTargetMathML(target)) {
          namespace = "mathml";
        }
        if (parentComponent && parentComponent.isCE) {
          (parentComponent.ce._teleportTargets || (parentComponent.ce._teleportTargets = /* @__PURE__ */ new Set())).add(target);
        }
        if (!disabled2) {
          mount(vnode, target, targetAnchor);
          updateCssVars(vnode, false);
        }
      }
    };
    const queuePendingMount = (vnode) => {
      const mountJob = () => {
        if (pendingMounts.get(vnode) !== mountJob) return;
        pendingMounts.delete(vnode);
        if (isTeleportDisabled(vnode.props)) {
          const mountContainer = parentNode(vnode.el) || container;
          mount(vnode, mountContainer, vnode.anchor);
          updateCssVars(vnode, true);
        }
        mountToTarget(vnode);
      };
      pendingMounts.set(vnode, mountJob);
      queuePostRenderEffect(mountJob, parentSuspense);
    };
    if (n1 == null) {
      const placeholder = n2.el = createText("");
      const mainAnchor = n2.anchor = createText("");
      insert(placeholder, container, anchor);
      insert(mainAnchor, container, anchor);
      if (isTeleportDeferred(n2.props) || parentSuspense && parentSuspense.pendingBranch) {
        queuePendingMount(n2);
        return;
      }
      if (disabled) {
        mount(n2, container, mainAnchor);
        updateCssVars(n2, true);
      }
      mountToTarget();
    } else {
      n2.el = n1.el;
      const mainAnchor = n2.anchor = n1.anchor;
      const pendingMount = pendingMounts.get(n1);
      if (pendingMount) {
        pendingMount.flags |= 8;
        pendingMounts.delete(n1);
        queuePendingMount(n2);
        return;
      }
      n2.targetStart = n1.targetStart;
      const target = n2.target = n1.target;
      const targetAnchor = n2.targetAnchor = n1.targetAnchor;
      const wasDisabled = isTeleportDisabled(n1.props);
      const currentContainer = wasDisabled ? container : target;
      const currentAnchor = wasDisabled ? mainAnchor : targetAnchor;
      if (namespace === "svg" || isTargetSVG(target)) {
        namespace = "svg";
      } else if (namespace === "mathml" || isTargetMathML(target)) {
        namespace = "mathml";
      }
      if (dynamicChildren) {
        patchBlockChildren(
          n1.dynamicChildren,
          dynamicChildren,
          currentContainer,
          parentComponent,
          parentSuspense,
          namespace,
          slotScopeIds
        );
        traverseStaticChildren(n1, n2, true);
      } else if (!optimized) {
        patchChildren(
          n1,
          n2,
          currentContainer,
          currentAnchor,
          parentComponent,
          parentSuspense,
          namespace,
          slotScopeIds,
          false
        );
      }
      if (disabled) {
        if (!wasDisabled) {
          moveTeleport(
            n2,
            container,
            mainAnchor,
            internals,
            1
          );
        } else {
          if (n2.props && n1.props && n2.props.to !== n1.props.to) {
            n2.props.to = n1.props.to;
          }
        }
      } else {
        if ((n2.props && n2.props.to) !== (n1.props && n1.props.to)) {
          const nextTarget = resolveTarget(n2.props, querySelector);
          if (nextTarget) {
            n2.target = nextTarget;
            moveTeleport(
              n2,
              nextTarget,
              null,
              internals,
              0
            );
          }
        } else if (wasDisabled) {
          moveTeleport(
            n2,
            target,
            targetAnchor,
            internals,
            1
          );
        }
      }
      updateCssVars(n2, disabled);
    }
  },
  remove(vnode, parentComponent, parentSuspense, { um: unmount, o: { remove: hostRemove } }, doRemove) {
    const {
      shapeFlag,
      children,
      anchor,
      targetStart,
      targetAnchor,
      target,
      props
    } = vnode;
    const disabled = isTeleportDisabled(props);
    const shouldRemove = doRemove || !disabled;
    const pendingMount = pendingMounts.get(vnode);
    if (pendingMount) {
      pendingMount.flags |= 8;
      pendingMounts.delete(vnode);
    }
    if (target) {
      hostRemove(targetStart);
      hostRemove(targetAnchor);
    }
    doRemove && hostRemove(anchor);
    if (!pendingMount && (disabled || target) && shapeFlag & 16) {
      for (let i = 0; i < children.length; i++) {
        const child = children[i];
        unmount(
          child,
          parentComponent,
          parentSuspense,
          shouldRemove,
          !!child.dynamicChildren
        );
      }
    }
  },
  move: moveTeleport,
  hydrate: hydrateTeleport
};
function moveTeleport(vnode, container, parentAnchor, { o: { insert }, m: move }, moveType = 2) {
  if (moveType === 0) {
    if (vnode.targetStart) {
      insert(vnode.targetStart, container, parentAnchor);
    }
    insert(vnode.targetAnchor, container, parentAnchor);
    parentAnchor = vnode.targetAnchor;
  }
  const { el, anchor, shapeFlag, children, props } = vnode;
  const isReorder = moveType === 2;
  if (isReorder) {
    insert(el, container, parentAnchor);
  }
  if (!pendingMounts.has(vnode) && (!isReorder || isTeleportDisabled(props))) {
    if (shapeFlag & 16) {
      for (let i = 0; i < children.length; i++) {
        move(
          children[i],
          container,
          parentAnchor,
          2
        );
      }
    }
  }
  if (isReorder) {
    insert(anchor, container, parentAnchor);
  }
}
function hydrateTeleport(node, vnode, parentComponent, parentSuspense, slotScopeIds, optimized, {
  o: { nextSibling, parentNode, querySelector, insert, createText }
}, hydrateChildren) {
  function hydrateAnchor(target2, targetNode) {
    let targetAnchor = targetNode;
    while (targetAnchor) {
      if (targetAnchor && targetAnchor.nodeType === 8) {
        if (targetAnchor.data === "teleport start anchor") {
          vnode.targetStart = targetAnchor;
        } else if (targetAnchor.data === "teleport anchor") {
          vnode.targetAnchor = targetAnchor;
          target2._lpa = vnode.targetAnchor && nextSibling(vnode.targetAnchor);
          break;
        }
      }
      targetAnchor = nextSibling(targetAnchor);
    }
  }
  function hydrateDisabledTeleport(node2, vnode2) {
    vnode2.anchor = hydrateChildren(
      nextSibling(node2),
      vnode2,
      parentNode(node2),
      parentComponent,
      parentSuspense,
      slotScopeIds,
      optimized
    );
  }
  const target = vnode.target = resolveTarget(
    vnode.props,
    querySelector
  );
  const disabled = isTeleportDisabled(vnode.props);
  if (target) {
    const targetNode = target._lpa || target.firstChild;
    if (vnode.shapeFlag & 16) {
      if (disabled) {
        hydrateAnchor(target, targetNode);
        hydrateDisabledTeleport(node, vnode);
        if (!vnode.targetAnchor) {
          prepareAnchor(
            target,
            vnode,
            createText,
            insert,
            // if target is the same as the main view, insert anchors before current node
            // to avoid hydrating mismatch
            parentNode(node) === target ? node : null
          );
        }
      } else {
        vnode.anchor = nextSibling(node);
        hydrateAnchor(target, targetNode);
        const hasSSRAnchor = !!vnode.targetAnchor;
        if (!hasSSRAnchor) {
          prepareAnchor(target, vnode, createText, insert);
        }
        hydrateChildren(
          // #15937 without SSR anchors, mount instead of hydrating unrelated nodes.
          hasSSRAnchor ? targetNode && nextSibling(targetNode) : null,
          vnode,
          target,
          parentComponent,
          parentSuspense,
          slotScopeIds,
          optimized,
          vnode.targetAnchor
        );
      }
    }
    updateCssVars(vnode, disabled);
  } else if (disabled) {
    if (vnode.shapeFlag & 16) {
      hydrateDisabledTeleport(node, vnode);
      vnode.targetStart = node;
      vnode.targetAnchor = nextSibling(node);
    }
  }
  return vnode.anchor && nextSibling(vnode.anchor);
}
const Teleport$1 = TeleportImpl;
function updateCssVars(vnode, isDisabled) {
  const ctx = vnode.ctx;
  if (ctx && ctx.ut) {
    if (isDisabled) {
      ctx.ut(vnode.el, vnode.anchor);
    } else {
      ctx.ut(vnode.targetStart, vnode.targetAnchor);
    }
  }
}
function prepareAnchor(target, vnode, createText, insert, anchor = null) {
  const targetStart = vnode.targetStart = createText("");
  const targetAnchor = vnode.targetAnchor = createText("");
  targetStart[TeleportEndKey] = targetAnchor;
  if (target) {
    insert(targetStart, target, anchor);
    insert(targetAnchor, target, anchor);
  }
  return targetAnchor;
}
const leaveCbKey = /* @__PURE__ */ Symbol("_leaveCb");
const enterCbKey = /* @__PURE__ */ Symbol("_enterCb");
function useTransitionState() {
  const state = {
    isMounted: false,
    isLeaving: false,
    isUnmounting: false,
    leavingVNodes: /* @__PURE__ */ new Map()
  };
  onMounted(() => {
    state.isMounted = true;
  });
  onBeforeUnmount(() => {
    state.isUnmounting = true;
  });
  return state;
}
const TransitionHookValidator = [Function, Array];
const BaseTransitionPropsValidators = {
  mode: String,
  appear: Boolean,
  persisted: Boolean,
  // enter
  onBeforeEnter: TransitionHookValidator,
  onEnter: TransitionHookValidator,
  onAfterEnter: TransitionHookValidator,
  onEnterCancelled: TransitionHookValidator,
  // leave
  onBeforeLeave: TransitionHookValidator,
  onLeave: TransitionHookValidator,
  onAfterLeave: TransitionHookValidator,
  onLeaveCancelled: TransitionHookValidator,
  // appear
  onBeforeAppear: TransitionHookValidator,
  onAppear: TransitionHookValidator,
  onAfterAppear: TransitionHookValidator,
  onAppearCancelled: TransitionHookValidator
};
const BaseTransitionImpl = {
  name: `BaseTransition`,
  props: BaseTransitionPropsValidators,
  setup(props, { slots }) {
    const instance = getCurrentInstance();
    const state = useTransitionState();
    return () => {
      const children = slots.default && getTransitionRawChildren(slots.default(), true);
      const child = children && children.length ? findNonCommentChild(children) : (
        // Keep explicit default-slot conditionals on the same transition path
        // as regular v-if branches, which render a comment placeholder.
        instance.subTree ? createCommentVNode() : void 0
      );
      if (!child) {
        return;
      }
      const rawProps = /* @__PURE__ */ toRaw(props);
      const { mode } = rawProps;
      if (state.isLeaving) {
        return emptyPlaceholder(child);
      }
      const innerChild = getInnerChild$1(child);
      if (!innerChild) {
        return emptyPlaceholder(child);
      }
      const enterHooks = resolveTransitionHooks(
        innerChild,
        rawProps,
        state,
        instance
      );
      if (innerChild.type !== Comment) {
        setTransitionHooks(innerChild, enterHooks);
      }
      let oldInnerChild = instance.subTree && getInnerChild$1(instance.subTree);
      if (oldInnerChild && oldInnerChild.type !== Comment && !isSameVNodeType(oldInnerChild, innerChild) && getTransitionRoot(instance.subTree)) {
        let leavingHooks = resolveTransitionHooks(
          oldInnerChild,
          rawProps,
          state,
          instance
        );
        setTransitionHooks(oldInnerChild, leavingHooks);
        if (mode === "out-in" && innerChild.type !== Comment) {
          state.isLeaving = true;
          leavingHooks.afterLeave = () => {
            state.isLeaving = false;
            if (!(instance.job.flags & 8)) {
              if (instance.effect.flags & 2) {
                const job = () => {
                  if (!(instance.job.flags & 8)) {
                    instance.update();
                  }
                };
                job.i = instance;
                queueJob(job);
              } else {
                instance.update();
              }
            }
            delete leavingHooks.afterLeave;
            oldInnerChild = void 0;
          };
          return emptyPlaceholder(child);
        } else if (mode === "in-out" && innerChild.type !== Comment) {
          leavingHooks.delayLeave = (el, earlyRemove, delayedLeave) => {
            const leavingVNodesCache = getLeavingNodesForType(
              state,
              oldInnerChild
            );
            leavingVNodesCache[String(oldInnerChild.key)] = oldInnerChild;
            el[leaveCbKey] = () => {
              earlyRemove();
              el[leaveCbKey] = void 0;
              delete enterHooks.delayedLeave;
              delete leavingHooks.delayLeave;
              oldInnerChild = void 0;
            };
            enterHooks.delayedLeave = () => {
              delayedLeave();
              delete enterHooks.delayedLeave;
              delete leavingHooks.delayLeave;
              oldInnerChild = void 0;
            };
          };
        } else {
          oldInnerChild = void 0;
        }
      } else if (oldInnerChild) {
        oldInnerChild = void 0;
      }
      return child;
    };
  }
};
function findNonCommentChild(children) {
  let child = children[0];
  if (children.length > 1) {
    for (const c of children) {
      if (c.type !== Comment) {
        child = c;
        break;
      }
    }
  }
  return child;
}
const BaseTransition = BaseTransitionImpl;
function getLeavingNodesForType(state, vnode) {
  const { leavingVNodes } = state;
  let leavingVNodesCache = leavingVNodes.get(vnode.type);
  if (!leavingVNodesCache) {
    leavingVNodesCache = /* @__PURE__ */ Object.create(null);
    leavingVNodes.set(vnode.type, leavingVNodesCache);
  }
  return leavingVNodesCache;
}
function resolveTransitionHooks(vnode, props, state, instance) {
  const {
    appear,
    mode,
    persisted = false,
    onBeforeEnter,
    onEnter,
    onAfterEnter,
    onEnterCancelled,
    onBeforeLeave,
    onLeave,
    onAfterLeave,
    onLeaveCancelled,
    onBeforeAppear,
    onAppear,
    onAfterAppear,
    onAppearCancelled
  } = props;
  const key = String(vnode.key);
  const leavingVNodesCache = getLeavingNodesForType(state, vnode);
  const callHook2 = (hook, args) => {
    hook && callWithAsyncErrorHandling(
      hook,
      instance,
      9,
      args
    );
  };
  const callAsyncHook = (hook, args) => {
    const done = args[1];
    callHook2(hook, args);
    if (isArray$1(hook)) {
      if (hook.every((hook2) => hook2.length <= 1)) done();
    } else if (hook.length <= 1) {
      done();
    }
  };
  const hooks = {
    mode,
    persisted,
    beforeEnter(el) {
      let hook = onBeforeEnter;
      if (!state.isMounted) {
        if (appear) {
          hook = onBeforeAppear || onBeforeEnter;
        } else {
          return;
        }
      }
      if (el[leaveCbKey]) {
        el[leaveCbKey](
          true
          /* cancelled */
        );
      }
      const leavingVNode = leavingVNodesCache[key];
      if (leavingVNode && isSameVNodeType(vnode, leavingVNode)) {
        let leavingCb = leavingVNode.el[leaveCbKey];
        if (!leavingCb) {
          const leavingRoot = getTransitionRoot(leavingVNode);
          leavingCb = leavingRoot && leavingRoot.el[leaveCbKey];
        }
        if (leavingCb) {
          leavingCb();
        }
      }
      callHook2(hook, [el]);
    },
    enter(el) {
      if (el[leaveCbKey]) {
        if (hooks.delayedLeave) hooks.delayedLeave();
        return;
      }
      let hook = onEnter;
      let afterHook = onAfterEnter;
      let cancelHook = onEnterCancelled;
      if (!state.isMounted) {
        if (appear) {
          hook = onAppear || onEnter;
          afterHook = onAfterAppear || onAfterEnter;
          cancelHook = onAppearCancelled || onEnterCancelled;
        } else {
          return;
        }
      }
      let called = false;
      el[enterCbKey] = (cancelled) => {
        if (called) return;
        called = true;
        if (cancelled) {
          callHook2(cancelHook, [el]);
        } else {
          callHook2(afterHook, [el]);
        }
        if (hooks.delayedLeave) {
          hooks.delayedLeave();
        }
        el[enterCbKey] = void 0;
      };
      const done = el[enterCbKey].bind(null, false);
      if (hook) {
        callAsyncHook(hook, [el, done]);
      } else {
        done();
      }
    },
    leave(el, remove2) {
      const key2 = String(vnode.key);
      if (el[enterCbKey]) {
        el[enterCbKey](
          true
          /* cancelled */
        );
      }
      if (state.isUnmounting) {
        return remove2();
      }
      callHook2(onBeforeLeave, [el]);
      let called = false;
      el[leaveCbKey] = (cancelled) => {
        if (called) return;
        called = true;
        remove2();
        if (cancelled) {
          callHook2(onLeaveCancelled, [el]);
        } else {
          callHook2(onAfterLeave, [el]);
        }
        el[leaveCbKey] = void 0;
        if (leavingVNodesCache[key2] === vnode) {
          delete leavingVNodesCache[key2];
        }
      };
      const done = el[leaveCbKey].bind(null, false);
      leavingVNodesCache[key2] = vnode;
      if (onLeave) {
        callAsyncHook(onLeave, [el, done]);
      } else {
        done();
      }
    },
    clone(vnode2) {
      const cloned = resolveTransitionHooks(vnode2, props, state, instance);
      cloned.afterLeave = () => {
        if (hooks.afterLeave) hooks.afterLeave();
      };
      cloned.delayLeave = (el, earlyRemove, delayedLeave) => {
        if (hooks.delayLeave) {
          hooks.delayLeave(el, earlyRemove, delayedLeave);
        } else {
          delayedLeave();
        }
      };
      cloned.delayedLeave = () => {
        if (hooks.delayedLeave) hooks.delayedLeave();
      };
      return cloned;
    }
  };
  return hooks;
}
function emptyPlaceholder(vnode) {
  if (isKeepAlive(vnode)) {
    vnode = cloneVNode(vnode);
    vnode.children = null;
    return vnode;
  }
}
function getInnerChild$1(vnode) {
  if (!isKeepAlive(vnode)) {
    if (isTeleport(vnode.type) && vnode.children) {
      return findNonCommentChild(vnode.children);
    }
    return vnode;
  }
  if (vnode.component) {
    return vnode.component.subTree;
  }
  const { shapeFlag, children } = vnode;
  if (children) {
    if (shapeFlag & 16) {
      return children[0];
    }
    if (shapeFlag & 32 && isFunction$1(children.default)) {
      return children.default();
    }
  }
}
function setTransitionHooks(vnode, hooks) {
  if (vnode.shapeFlag & 6 && vnode.component) {
    vnode.transition = hooks;
    const subTree = vnode.component.subTree;
    setTransitionHooks(
      isTeleport(subTree.type) ? getInnerChild$1(subTree) || subTree : subTree,
      hooks
    );
  } else if (vnode.shapeFlag & 128) {
    const suspense = vnode.suspense;
    if (suspense) {
      const branch = suspense.isHydrating ? suspense.pendingBranch : suspense.activeBranch;
      if (branch) {
        setTransitionHooks(branch, hooks.clone(branch));
      }
    } else {
      vnode.ssContent.transition = hooks.clone(vnode.ssContent);
      vnode.ssFallback.transition = hooks.clone(vnode.ssFallback);
    }
  } else {
    vnode.transition = hooks;
    if (vnode.type === Fragment && isArray$1(vnode.children)) {
      const child = filterSingleRoot(vnode.children, false);
      if (child) {
        setTransitionHooks(child, hooks);
      }
    }
  }
}
function getTransitionRawChildren(children, keepComment = false, parentKey) {
  let ret = [];
  let keyedFragmentCount = 0;
  for (let i = 0; i < children.length; i++) {
    let child = children[i];
    const key = parentKey == null ? child.key : String(parentKey) + String(child.key != null ? child.key : i);
    if (child.type === Fragment) {
      if (child.patchFlag & 128) keyedFragmentCount++;
      ret = ret.concat(
        getTransitionRawChildren(child.children, keepComment, key)
      );
    } else if (keepComment || child.type !== Comment) {
      ret.push(key != null ? cloneVNode(child, { key }) : child);
    }
  }
  if (keyedFragmentCount > 1) {
    for (let i = 0; i < ret.length; i++) {
      ret[i].patchFlag = -2;
    }
  }
  return ret;
}
function getTransitionRoot(vnode) {
  if (vnode.component) {
    return getTransitionRoot(vnode.component.subTree);
  }
  if (vnode.type === Fragment) {
    const child = isArray$1(vnode.children) && filterSingleRoot(vnode.children, false);
    return child ? getTransitionRoot(child) : void 0;
  }
  if (vnode.type !== Comment) {
    return vnode;
  }
}
// @__NO_SIDE_EFFECTS__
function defineComponent(options, extraOptions) {
  return isFunction$1(options) ? (
    // #8236: extend call and options.name access are considered side-effects
    // by Rollup, so we have to wrap it in a pure-annotated IIFE.
    /* @__PURE__ */ (() => extend({ name: options.name }, extraOptions, { setup: options }))()
  ) : options;
}
function markAsyncBoundary(instance) {
  instance.ids = [instance.ids[0] + instance.ids[2]++ + "-", 0, 0];
}
function isTemplateRefKey(refs, key) {
  let desc;
  return !!((desc = Object.getOwnPropertyDescriptor(refs, key)) && !desc.configurable);
}
const pendingSetRefMap = /* @__PURE__ */ new WeakMap();
function setRef(rawRef, oldRawRef, parentSuspense, vnode, isUnmount = false) {
  if (isArray$1(rawRef)) {
    rawRef.forEach(
      (r, i) => setRef(
        r,
        oldRawRef && (isArray$1(oldRawRef) ? oldRawRef[i] : oldRawRef),
        parentSuspense,
        vnode,
        isUnmount
      )
    );
    return;
  }
  if (isAsyncWrapper(vnode) && !isUnmount) {
    if (vnode.shapeFlag & 512 && vnode.type.__asyncResolved && vnode.component.subTree.component) {
      setRef(rawRef, oldRawRef, parentSuspense, vnode.component.subTree);
    }
    return;
  }
  const refValue = vnode.shapeFlag & 4 ? getComponentPublicInstance(vnode.component) : vnode.el;
  const value = isUnmount ? null : refValue;
  const { i: owner, r: ref3 } = rawRef;
  const oldRef = oldRawRef && oldRawRef.r;
  const refs = owner.refs === EMPTY_OBJ ? owner.refs = {} : owner.refs;
  const setupState = owner.setupState;
  const rawSetupState = /* @__PURE__ */ toRaw(setupState);
  const canSetSetupRef = setupState === EMPTY_OBJ ? NO : (key) => {
    if (isTemplateRefKey(refs, key)) {
      return false;
    }
    return hasOwn(rawSetupState, key);
  };
  const canSetRef = (ref22, key) => {
    if (key && isTemplateRefKey(refs, key)) {
      return false;
    }
    return true;
  };
  if (oldRef != null && oldRef !== ref3) {
    invalidatePendingSetRef(oldRawRef);
    if (isString$1(oldRef)) {
      refs[oldRef] = null;
      if (canSetSetupRef(oldRef)) {
        setupState[oldRef] = null;
      }
    } else if (/* @__PURE__ */ isRef(oldRef)) {
      const oldRawRefAtom = oldRawRef;
      if (canSetRef(oldRef, oldRawRefAtom.k)) {
        oldRef.value = null;
      }
      if (oldRawRefAtom.k) refs[oldRawRefAtom.k] = null;
    }
  }
  if (isFunction$1(ref3)) {
    callWithErrorHandling(ref3, owner, 12, [value, refs]);
  } else {
    const _isString = isString$1(ref3);
    const _isRef = /* @__PURE__ */ isRef(ref3);
    if (_isString || _isRef) {
      const doSet = () => {
        if (rawRef.f) {
          const existing = _isString ? canSetSetupRef(ref3) ? setupState[ref3] : refs[ref3] : canSetRef() || !rawRef.k ? ref3.value : refs[rawRef.k];
          if (isUnmount) {
            isArray$1(existing) && remove(existing, refValue);
          } else {
            if (!isArray$1(existing)) {
              if (_isString) {
                refs[ref3] = [refValue];
                if (canSetSetupRef(ref3)) {
                  setupState[ref3] = refs[ref3];
                }
              } else {
                const newVal = [refValue];
                if (canSetRef(ref3, rawRef.k)) {
                  ref3.value = newVal;
                }
                if (rawRef.k) refs[rawRef.k] = newVal;
              }
            } else if (!existing.includes(refValue)) {
              existing.push(refValue);
            }
          }
        } else if (_isString) {
          refs[ref3] = value;
          if (canSetSetupRef(ref3)) {
            setupState[ref3] = value;
          }
        } else if (_isRef) {
          if (canSetRef(ref3, rawRef.k)) {
            ref3.value = value;
          }
          if (rawRef.k) refs[rawRef.k] = value;
        } else ;
      };
      if (value) {
        const job = () => {
          doSet();
          pendingSetRefMap.delete(rawRef);
        };
        job.id = -1;
        pendingSetRefMap.set(rawRef, job);
        queuePostRenderEffect(job, parentSuspense);
      } else {
        invalidatePendingSetRef(rawRef);
        doSet();
      }
    }
  }
}
function invalidatePendingSetRef(rawRef) {
  const pendingSetRef = pendingSetRefMap.get(rawRef);
  if (pendingSetRef) {
    pendingSetRef.flags |= 8;
    pendingSetRefMap.delete(rawRef);
  }
}
const isComment = (node) => node.nodeType === 8;
getGlobalThis().requestIdleCallback || ((cb) => setTimeout(cb, 1));
getGlobalThis().cancelIdleCallback || ((id) => clearTimeout(id));
function forEachElement(node, cb) {
  if (isComment(node) && node.data === "[") {
    let depth = 1;
    let next = node.nextSibling;
    while (next) {
      if (next.nodeType === 1) {
        const result = cb(next);
        if (result === false) {
          break;
        }
      } else if (isComment(next)) {
        if (next.data === "]") {
          if (--depth === 0) break;
        } else if (next.data === "[") {
          depth++;
        }
      }
      next = next.nextSibling;
    }
  } else {
    cb(node);
  }
}
const isAsyncWrapper = (i) => !!i.type.__asyncLoader;
// @__NO_SIDE_EFFECTS__
function defineAsyncComponent(source) {
  if (isFunction$1(source)) {
    source = { loader: source };
  }
  const {
    loader,
    loadingComponent,
    errorComponent,
    delay = 200,
    hydrate: hydrateStrategy,
    timeout,
    // undefined = never times out
    suspensible = true,
    onError: userOnError
  } = source;
  let pendingRequest = null;
  let resolvedComp;
  let retries = 0;
  const retry = () => {
    retries++;
    pendingRequest = null;
    return load();
  };
  const load = () => {
    let thisRequest;
    return pendingRequest || (thisRequest = pendingRequest = loader().catch((err) => {
      err = err instanceof Error ? err : new Error(String(err));
      if (userOnError) {
        return new Promise((resolve2, reject) => {
          const userRetry = () => resolve2(retry());
          const userFail = () => reject(err);
          userOnError(err, userRetry, userFail, retries + 1);
        });
      } else {
        throw err;
      }
    }).then((comp) => {
      if (thisRequest !== pendingRequest && pendingRequest) {
        return pendingRequest;
      }
      if (comp && (comp.__esModule || comp[Symbol.toStringTag] === "Module")) {
        comp = comp.default;
      }
      resolvedComp = comp;
      return comp;
    }));
  };
  return /* @__PURE__ */ defineComponent({
    name: "AsyncComponentWrapper",
    __asyncLoader: load,
    __asyncHydrate(el, instance, hydrate) {
      const wasConnected = el.isConnected;
      let patched = false;
      (instance.bu || (instance.bu = [])).push(() => patched = true);
      const performHydrate = () => {
        if (patched) {
          return;
        }
        if (!el.parentNode || wasConnected && !el.isConnected) return;
        hydrate();
      };
      const doHydrate = hydrateStrategy ? () => {
        const teardown = hydrateStrategy(
          performHydrate,
          (cb) => forEachElement(el, cb)
        );
        if (teardown) {
          (instance.bum || (instance.bum = [])).push(teardown);
        }
      } : performHydrate;
      if (resolvedComp) {
        doHydrate();
      } else {
        load().then(() => !instance.isUnmounted && doHydrate());
      }
    },
    get __asyncResolved() {
      return resolvedComp;
    },
    setup() {
      const instance = currentInstance;
      markAsyncBoundary(instance);
      if (resolvedComp) {
        return () => createInnerComp(resolvedComp, instance);
      }
      const onError = (err) => {
        pendingRequest = null;
        handleError(
          err,
          instance,
          13,
          !errorComponent,
          true
        );
      };
      if (suspensible && instance.suspense || isInSSRComponentSetup) {
        return load().then((comp) => {
          return () => createInnerComp(comp, instance);
        }).catch((err) => {
          onError(err);
          return () => errorComponent ? createVNode(errorComponent, {
            error: err
          }) : null;
        });
      }
      const loaded = /* @__PURE__ */ ref(false);
      const error = /* @__PURE__ */ ref();
      const delayed = /* @__PURE__ */ ref(!!delay);
      let timeoutTimer;
      let delayTimer;
      onScopeDispose(() => {
        if (timeoutTimer != null) clearTimeout(timeoutTimer);
        if (delayTimer != null) clearTimeout(delayTimer);
      });
      if (delay) {
        delayTimer = setTimeout(() => {
          if (instance.isUnmounted) return;
          delayed.value = false;
        }, delay);
      }
      if (timeout != null) {
        timeoutTimer = setTimeout(() => {
          if (instance.isUnmounted) return;
          if (!loaded.value && !error.value) {
            const err = new Error(
              `Async component timed out after ${timeout}ms.`
            );
            onError(err);
            error.value = err;
          }
        }, timeout);
      }
      load().then(() => {
        if (instance.isUnmounted) return;
        loaded.value = true;
        if (instance.parent && isKeepAlive(instance.parent.vnode)) {
          instance.parent.update();
        }
      }).catch((err) => {
        if (instance.isUnmounted) {
          pendingRequest = null;
          return;
        }
        onError(err);
        error.value = err;
      });
      return () => {
        if (loaded.value && resolvedComp) {
          return createInnerComp(resolvedComp, instance);
        } else if (error.value && errorComponent) {
          return createVNode(errorComponent, {
            error: error.value
          });
        } else if (loadingComponent && !delayed.value) {
          return createInnerComp(
            loadingComponent,
            instance
          );
        }
      };
    }
  });
}
function createInnerComp(comp, parent) {
  const { ref: ref22, props, children, ce: ce2 } = parent.vnode;
  const vnode = createVNode(comp, props, children);
  vnode.ref = ref22;
  vnode.ce = ce2;
  delete parent.vnode.ce;
  return vnode;
}
const isKeepAlive = (vnode) => vnode.type.__isKeepAlive;
const KeepAliveImpl = {
  name: `KeepAlive`,
  // Marker for special handling inside the renderer. We are not using a ===
  // check directly on KeepAlive in the renderer, because importing it directly
  // would prevent it from being tree-shaken.
  __isKeepAlive: true,
  props: {
    include: [String, RegExp, Array],
    exclude: [String, RegExp, Array],
    max: [String, Number]
  },
  setup(props, { slots }) {
    const instance = getCurrentInstance();
    const sharedContext = instance.ctx;
    if (!sharedContext.renderer) {
      return () => {
        const children = slots.default && slots.default();
        return children && children.length === 1 ? children[0] : children;
      };
    }
    const cache = /* @__PURE__ */ new Map();
    const keys2 = /* @__PURE__ */ new Set();
    let current = null;
    const parentSuspense = instance.suspense;
    const {
      renderer: {
        p: patch,
        m: move,
        um: _unmount,
        o: { createElement }
      }
    } = sharedContext;
    const storageContainer = createElement("div");
    sharedContext.activate = (vnode, container, anchor, namespace, optimized) => {
      const instance2 = vnode.component;
      move(vnode, container, anchor, 0, parentSuspense);
      patch(
        instance2.vnode,
        vnode,
        container,
        anchor,
        instance2,
        parentSuspense,
        namespace,
        vnode.slotScopeIds,
        optimized
      );
      queuePostRenderEffect(() => {
        instance2.isDeactivated = false;
        if (instance2.a) {
          invokeArrayFns(instance2.a);
        }
        const vnodeHook = vnode.props && vnode.props.onVnodeMounted;
        if (vnodeHook) {
          invokeVNodeHook(vnodeHook, instance2.parent, vnode);
        }
      }, parentSuspense);
    };
    sharedContext.deactivate = (vnode) => {
      const cached = cache.get(
        vnode.key == null ? vnode.type : vnode.key
      );
      if (!cached || cached.component !== vnode.component) {
        return false;
      }
      const instance2 = vnode.component;
      invalidateMount(instance2.m);
      invalidateMount(instance2.a);
      move(vnode, storageContainer, null, 1, parentSuspense);
      queuePostRenderEffect(() => {
        if (instance2.da) {
          invokeArrayFns(instance2.da);
        }
        const vnodeHook = vnode.props && vnode.props.onVnodeUnmounted;
        if (vnodeHook) {
          invokeVNodeHook(vnodeHook, instance2.parent, vnode);
        }
        instance2.isDeactivated = true;
      }, parentSuspense);
      return true;
    };
    function unmount(vnode) {
      resetShapeFlag(vnode);
      _unmount(vnode, instance, parentSuspense, true);
    }
    function pruneCache(filter) {
      cache.forEach((vnode, key) => {
        const name = getComponentName(
          isAsyncWrapper(vnode) ? vnode.type.__asyncResolved || {} : vnode.type
        );
        if (name && !filter(name)) {
          pruneCacheEntry(key);
        }
      });
    }
    function pruneCacheEntry(key) {
      const cached = cache.get(key);
      if (cached && (!current || !isSameVNodeType(cached, current))) {
        unmount(cached);
      } else if (current && (current.key == null ? current.type : current.key) === key) {
        resetShapeFlag(current);
        if (cached) resetShapeFlag(cached);
      }
      cache.delete(key);
      keys2.delete(key);
    }
    watch(
      () => [props.include, props.exclude],
      ([include, exclude]) => {
        include && pruneCache((name) => matches(include, name));
        exclude && pruneCache((name) => !matches(exclude, name));
      },
      // prune post-render after `current` has been updated
      { flush: "post", deep: true }
    );
    let pendingCacheKey = null;
    const cacheSubtree = () => {
      if (pendingCacheKey != null) {
        if (isSuspense(instance.subTree.type)) {
          const cacheInnerChild = () => {
            const vnode = getInnerChild(instance.subTree);
            if (vnode.component) {
              cache.set(pendingCacheKey, vnode);
            }
          };
          if (instance.subTree.suspense.pendingBranch) {
            queuePostRenderEffect(cacheInnerChild, instance.subTree.suspense);
          } else {
            cacheInnerChild();
          }
        } else {
          cache.set(pendingCacheKey, getInnerChild(instance.subTree));
        }
      }
    };
    onMounted(cacheSubtree);
    onUpdated(cacheSubtree);
    onBeforeUnmount(() => {
      cache.forEach((cached) => {
        const { subTree, suspense } = instance;
        const vnode = getInnerChild(subTree);
        if (cached.type === vnode.type && cached.key === vnode.key) {
          resetShapeFlag(vnode);
          const da = vnode.component.da;
          da && queuePostRenderEffect(da, suspense);
          return;
        }
        unmount(cached);
      });
    });
    return () => {
      pendingCacheKey = null;
      if (!slots.default) {
        return current = null;
      }
      const children = slots.default();
      const rawVNode = children[0];
      if (children.length > 1) {
        current = null;
        return children;
      } else if (!isVNode(rawVNode) || !(rawVNode.shapeFlag & 4) && !(rawVNode.shapeFlag & 128)) {
        current = null;
        return rawVNode;
      }
      let vnode = getInnerChild(rawVNode);
      if (vnode.type === Comment) {
        current = null;
        return vnode;
      }
      const comp = vnode.type;
      const name = getComponentName(
        isAsyncWrapper(vnode) ? vnode.type.__asyncResolved || {} : comp
      );
      const { include, exclude, max } = props;
      if (include && (!name || !matches(include, name)) || exclude && name && matches(exclude, name)) {
        vnode.shapeFlag &= -257;
        current = vnode;
        return rawVNode;
      }
      const key = vnode.key == null ? comp : vnode.key;
      const cachedVNode = cache.get(key);
      if (vnode.el) {
        vnode = cloneVNode(vnode);
        if (rawVNode.shapeFlag & 128) {
          rawVNode.ssContent = vnode;
        }
      }
      pendingCacheKey = key;
      if (cachedVNode) {
        vnode.el = cachedVNode.el;
        vnode.component = cachedVNode.component;
        if (vnode.transition) {
          setTransitionHooks(vnode, vnode.transition);
        }
        vnode.shapeFlag |= 512;
        keys2.delete(key);
        keys2.add(key);
      } else {
        keys2.add(key);
        if (max && keys2.size > parseInt(max, 10)) {
          pruneCacheEntry(keys2.values().next().value);
        }
      }
      vnode.shapeFlag |= 256;
      current = vnode;
      return isSuspense(rawVNode.type) ? rawVNode : vnode;
    };
  }
};
const KeepAlive = KeepAliveImpl;
function matches(pattern, name) {
  if (isArray$1(pattern)) {
    return pattern.some((p2) => matches(p2, name));
  } else if (isString$1(pattern)) {
    return pattern.split(",").includes(name);
  } else if (isRegExp(pattern)) {
    pattern.lastIndex = 0;
    return pattern.test(name);
  }
  return false;
}
function onActivated(hook, target) {
  registerKeepAliveHook(hook, "a", target);
}
function onDeactivated(hook, target) {
  registerKeepAliveHook(hook, "da", target);
}
function registerKeepAliveHook(hook, type, target = currentInstance) {
  const wrappedHook = hook.__wdc || (hook.__wdc = () => {
    let current = target;
    while (current) {
      if (current.isDeactivated) {
        return;
      }
      current = current.parent;
    }
    return hook();
  });
  injectHook(type, wrappedHook, target);
  if (target) {
    let current = target.parent;
    while (current && current.parent) {
      if (isKeepAlive(current.parent.vnode)) {
        injectToKeepAliveRoot(wrappedHook, type, target, current);
      }
      current = current.parent;
    }
  }
}
function injectToKeepAliveRoot(hook, type, target, keepAliveRoot) {
  const injected = injectHook(
    type,
    hook,
    keepAliveRoot,
    true
    /* prepend */
  );
  const removal = injectHook(
    "um",
    () => remove(keepAliveRoot[type], injected),
    target
  );
  removal.flags = 16;
}
function resetShapeFlag(vnode) {
  vnode.shapeFlag &= -257;
  vnode.shapeFlag &= -513;
}
function getInnerChild(vnode) {
  return vnode.shapeFlag & 128 ? vnode.ssContent : vnode;
}
function injectHook(type, hook, target = currentInstance, prepend = false) {
  if (target) {
    const hooks = target[type] || (target[type] = []);
    const wrappedHook = hook.__weh || (hook.__weh = (...args) => {
      pauseTracking();
      const reset = setCurrentInstance(target);
      const res = callWithAsyncErrorHandling(hook, target, type, args);
      reset();
      resetTracking();
      return res;
    });
    if (prepend) {
      hooks.unshift(wrappedHook);
    } else {
      hooks.push(wrappedHook);
    }
    return wrappedHook;
  }
}
const createHook = (lifecycle) => (hook, target = currentInstance) => {
  if (!isInSSRComponentSetup || lifecycle === "sp") {
    injectHook(lifecycle, (...args) => hook(...args), target);
  }
};
const onBeforeMount = createHook("bm");
const onMounted = createHook("m");
const onBeforeUpdate = createHook(
  "bu"
);
const onUpdated = createHook("u");
const onBeforeUnmount = createHook(
  "bum"
);
const onUnmounted = createHook("um");
const onServerPrefetch = createHook(
  "sp"
);
const onRenderTriggered = createHook("rtg");
const onRenderTracked = createHook("rtc");
function onErrorCaptured(hook, target = currentInstance) {
  injectHook("ec", hook, target);
}
const COMPONENTS = "components";
const DIRECTIVES = "directives";
function resolveComponent(name, maybeSelfReference) {
  return resolveAsset(COMPONENTS, name, true, maybeSelfReference) || name;
}
const NULL_DYNAMIC_COMPONENT = /* @__PURE__ */ Symbol.for("v-ndc");
function resolveDynamicComponent(component) {
  if (isString$1(component)) {
    return resolveAsset(COMPONENTS, component, false) || component;
  } else {
    return component || NULL_DYNAMIC_COMPONENT;
  }
}
function resolveDirective(name) {
  return resolveAsset(DIRECTIVES, name);
}
function resolveAsset(type, name, warnMissing = true, maybeSelfReference = false) {
  const instance = currentRenderingInstance || currentInstance;
  if (instance) {
    const Component = instance.type;
    if (type === COMPONENTS) {
      const selfName = getComponentName(
        Component,
        false
      );
      if (selfName && (selfName === name || selfName === camelize(name) || selfName === capitalize(camelize(name)))) {
        return Component;
      }
    }
    const res = (
      // local registration
      // check instance[type] first which is resolved for options API
      resolve(instance[type] || Component[type], name) || // global registration
      resolve(instance.appContext[type], name)
    );
    if (!res && maybeSelfReference) {
      return Component;
    }
    return res;
  }
}
function resolve(registry, name) {
  return registry && (registry[name] || registry[camelize(name)] || registry[capitalize(camelize(name))]);
}
function renderList(source, renderItem, cache, index) {
  let ret;
  const cached = cache;
  const sourceIsArray = isArray$1(source);
  if (sourceIsArray || isString$1(source)) {
    const sourceIsReactiveArray = sourceIsArray && /* @__PURE__ */ isReactive(source);
    let needsWrap = false;
    let isReadonlySource = false;
    if (sourceIsReactiveArray) {
      needsWrap = !/* @__PURE__ */ isShallow(source);
      isReadonlySource = /* @__PURE__ */ isReadonly(source);
      source = shallowReadArray(source);
    }
    ret = new Array(source.length);
    for (let i = 0, l = source.length; i < l; i++) {
      ret[i] = renderItem(
        needsWrap ? isReadonlySource ? toReadonly(toReactive(source[i])) : toReactive(source[i]) : source[i],
        i,
        void 0,
        cached
      );
    }
  } else if (typeof source === "number") {
    if (!Number.isInteger(source) || source < 0) {
      ret = [];
    } else {
      ret = new Array(source);
      for (let i = 0; i < source; i++) {
        ret[i] = renderItem(i + 1, i, void 0, cached);
      }
    }
  } else if (isObject$1(source)) {
    if (source[Symbol.iterator]) {
      ret = Array.from(
        source,
        (item, i) => renderItem(item, i, void 0, cached)
      );
    } else {
      const keys2 = Object.keys(source);
      ret = new Array(keys2.length);
      for (let i = 0, l = keys2.length; i < l; i++) {
        const key = keys2[i];
        ret[i] = renderItem(source[key], key, i, cached);
      }
    }
  } else {
    ret = [];
  }
  return ret;
}
function createSlots(slots, dynamicSlots) {
  for (let i = 0; i < dynamicSlots.length; i++) {
    const slot = dynamicSlots[i];
    if (isArray$1(slot)) {
      for (let j = 0; j < slot.length; j++) {
        slots[slot[j].name] = slot[j].fn;
      }
    } else if (slot) {
      slots[slot.name] = slot.key ? (...args) => {
        const res = slot.fn(...args);
        if (res) res.key = slot.key;
        return res;
      } : slot.fn;
    }
  }
  return slots;
}
function renderSlot(slots, name, props, fallback, noSlotted, branchKey) {
  if (props == null) props = {};
  if (currentRenderingInstance.ce || currentRenderingInstance.parent && isAsyncWrapper(currentRenderingInstance.parent) && currentRenderingInstance.parent.ce) {
    const slotProps = branchKey != null && props.key == null ? extend({}, props, { key: branchKey }) : props;
    const hasProps = Object.keys(slotProps).length > 0;
    if (name !== "default") slotProps.name = name;
    return openBlock(), createBlock(
      Fragment,
      null,
      [createVNode("slot", slotProps, fallback && fallback())],
      hasProps ? -2 : 64
    );
  }
  let slot = slots[name];
  if (slot && slot._c) {
    slot._d = false;
  }
  const prevStackSize = blockStack.length;
  openBlock();
  let rendered;
  try {
    const validSlotContent = slot && ensureValidVNode(slot(props));
    const slotKey = props.key || branchKey || // slot content array of a dynamic conditional slot may have a branch
    // key attached in the `createSlots` helper, respect that
    validSlotContent && validSlotContent.key;
    rendered = createBlock(
      Fragment,
      {
        key: (slotKey && !isSymbol$1(slotKey) ? slotKey : `_${name}`) + // #7256 force differentiate fallback content from actual content
        (!validSlotContent && fallback ? "_fb" : "")
      },
      validSlotContent || (fallback ? fallback() : []),
      validSlotContent && slots._ === 1 ? 64 : -2
    );
  } catch (err) {
    for (let i = blockStack.length; i > prevStackSize; i--) closeBlock();
    throw err;
  } finally {
    if (slot && slot._c) {
      slot._d = true;
    }
  }
  if (!noSlotted && rendered.scopeId) {
    rendered.slotScopeIds = [rendered.scopeId + "-s"];
  }
  return rendered;
}
function ensureValidVNode(vnodes) {
  return vnodes.some((child) => {
    if (!isVNode(child)) return true;
    if (child.type === Comment) return false;
    if (child.type === Fragment && !ensureValidVNode(child.children))
      return false;
    return true;
  }) ? vnodes : null;
}
const getPublicInstance = (i) => {
  if (!i) return null;
  if (isStatefulComponent(i)) return getComponentPublicInstance(i);
  return getPublicInstance(i.parent);
};
const publicPropertiesMap = (
  // Move PURE marker to new line to workaround compiler discarding it
  // due to type annotation
  /* @__PURE__ */ extend(/* @__PURE__ */ Object.create(null), {
    $: (i) => i,
    $el: (i) => i.vnode.el,
    $data: (i) => i.data,
    $props: (i) => i.props,
    $attrs: (i) => i.attrs,
    $slots: (i) => i.slots,
    $refs: (i) => i.refs,
    $parent: (i) => getPublicInstance(i.parent),
    $root: (i) => getPublicInstance(i.root),
    $host: (i) => i.ce,
    $emit: (i) => i.emit,
    $options: (i) => resolveMergedOptions(i),
    $forceUpdate: (i) => i.f || (i.f = () => {
      queueJob(i.update);
    }),
    $nextTick: (i) => i.n || (i.n = nextTick.bind(i.proxy)),
    $watch: (i) => instanceWatch.bind(i)
  })
);
const hasSetupBinding = (state, key) => state !== EMPTY_OBJ && !state.__isScriptSetup && hasOwn(state, key);
const PublicInstanceProxyHandlers = {
  get({ _: instance }, key) {
    if (key === "__v_skip") {
      return true;
    }
    const { ctx, setupState, data, props, accessCache, type, appContext } = instance;
    if (key[0] !== "$") {
      const n = accessCache[key];
      if (n !== void 0) {
        switch (n) {
          case 1:
            return setupState[key];
          case 2:
            return data[key];
          case 4:
            return ctx[key];
          case 3:
            return props[key];
        }
      } else if (hasSetupBinding(setupState, key)) {
        accessCache[key] = 1;
        return setupState[key];
      } else if (data !== EMPTY_OBJ && hasOwn(data, key)) {
        accessCache[key] = 2;
        return data[key];
      } else if (hasOwn(props, key)) {
        accessCache[key] = 3;
        return props[key];
      } else if (ctx !== EMPTY_OBJ && hasOwn(ctx, key)) {
        accessCache[key] = 4;
        return ctx[key];
      } else if (shouldCacheAccess) {
        accessCache[key] = 0;
      }
    }
    const publicGetter = publicPropertiesMap[key];
    let cssModule, globalProperties;
    if (publicGetter) {
      if (key === "$attrs") {
        track(instance.attrs, "get", "");
      }
      return publicGetter(instance);
    } else if (
      // css module (injected by vue-loader)
      (cssModule = type.__cssModules) && (cssModule = cssModule[key])
    ) {
      return cssModule;
    } else if (ctx !== EMPTY_OBJ && hasOwn(ctx, key)) {
      accessCache[key] = 4;
      return ctx[key];
    } else if (
      // global properties
      globalProperties = appContext.config.globalProperties, hasOwn(globalProperties, key)
    ) {
      {
        return globalProperties[key];
      }
    } else ;
  },
  set({ _: instance }, key, value) {
    const { data, setupState, ctx } = instance;
    if (hasSetupBinding(setupState, key)) {
      setupState[key] = value;
      return true;
    } else if (data !== EMPTY_OBJ && hasOwn(data, key)) {
      data[key] = value;
      return true;
    } else if (hasOwn(instance.props, key)) {
      return false;
    }
    if (key[0] === "$" && key.slice(1) in instance) {
      return false;
    } else {
      {
        ctx[key] = value;
      }
    }
    return true;
  },
  has({
    _: { data, setupState, accessCache, ctx, appContext, props, type }
  }, key) {
    let cssModules;
    return !!(accessCache[key] || data !== EMPTY_OBJ && key[0] !== "$" && hasOwn(data, key) || hasSetupBinding(setupState, key) || hasOwn(props, key) || hasOwn(ctx, key) || hasOwn(publicPropertiesMap, key) || hasOwn(appContext.config.globalProperties, key) || (cssModules = type.__cssModules) && cssModules[key]);
  },
  defineProperty(target, key, descriptor) {
    if (descriptor.get != null) {
      target._.accessCache[key] = 0;
    } else if (hasOwn(descriptor, "value")) {
      this.set(target, key, descriptor.value, null);
    }
    return Reflect.defineProperty(target, key, descriptor);
  }
};
function useSlots() {
  return getContext().slots;
}
function useAttrs$1() {
  return getContext().attrs;
}
function getContext(calledFunctionName) {
  const i = getCurrentInstance();
  return i.setupContext || (i.setupContext = createSetupContext(i));
}
function normalizePropsOrEmits(props) {
  return isArray$1(props) ? props.reduce(
    (normalized, p2) => (normalized[p2] = null, normalized),
    {}
  ) : props;
}
let shouldCacheAccess = true;
function applyOptions(instance) {
  const options = resolveMergedOptions(instance);
  const publicThis = instance.proxy;
  const ctx = instance.ctx;
  shouldCacheAccess = false;
  if (options.beforeCreate) {
    callHook$1(options.beforeCreate, instance, "bc");
  }
  const {
    // state
    data: dataOptions,
    computed: computedOptions,
    methods,
    watch: watchOptions,
    provide: provideOptions,
    inject: injectOptions,
    // lifecycle
    created,
    beforeMount,
    mounted,
    beforeUpdate,
    updated,
    activated,
    deactivated,
    beforeDestroy,
    beforeUnmount,
    destroyed,
    unmounted,
    render,
    renderTracked,
    renderTriggered,
    errorCaptured,
    serverPrefetch,
    // public API
    expose,
    inheritAttrs,
    // assets
    components,
    directives,
    filters
  } = options;
  const checkDuplicateProperties = null;
  if (injectOptions) {
    resolveInjections(injectOptions, ctx, checkDuplicateProperties);
  }
  if (methods) {
    for (const key in methods) {
      const methodHandler = methods[key];
      if (isFunction$1(methodHandler)) {
        {
          ctx[key] = methodHandler.bind(publicThis);
        }
      }
    }
  }
  if (dataOptions) {
    const data = dataOptions.call(publicThis, publicThis);
    if (!isObject$1(data)) ;
    else {
      instance.data = /* @__PURE__ */ reactive(data);
    }
  }
  shouldCacheAccess = true;
  if (computedOptions) {
    for (const key in computedOptions) {
      const opt = computedOptions[key];
      const get2 = isFunction$1(opt) ? opt.bind(publicThis, publicThis) : isFunction$1(opt.get) ? opt.get.bind(publicThis, publicThis) : NOOP;
      const set = !isFunction$1(opt) && isFunction$1(opt.set) ? opt.set.bind(publicThis) : NOOP;
      const c = computed({
        get: get2,
        set
      });
      Object.defineProperty(ctx, key, {
        enumerable: true,
        configurable: true,
        get: () => c.value,
        set: (v) => c.value = v
      });
    }
  }
  if (watchOptions) {
    for (const key in watchOptions) {
      createWatcher(watchOptions[key], ctx, publicThis, key);
    }
  }
  if (provideOptions) {
    const provides = isFunction$1(provideOptions) ? provideOptions.call(publicThis) : provideOptions;
    Reflect.ownKeys(provides).forEach((key) => {
      provide(key, provides[key]);
    });
  }
  if (created) {
    callHook$1(created, instance, "c");
  }
  function registerLifecycleHook(register, hook) {
    if (isArray$1(hook)) {
      hook.forEach((_hook) => register(_hook.bind(publicThis)));
    } else if (hook) {
      register(hook.bind(publicThis));
    }
  }
  registerLifecycleHook(onBeforeMount, beforeMount);
  registerLifecycleHook(onMounted, mounted);
  registerLifecycleHook(onBeforeUpdate, beforeUpdate);
  registerLifecycleHook(onUpdated, updated);
  registerLifecycleHook(onActivated, activated);
  registerLifecycleHook(onDeactivated, deactivated);
  registerLifecycleHook(onErrorCaptured, errorCaptured);
  registerLifecycleHook(onRenderTracked, renderTracked);
  registerLifecycleHook(onRenderTriggered, renderTriggered);
  registerLifecycleHook(onBeforeUnmount, beforeUnmount);
  registerLifecycleHook(onUnmounted, unmounted);
  registerLifecycleHook(onServerPrefetch, serverPrefetch);
  if (isArray$1(expose)) {
    if (expose.length) {
      const exposed = instance.exposed || (instance.exposed = {});
      expose.forEach((key) => {
        Object.defineProperty(exposed, key, {
          get: () => publicThis[key],
          set: (val) => publicThis[key] = val,
          enumerable: true
        });
      });
    } else if (!instance.exposed) {
      instance.exposed = {};
    }
  }
  if (render && instance.render === NOOP) {
    instance.render = render;
  }
  if (inheritAttrs != null) {
    instance.inheritAttrs = inheritAttrs;
  }
  if (components) instance.components = components;
  if (directives) instance.directives = directives;
  if (serverPrefetch) {
    markAsyncBoundary(instance);
  }
}
function resolveInjections(injectOptions, ctx, checkDuplicateProperties = NOOP) {
  if (isArray$1(injectOptions)) {
    injectOptions = normalizeInject(injectOptions);
  }
  for (const key in injectOptions) {
    const opt = injectOptions[key];
    let injected;
    if (isObject$1(opt)) {
      if ("default" in opt) {
        injected = inject(
          opt.from || key,
          opt.default,
          true
        );
      } else {
        injected = inject(opt.from || key);
      }
    } else {
      injected = inject(opt);
    }
    if (/* @__PURE__ */ isRef(injected)) {
      Object.defineProperty(ctx, key, {
        enumerable: true,
        configurable: true,
        get: () => injected.value,
        set: (v) => injected.value = v
      });
    } else {
      ctx[key] = injected;
    }
  }
}
function callHook$1(hook, instance, type) {
  callWithAsyncErrorHandling(
    isArray$1(hook) ? hook.map((h2) => h2.bind(instance.proxy)) : hook.bind(instance.proxy),
    instance,
    type
  );
}
function createWatcher(raw, ctx, publicThis, key) {
  let getter = key.includes(".") ? createPathGetter(publicThis, key) : () => publicThis[key];
  if (isString$1(raw)) {
    const handler = ctx[raw];
    if (isFunction$1(handler)) {
      {
        watch(getter, handler);
      }
    }
  } else if (isFunction$1(raw)) {
    {
      watch(getter, raw.bind(publicThis));
    }
  } else if (isObject$1(raw)) {
    if (isArray$1(raw)) {
      raw.forEach((r) => createWatcher(r, ctx, publicThis, key));
    } else {
      const handler = isFunction$1(raw.handler) ? raw.handler.bind(publicThis) : ctx[raw.handler];
      if (isFunction$1(handler)) {
        watch(getter, handler, raw);
      }
    }
  } else ;
}
function resolveMergedOptions(instance) {
  const base = instance.type;
  const { mixins, extends: extendsOptions } = base;
  const {
    mixins: globalMixins,
    optionsCache: cache,
    config: { optionMergeStrategies }
  } = instance.appContext;
  const cached = cache.get(base);
  let resolved;
  if (cached) {
    resolved = cached;
  } else if (!globalMixins.length && !mixins && !extendsOptions) {
    {
      resolved = base;
    }
  } else {
    resolved = {};
    if (globalMixins.length) {
      globalMixins.forEach(
        (m) => mergeOptions(resolved, m, optionMergeStrategies, true)
      );
    }
    mergeOptions(resolved, base, optionMergeStrategies);
  }
  if (isObject$1(base)) {
    cache.set(base, resolved);
  }
  return resolved;
}
function mergeOptions(to, from, strats, asMixin = false) {
  const { mixins, extends: extendsOptions } = from;
  if (extendsOptions) {
    mergeOptions(to, extendsOptions, strats, true);
  }
  if (mixins) {
    mixins.forEach(
      (m) => mergeOptions(to, m, strats, true)
    );
  }
  for (const key in from) {
    if (asMixin && key === "expose") ;
    else {
      const strat = internalOptionMergeStrats[key] || strats && strats[key];
      to[key] = strat ? strat(to[key], from[key]) : from[key];
    }
  }
  return to;
}
const internalOptionMergeStrats = {
  data: mergeDataFn,
  props: mergeEmitsOrPropsOptions,
  emits: mergeEmitsOrPropsOptions,
  // objects
  methods: mergeObjectOptions,
  computed: mergeObjectOptions,
  // lifecycle
  beforeCreate: mergeAsArray,
  created: mergeAsArray,
  beforeMount: mergeAsArray,
  mounted: mergeAsArray,
  beforeUpdate: mergeAsArray,
  updated: mergeAsArray,
  beforeDestroy: mergeAsArray,
  beforeUnmount: mergeAsArray,
  destroyed: mergeAsArray,
  unmounted: mergeAsArray,
  activated: mergeAsArray,
  deactivated: mergeAsArray,
  errorCaptured: mergeAsArray,
  serverPrefetch: mergeAsArray,
  // assets
  components: mergeObjectOptions,
  directives: mergeObjectOptions,
  // watch
  watch: mergeWatchOptions,
  // provide / inject
  provide: mergeDataFn,
  inject: mergeInject
};
function mergeDataFn(to, from) {
  if (!from) {
    return to;
  }
  if (!to) {
    return from;
  }
  return function mergedDataFn() {
    return extend(
      isFunction$1(to) ? to.call(this, this) : to,
      isFunction$1(from) ? from.call(this, this) : from
    );
  };
}
function mergeInject(to, from) {
  return mergeObjectOptions(normalizeInject(to), normalizeInject(from));
}
function normalizeInject(raw) {
  if (isArray$1(raw)) {
    const res = {};
    for (let i = 0; i < raw.length; i++) {
      res[raw[i]] = raw[i];
    }
    return res;
  }
  return raw;
}
function mergeAsArray(to, from) {
  return to ? [...new Set([].concat(to, from))] : from;
}
function mergeObjectOptions(to, from) {
  return to ? extend(/* @__PURE__ */ Object.create(null), to, from) : from;
}
function mergeEmitsOrPropsOptions(to, from) {
  if (to) {
    if (isArray$1(to) && isArray$1(from)) {
      return [.../* @__PURE__ */ new Set([...to, ...from])];
    }
    return extend(
      /* @__PURE__ */ Object.create(null),
      normalizePropsOrEmits(to),
      normalizePropsOrEmits(from != null ? from : {})
    );
  } else {
    return from;
  }
}
function mergeWatchOptions(to, from) {
  if (!to) return from;
  if (!from) return to;
  const merged = extend(/* @__PURE__ */ Object.create(null), to);
  for (const key in from) {
    merged[key] = mergeAsArray(to[key], from[key]);
  }
  return merged;
}
function createAppContext() {
  return {
    app: null,
    config: {
      isNativeTag: NO,
      performance: false,
      globalProperties: {},
      optionMergeStrategies: {},
      errorHandler: void 0,
      warnHandler: void 0,
      compilerOptions: {}
    },
    mixins: [],
    components: {},
    directives: {},
    provides: /* @__PURE__ */ Object.create(null),
    optionsCache: /* @__PURE__ */ new WeakMap(),
    propsCache: /* @__PURE__ */ new WeakMap(),
    emitsCache: /* @__PURE__ */ new WeakMap()
  };
}
let uid$1 = 0;
function createAppAPI(render, hydrate) {
  return function createApp2(rootComponent, rootProps = null) {
    if (!isFunction$1(rootComponent)) {
      rootComponent = extend({}, rootComponent);
    }
    if (rootProps != null && !isObject$1(rootProps)) {
      rootProps = null;
    }
    const context = createAppContext();
    const installedPlugins = /* @__PURE__ */ new WeakSet();
    const pluginCleanupFns = [];
    let isMounted = false;
    const app = context.app = {
      _uid: uid$1++,
      _component: rootComponent,
      _props: rootProps,
      _container: null,
      _context: context,
      _instance: null,
      version,
      get config() {
        return context.config;
      },
      set config(v) {
      },
      use(plugin, ...options) {
        if (installedPlugins.has(plugin)) ;
        else if (plugin && isFunction$1(plugin.install)) {
          installedPlugins.add(plugin);
          plugin.install(app, ...options);
        } else if (isFunction$1(plugin)) {
          installedPlugins.add(plugin);
          plugin(app, ...options);
        } else ;
        return app;
      },
      mixin(mixin) {
        {
          if (!context.mixins.includes(mixin)) {
            context.mixins.push(mixin);
          }
        }
        return app;
      },
      component(name, component) {
        if (!component) {
          return context.components[name];
        }
        context.components[name] = component;
        return app;
      },
      directive(name, directive) {
        if (!directive) {
          return context.directives[name];
        }
        context.directives[name] = directive;
        return app;
      },
      mount(rootContainer, isHydrate, namespace) {
        if (!isMounted) {
          const vnode = app._ceVNode || createVNode(rootComponent, rootProps);
          vnode.appContext = context;
          if (namespace === true) {
            namespace = "svg";
          } else if (namespace === false) {
            namespace = void 0;
          }
          {
            render(vnode, rootContainer, namespace);
          }
          isMounted = true;
          app._container = rootContainer;
          rootContainer.__vue_app__ = app;
          return getComponentPublicInstance(vnode.component);
        }
      },
      onUnmount(cleanupFn) {
        pluginCleanupFns.push(cleanupFn);
      },
      unmount() {
        if (isMounted) {
          callWithAsyncErrorHandling(
            pluginCleanupFns,
            app._instance,
            16
          );
          render(null, app._container);
          delete app._container.__vue_app__;
        }
      },
      provide(key, value) {
        context.provides[key] = value;
        return app;
      },
      runWithContext(fn2) {
        const lastApp = currentApp;
        currentApp = app;
        try {
          return fn2();
        } finally {
          currentApp = lastApp;
        }
      }
    };
    return app;
  };
}
let currentApp = null;
const getModelModifiers = (props, modelName) => {
  return modelName === "modelValue" || modelName === "model-value" ? props.modelModifiers : props[`${modelName}Modifiers`] || props[`${camelize(modelName)}Modifiers`] || props[`${hyphenate(modelName)}Modifiers`];
};
function emit(instance, event, ...rawArgs) {
  if (instance.isUnmounted) return;
  const props = instance.vnode.props || EMPTY_OBJ;
  let args = rawArgs;
  const isModelListener2 = event.startsWith("update:");
  const modifiers = isModelListener2 && getModelModifiers(props, event.slice(7));
  if (modifiers) {
    if (modifiers.trim) {
      args = rawArgs.map((a) => isString$1(a) ? a.trim() : a);
    }
    if (modifiers.number) {
      args = args.map(looseToNumber$1);
    }
  }
  let handlerName;
  let handler = props[handlerName = toHandlerKey(event)] || // also try camelCase event handler (#2249)
  props[handlerName = toHandlerKey(camelize(event))];
  if (!handler && isModelListener2) {
    handler = props[handlerName = toHandlerKey(hyphenate(event))];
  }
  if (handler) {
    callWithAsyncErrorHandling(
      handler,
      instance,
      6,
      args
    );
  }
  const onceHandler = props[handlerName + `Once`];
  if (onceHandler) {
    if (!instance.emitted) {
      instance.emitted = {};
    } else if (instance.emitted[handlerName]) {
      return;
    }
    instance.emitted[handlerName] = true;
    callWithAsyncErrorHandling(
      onceHandler,
      instance,
      6,
      args
    );
  }
}
const mixinEmitsCache = /* @__PURE__ */ new WeakMap();
function normalizeEmitsOptions(comp, appContext, asMixin = false) {
  const cache = asMixin ? mixinEmitsCache : appContext.emitsCache;
  const cached = cache.get(comp);
  if (cached !== void 0) {
    return cached;
  }
  const raw = comp.emits;
  let normalized = {};
  let hasExtends = false;
  if (!isFunction$1(comp)) {
    const extendEmits = (raw2) => {
      const normalizedFromExtend = normalizeEmitsOptions(raw2, appContext, true);
      if (normalizedFromExtend) {
        hasExtends = true;
        extend(normalized, normalizedFromExtend);
      }
    };
    if (!asMixin && appContext.mixins.length) {
      appContext.mixins.forEach(extendEmits);
    }
    if (comp.extends) {
      extendEmits(comp.extends);
    }
    if (comp.mixins) {
      comp.mixins.forEach(extendEmits);
    }
  }
  if (!raw && !hasExtends) {
    if (isObject$1(comp)) {
      cache.set(comp, null);
    }
    return null;
  }
  if (isArray$1(raw)) {
    raw.forEach((key) => normalized[key] = null);
  } else {
    extend(normalized, raw);
  }
  if (isObject$1(comp)) {
    cache.set(comp, normalized);
  }
  return normalized;
}
function isEmitListener(options, key) {
  if (!options || !isOn(key)) {
    return false;
  }
  key = key.slice(2);
  key = key === "Once" ? key : key.replace(/Once$/, "");
  return hasOwn(options, key[0].toLowerCase() + key.slice(1)) || hasOwn(options, hyphenate(key)) || hasOwn(options, key);
}
function markAttrsAccessed() {
}
function renderComponentRoot(instance) {
  const {
    type: Component,
    vnode,
    proxy,
    withProxy,
    propsOptions: [propsOptions],
    slots,
    attrs,
    emit: emit2,
    render,
    renderCache,
    props,
    data,
    setupState,
    ctx,
    inheritAttrs
  } = instance;
  const prev = setCurrentRenderingInstance(instance);
  let result;
  let fallthroughAttrs;
  try {
    if (vnode.shapeFlag & 4) {
      const proxyToUse = withProxy || proxy;
      const thisProxy = false ? new Proxy(proxyToUse, {
        get(target, key, receiver) {
          warn$1(
            `Property '${String(
              key
            )}' was accessed via 'this'. Avoid using 'this' in templates.`
          );
          return Reflect.get(target, key, receiver);
        }
      }) : proxyToUse;
      result = normalizeVNode(
        render.call(
          thisProxy,
          proxyToUse,
          renderCache,
          false ? /* @__PURE__ */ shallowReadonly(props) : props,
          setupState,
          data,
          ctx
        )
      );
      fallthroughAttrs = attrs;
    } else {
      const render2 = Component;
      if (false) ;
      result = normalizeVNode(
        render2.length > 1 ? render2(
          false ? /* @__PURE__ */ shallowReadonly(props) : props,
          false ? {
            get attrs() {
              markAttrsAccessed();
              return /* @__PURE__ */ shallowReadonly(attrs);
            },
            slots,
            emit: emit2
          } : { attrs, slots, emit: emit2 }
        ) : render2(
          false ? /* @__PURE__ */ shallowReadonly(props) : props,
          null
        )
      );
      fallthroughAttrs = Component.props ? attrs : getFunctionalFallthrough(attrs);
    }
  } catch (err) {
    blockStack.length = 0;
    handleError(err, instance, 1);
    result = createVNode(Comment);
  }
  let root2 = result;
  if (fallthroughAttrs && inheritAttrs !== false) {
    const keys2 = Object.keys(fallthroughAttrs);
    const { shapeFlag } = root2;
    if (keys2.length) {
      if (shapeFlag & (1 | 6)) {
        if (propsOptions && keys2.some(isModelListener)) {
          fallthroughAttrs = filterModelListeners(
            fallthroughAttrs,
            propsOptions
          );
        }
        root2 = cloneVNode(root2, fallthroughAttrs, false, true);
      }
    }
  }
  if (vnode.dirs) {
    root2 = cloneVNode(root2, null, false, true);
    root2.dirs = root2.dirs ? root2.dirs.concat(vnode.dirs) : vnode.dirs;
  }
  if (vnode.transition) {
    const child = isTeleport(root2.type) ? getInnerChild$1(root2) || root2 : root2;
    setTransitionHooks(child, vnode.transition);
  }
  {
    result = root2;
  }
  setCurrentRenderingInstance(prev);
  return result;
}
function filterSingleRoot(children, recurse = true) {
  let singleRoot;
  for (let i = 0; i < children.length; i++) {
    const child = children[i];
    if (isVNode(child)) {
      if (child.type !== Comment || child.children === "v-if") {
        if (singleRoot) {
          return;
        } else {
          singleRoot = child;
        }
      }
    } else {
      return;
    }
  }
  return singleRoot;
}
const getFunctionalFallthrough = (attrs) => {
  let res;
  for (const key in attrs) {
    if (key === "class" || key === "style" || isOn(key)) {
      (res || (res = {}))[key] = attrs[key];
    }
  }
  return res;
};
const filterModelListeners = (attrs, props) => {
  const res = {};
  for (const key in attrs) {
    if (!isModelListener(key) || !(key.slice(9) in props)) {
      res[key] = attrs[key];
    }
  }
  return res;
};
function shouldUpdateComponent(prevVNode, nextVNode, optimized) {
  const { props: prevProps, children: prevChildren, component } = prevVNode;
  const { props: nextProps, children: nextChildren, patchFlag } = nextVNode;
  const emits = component.emitsOptions;
  if (nextVNode.dirs || nextVNode.transition) {
    return true;
  }
  if (optimized && patchFlag >= 0) {
    if (patchFlag & 1024) {
      return true;
    }
    if (patchFlag & 16) {
      if (!prevProps) {
        return !!nextProps;
      }
      return hasPropsChanged(prevProps, nextProps, emits);
    } else if (patchFlag & 8) {
      const dynamicProps = nextVNode.dynamicProps;
      for (let i = 0; i < dynamicProps.length; i++) {
        const key = dynamicProps[i];
        if (hasPropValueChanged(nextProps, prevProps, key) && !isEmitListener(emits, key)) {
          return true;
        }
      }
    }
  } else {
    if (prevChildren || nextChildren) {
      if (!nextChildren || !nextChildren.$stable) {
        return true;
      }
    }
    if (prevProps === nextProps) {
      return false;
    }
    if (!prevProps) {
      return !!nextProps;
    }
    if (!nextProps) {
      return true;
    }
    return hasPropsChanged(prevProps, nextProps, emits);
  }
  return false;
}
function hasPropsChanged(prevProps, nextProps, emitsOptions) {
  const nextKeys = Object.keys(nextProps);
  if (nextKeys.length !== Object.keys(prevProps).length) {
    return true;
  }
  for (let i = 0; i < nextKeys.length; i++) {
    const key = nextKeys[i];
    if (!hasOwn(prevProps, key) || hasPropValueChanged(nextProps, prevProps, key) && !isEmitListener(emitsOptions, key)) {
      return true;
    }
  }
  return false;
}
function hasPropValueChanged(nextProps, prevProps, key) {
  const nextProp = nextProps[key];
  const prevProp = prevProps[key];
  if (key === "style" && isObject$1(nextProp) && isObject$1(prevProp)) {
    return !looseEqual(nextProp, prevProp);
  }
  return nextProp !== prevProp;
}
function updateHOCHostEl({ vnode, parent, suspense }, el) {
  while (parent) {
    const root2 = parent.subTree;
    if (root2.suspense && root2.suspense.activeBranch === vnode) {
      root2.suspense.vnode.el = root2.el = el;
      vnode = root2;
    }
    if (root2 === vnode) {
      (vnode = parent.vnode).el = el;
      parent = parent.parent;
    } else {
      break;
    }
  }
  if (suspense && suspense.activeBranch === vnode) {
    suspense.vnode.el = el;
  }
}
const internalObjectProto = {};
const createInternalObject = () => Object.create(internalObjectProto);
const isInternalObject = (obj) => Object.getPrototypeOf(obj) === internalObjectProto;
function initProps(instance, rawProps, isStateful, isSSR = false) {
  const props = {};
  const attrs = createInternalObject();
  instance.propsDefaults = /* @__PURE__ */ Object.create(null);
  setFullProps(instance, rawProps, props, attrs);
  for (const key in instance.propsOptions[0]) {
    if (!(key in props)) {
      props[key] = void 0;
    }
  }
  if (isStateful) {
    instance.props = isSSR ? props : /* @__PURE__ */ shallowReactive(props);
  } else {
    if (!instance.type.props) {
      instance.props = attrs;
    } else {
      instance.props = props;
    }
  }
  instance.attrs = attrs;
}
function updateProps(instance, rawProps, rawPrevProps, optimized) {
  const {
    props,
    attrs,
    vnode: { patchFlag }
  } = instance;
  const rawCurrentProps = /* @__PURE__ */ toRaw(props);
  const [options] = instance.propsOptions;
  let hasAttrsChanged = false;
  if (
    // always force full diff in dev
    // - #1942 if hmr is enabled with sfc component
    // - vite#872 non-sfc component used by sfc component
    (optimized || patchFlag > 0) && !(patchFlag & 16)
  ) {
    if (patchFlag & 8) {
      const propsToUpdate = instance.vnode.dynamicProps;
      for (let i = 0; i < propsToUpdate.length; i++) {
        let key = propsToUpdate[i];
        if (isEmitListener(instance.emitsOptions, key)) {
          continue;
        }
        const value = rawProps[key];
        if (options) {
          if (hasOwn(attrs, key)) {
            if (value !== attrs[key]) {
              attrs[key] = value;
              hasAttrsChanged = true;
            }
          } else {
            const camelizedKey = camelize(key);
            props[camelizedKey] = resolvePropValue(
              options,
              rawCurrentProps,
              camelizedKey,
              value,
              instance,
              false
            );
          }
        } else {
          if (value !== attrs[key]) {
            attrs[key] = value;
            hasAttrsChanged = true;
          }
        }
      }
    }
  } else {
    if (setFullProps(instance, rawProps, props, attrs)) {
      hasAttrsChanged = true;
    }
    let kebabKey;
    for (const key in rawCurrentProps) {
      if (!rawProps || // for camelCase
      !hasOwn(rawProps, key) && // it's possible the original props was passed in as kebab-case
      // and converted to camelCase (#955)
      ((kebabKey = hyphenate(key)) === key || !hasOwn(rawProps, kebabKey))) {
        if (options) {
          if (rawPrevProps && // for camelCase
          (rawPrevProps[key] !== void 0 || // for kebab-case
          rawPrevProps[kebabKey] !== void 0)) {
            props[key] = resolvePropValue(
              options,
              rawCurrentProps,
              key,
              void 0,
              instance,
              true
            );
          }
        } else {
          delete props[key];
        }
      }
    }
    if (attrs !== rawCurrentProps) {
      for (const key in attrs) {
        if (!rawProps || !hasOwn(rawProps, key) && true) {
          delete attrs[key];
          hasAttrsChanged = true;
        }
      }
    }
  }
  if (hasAttrsChanged) {
    trigger(instance.attrs, "set", "");
  }
}
function setFullProps(instance, rawProps, props, attrs) {
  const [options, needCastKeys] = instance.propsOptions;
  let hasAttrsChanged = false;
  let rawCastValues;
  if (rawProps) {
    for (let key in rawProps) {
      if (isReservedProp(key)) {
        continue;
      }
      const value = rawProps[key];
      let camelKey;
      if (options && hasOwn(options, camelKey = camelize(key))) {
        if (!needCastKeys || !needCastKeys.includes(camelKey)) {
          props[camelKey] = value;
        } else {
          (rawCastValues || (rawCastValues = {}))[camelKey] = value;
        }
      } else if (!isEmitListener(instance.emitsOptions, key)) {
        if (!(key in attrs) || value !== attrs[key]) {
          attrs[key] = value;
          hasAttrsChanged = true;
        }
      }
    }
  }
  if (needCastKeys) {
    const rawCurrentProps = /* @__PURE__ */ toRaw(props);
    const castValues = rawCastValues || EMPTY_OBJ;
    for (let i = 0; i < needCastKeys.length; i++) {
      const key = needCastKeys[i];
      props[key] = resolvePropValue(
        options,
        rawCurrentProps,
        key,
        castValues[key],
        instance,
        !hasOwn(castValues, key)
      );
    }
  }
  return hasAttrsChanged;
}
function resolvePropValue(options, props, key, value, instance, isAbsent) {
  const opt = options[key];
  if (opt != null) {
    const hasDefault = hasOwn(opt, "default");
    if (hasDefault && value === void 0) {
      const defaultValue = opt.default;
      if (opt.type !== Function && !opt.skipFactory && isFunction$1(defaultValue)) {
        const { propsDefaults } = instance;
        if (key in propsDefaults) {
          value = propsDefaults[key];
        } else {
          const reset = setCurrentInstance(instance);
          value = propsDefaults[key] = defaultValue.call(
            null,
            props
          );
          reset();
        }
      } else {
        value = defaultValue;
      }
      if (instance.ce) {
        instance.ce._setProp(key, value);
      }
    }
    if (opt[
      0
      /* shouldCast */
    ]) {
      if (isAbsent && !hasDefault) {
        value = false;
      } else if (opt[
        1
        /* shouldCastTrue */
      ] && (value === "" || value === hyphenate(key))) {
        value = true;
      }
    }
  }
  return value;
}
const mixinPropsCache = /* @__PURE__ */ new WeakMap();
function normalizePropsOptions(comp, appContext, asMixin = false) {
  const cache = asMixin ? mixinPropsCache : appContext.propsCache;
  const cached = cache.get(comp);
  if (cached) {
    return cached;
  }
  const raw = comp.props;
  const normalized = {};
  const needCastKeys = [];
  let hasExtends = false;
  if (!isFunction$1(comp)) {
    const extendProps = (raw2) => {
      hasExtends = true;
      const [props, keys2] = normalizePropsOptions(raw2, appContext, true);
      extend(normalized, props);
      if (keys2) needCastKeys.push(...keys2);
    };
    if (!asMixin && appContext.mixins.length) {
      appContext.mixins.forEach(extendProps);
    }
    if (comp.extends) {
      extendProps(comp.extends);
    }
    if (comp.mixins) {
      comp.mixins.forEach(extendProps);
    }
  }
  if (!raw && !hasExtends) {
    if (isObject$1(comp)) {
      cache.set(comp, EMPTY_ARR);
    }
    return EMPTY_ARR;
  }
  if (isArray$1(raw)) {
    for (let i = 0; i < raw.length; i++) {
      const normalizedKey = camelize(raw[i]);
      if (validatePropName(normalizedKey)) {
        normalized[normalizedKey] = EMPTY_OBJ;
      }
    }
  } else if (raw) {
    for (const key in raw) {
      const normalizedKey = camelize(key);
      if (validatePropName(normalizedKey)) {
        const opt = raw[key];
        const prop = normalized[normalizedKey] = isArray$1(opt) || isFunction$1(opt) ? { type: opt } : extend({}, opt);
        const propType = prop.type;
        let shouldCast = false;
        let shouldCastTrue = true;
        if (isArray$1(propType)) {
          for (let index = 0; index < propType.length; ++index) {
            const type = propType[index];
            const typeName = isFunction$1(type) && type.name;
            if (typeName === "Boolean") {
              shouldCast = true;
              break;
            } else if (typeName === "String") {
              shouldCastTrue = false;
            }
          }
        } else {
          shouldCast = isFunction$1(propType) && propType.name === "Boolean";
        }
        prop[
          0
          /* shouldCast */
        ] = shouldCast;
        prop[
          1
          /* shouldCastTrue */
        ] = shouldCastTrue;
        if (shouldCast || hasOwn(prop, "default")) {
          needCastKeys.push(normalizedKey);
        }
      }
    }
  }
  const res = [normalized, needCastKeys];
  if (isObject$1(comp)) {
    cache.set(comp, res);
  }
  return res;
}
function validatePropName(key) {
  if (key[0] !== "$" && !isReservedProp(key)) {
    return true;
  }
  return false;
}
const isInternalKey = (key) => key === "_" || key === "_ctx" || key === "$stable";
const normalizeSlotValue = (value) => isArray$1(value) ? value.map(normalizeVNode) : [normalizeVNode(value)];
const normalizeSlot = (key, rawSlot, ctx) => {
  if (rawSlot._n) {
    return rawSlot;
  }
  const normalized = withCtx((...args) => {
    if (false) ;
    return normalizeSlotValue(rawSlot(...args));
  }, ctx);
  normalized._c = false;
  return normalized;
};
const normalizeObjectSlots = (rawSlots, slots, instance) => {
  const ctx = rawSlots._ctx;
  for (const key in rawSlots) {
    if (isInternalKey(key)) continue;
    const value = rawSlots[key];
    if (isFunction$1(value)) {
      slots[key] = normalizeSlot(key, value, ctx);
    } else if (value != null) {
      const normalized = normalizeSlotValue(value);
      slots[key] = () => normalized;
    }
  }
};
const normalizeVNodeSlots = (instance, children) => {
  const normalized = normalizeSlotValue(children);
  instance.slots.default = () => normalized;
};
const assignSlots = (slots, children, optimized) => {
  for (const key in children) {
    if (optimized || !isInternalKey(key)) {
      slots[key] = children[key];
    }
  }
};
const initSlots = (instance, children, optimized) => {
  const slots = instance.slots = createInternalObject();
  if (instance.vnode.shapeFlag & 32) {
    const type = children._;
    if (type) {
      assignSlots(slots, children, optimized);
      if (optimized) {
        def(slots, "_", type, true);
      }
    } else {
      normalizeObjectSlots(children, slots);
    }
  } else if (children) {
    normalizeVNodeSlots(instance, children);
  }
};
const updateSlots = (instance, children, optimized) => {
  const { vnode, slots } = instance;
  let needDeletionCheck = true;
  let deletionComparisonTarget = EMPTY_OBJ;
  if (vnode.shapeFlag & 32) {
    const type = children._;
    if (type) {
      if (optimized && type === 1) {
        needDeletionCheck = false;
      } else {
        assignSlots(slots, children, optimized);
      }
    } else {
      needDeletionCheck = !children.$stable;
      normalizeObjectSlots(children, slots);
    }
    deletionComparisonTarget = children;
  } else if (children) {
    normalizeVNodeSlots(instance, children);
    deletionComparisonTarget = { default: 1 };
  }
  if (needDeletionCheck) {
    for (const key in slots) {
      if (!isInternalKey(key) && deletionComparisonTarget[key] == null) {
        delete slots[key];
      }
    }
  }
};
const queuePostRenderEffect = queueEffectWithSuspense;
function createRenderer(options) {
  return baseCreateRenderer(options);
}
function baseCreateRenderer(options, createHydrationFns) {
  const target = getGlobalThis();
  target.__VUE__ = true;
  const {
    insert: hostInsert,
    remove: hostRemove,
    patchProp: hostPatchProp,
    createElement: hostCreateElement,
    createText: hostCreateText,
    createComment: hostCreateComment,
    setText: hostSetText,
    setElementText: hostSetElementText,
    parentNode: hostParentNode,
    nextSibling: hostNextSibling,
    setScopeId: hostSetScopeId = NOOP,
    insertStaticContent: hostInsertStaticContent
  } = options;
  const patch = (n1, n2, container, anchor = null, parentComponent = null, parentSuspense = null, namespace = void 0, slotScopeIds = null, optimized = !!n2.dynamicChildren) => {
    if (n1 === n2) {
      return;
    }
    if (n1 && !isSameVNodeType(n1, n2)) {
      anchor = getNextHostNode(n1);
      unmount(n1, parentComponent, parentSuspense, true);
      n1 = null;
    }
    if (n2.patchFlag === -2) {
      optimized = false;
      n2.dynamicChildren = null;
    }
    if (n2.dynamicChildren && n1 && n1.dynamicChildren && n1.dynamicChildren.hasOnce) {
      if (n2.dynamicChildren === EMPTY_ARR) {
        n2.dynamicChildren = [];
      }
      n2.dynamicChildren.hasOnce = true;
    }
    const { type, ref: ref3, shapeFlag } = n2;
    switch (type) {
      case Text:
        processText(n1, n2, container, anchor);
        break;
      case Comment:
        processCommentNode(n1, n2, container, anchor);
        break;
      case Static:
        if (n1 == null) {
          mountStaticNode(n2, container, anchor, namespace);
        }
        break;
      case Fragment:
        processFragment(
          n1,
          n2,
          container,
          anchor,
          parentComponent,
          parentSuspense,
          namespace,
          slotScopeIds,
          optimized
        );
        break;
      default:
        if (shapeFlag & 1) {
          processElement(
            n1,
            n2,
            container,
            anchor,
            parentComponent,
            parentSuspense,
            namespace,
            slotScopeIds,
            optimized
          );
        } else if (shapeFlag & 6) {
          processComponent(
            n1,
            n2,
            container,
            anchor,
            parentComponent,
            parentSuspense,
            namespace,
            slotScopeIds,
            optimized
          );
        } else if (shapeFlag & 64) {
          type.process(
            n1,
            n2,
            container,
            anchor,
            parentComponent,
            parentSuspense,
            namespace,
            slotScopeIds,
            optimized,
            internals
          );
        } else if (shapeFlag & 128) {
          type.process(
            n1,
            n2,
            container,
            anchor,
            parentComponent,
            parentSuspense,
            namespace,
            slotScopeIds,
            optimized,
            internals
          );
        } else ;
    }
    if (ref3 != null && parentComponent) {
      setRef(ref3, n1 && n1.ref, parentSuspense, n2 || n1, !n2);
    } else if (ref3 == null && n1 && n1.ref != null) {
      setRef(n1.ref, null, parentSuspense, n1, true);
    }
  };
  const processText = (n1, n2, container, anchor) => {
    if (n1 == null) {
      hostInsert(
        n2.el = hostCreateText(n2.children),
        container,
        anchor
      );
    } else {
      const el = n2.el = n1.el;
      if (n2.children !== n1.children) {
        hostSetText(el, n2.children);
      }
    }
  };
  const processCommentNode = (n1, n2, container, anchor) => {
    if (n1 == null) {
      hostInsert(
        n2.el = hostCreateComment(n2.children || ""),
        container,
        anchor
      );
    } else {
      n2.el = n1.el;
    }
  };
  const mountStaticNode = (n2, container, anchor, namespace) => {
    [n2.el, n2.anchor] = hostInsertStaticContent(
      n2.children,
      container,
      anchor,
      namespace,
      n2.el,
      n2.anchor
    );
  };
  const moveStaticNode = ({ el, anchor }, container, nextSibling) => {
    let next;
    while (el && el !== anchor) {
      next = hostNextSibling(el);
      hostInsert(el, container, nextSibling);
      el = next;
    }
    hostInsert(anchor, container, nextSibling);
  };
  const removeStaticNode = ({ el, anchor }) => {
    let next;
    while (el && el !== anchor) {
      next = hostNextSibling(el);
      hostRemove(el);
      el = next;
    }
    hostRemove(anchor);
  };
  const processElement = (n1, n2, container, anchor, parentComponent, parentSuspense, namespace, slotScopeIds, optimized) => {
    if (n2.type === "svg") {
      namespace = "svg";
    } else if (n2.type === "math") {
      namespace = "mathml";
    }
    if (n1 == null) {
      mountElement(
        n2,
        container,
        anchor,
        parentComponent,
        parentSuspense,
        namespace,
        slotScopeIds,
        optimized
      );
    } else {
      const customElement = n1.el && n1.el._isVueCE ? n1.el : null;
      try {
        if (customElement) {
          customElement._beginPatch();
        }
        patchElement(
          n1,
          n2,
          parentComponent,
          parentSuspense,
          namespace,
          slotScopeIds,
          optimized
        );
      } finally {
        if (customElement) {
          customElement._endPatch();
        }
      }
    }
  };
  const mountElement = (vnode, container, anchor, parentComponent, parentSuspense, namespace, slotScopeIds, optimized) => {
    let el;
    let vnodeHook;
    const { props, shapeFlag, transition, dirs } = vnode;
    el = vnode.el = hostCreateElement(
      vnode.type,
      namespace,
      props && props.is,
      props
    );
    if (shapeFlag & 8) {
      hostSetElementText(el, vnode.children);
    } else if (shapeFlag & 16) {
      mountChildren(
        vnode.children,
        el,
        null,
        parentComponent,
        parentSuspense,
        resolveChildrenNamespace(vnode, namespace),
        slotScopeIds,
        optimized
      );
    }
    if (dirs) {
      invokeDirectiveHook(vnode, null, parentComponent, "created");
    }
    setScopeId(el, vnode, vnode.scopeId, slotScopeIds, parentComponent);
    if (props) {
      for (const key in props) {
        if (key !== "value" && !isReservedProp(key)) {
          hostPatchProp(el, key, null, props[key], namespace, parentComponent);
        }
      }
      if ("value" in props) {
        hostPatchProp(el, "value", null, props.value, namespace);
      }
      if (vnodeHook = props.onVnodeBeforeMount) {
        invokeVNodeHook(vnodeHook, parentComponent, vnode);
      }
    }
    if (dirs) {
      invokeDirectiveHook(vnode, null, parentComponent, "beforeMount");
    }
    const needCallTransitionHooks = needTransition(parentSuspense, transition);
    if (needCallTransitionHooks) {
      transition.beforeEnter(el);
    } else if (transition && !transition.persisted) {
      el[deferredEnterKey] = true;
    }
    hostInsert(el, container, anchor);
    if ((vnodeHook = props && props.onVnodeMounted) || needCallTransitionHooks || dirs) {
      queuePostRenderEffect(() => {
        try {
          vnodeHook && invokeVNodeHook(vnodeHook, parentComponent, vnode);
          needCallTransitionHooks && transition.enter(el);
          dirs && invokeDirectiveHook(vnode, null, parentComponent, "mounted");
        } finally {
        }
      }, parentSuspense);
    }
  };
  const setScopeId = (el, vnode, scopeId, slotScopeIds, parentComponent) => {
    if (scopeId) {
      hostSetScopeId(el, scopeId);
    }
    if (slotScopeIds) {
      for (let i = 0; i < slotScopeIds.length; i++) {
        hostSetScopeId(el, slotScopeIds[i]);
      }
    }
    if (parentComponent) {
      let subTree = parentComponent.subTree;
      if (vnode === subTree || isSuspense(subTree.type) && (subTree.ssContent === vnode || subTree.ssFallback === vnode)) {
        const parentVNode = parentComponent.vnode;
        setScopeId(
          el,
          parentVNode,
          parentVNode.scopeId,
          parentVNode.slotScopeIds,
          parentComponent.parent
        );
      }
    }
  };
  const mountChildren = (children, container, anchor, parentComponent, parentSuspense, namespace, slotScopeIds, optimized, start = 0) => {
    for (let i = start; i < children.length; i++) {
      const child = children[i] = optimized ? cloneIfMounted(children[i]) : normalizeVNode(children[i]);
      patch(
        null,
        child,
        container,
        anchor,
        parentComponent,
        parentSuspense,
        namespace,
        slotScopeIds,
        optimized
      );
    }
  };
  const patchElement = (n1, n2, parentComponent, parentSuspense, namespace, slotScopeIds, optimized) => {
    const el = n2.el = n1.el;
    let { patchFlag, dynamicChildren, dirs } = n2;
    patchFlag |= n1.patchFlag & 16;
    const oldProps = n1.props || EMPTY_OBJ;
    const newProps = n2.props || EMPTY_OBJ;
    let vnodeHook;
    parentComponent && toggleRecurse(parentComponent, false);
    if (vnodeHook = newProps.onVnodeBeforeUpdate) {
      invokeVNodeHook(vnodeHook, parentComponent, n2, n1);
    }
    if (dirs) {
      invokeDirectiveHook(n2, n1, parentComponent, "beforeUpdate");
    }
    parentComponent && toggleRecurse(parentComponent, true);
    if (
      // #6385 the old vnode may be a user-wrapped non-isomorphic block
      // Force full diff when block metadata is unstable.
      dynamicChildren && (!n1.dynamicChildren || n1.dynamicChildren.length !== dynamicChildren.length)
    ) {
      patchFlag = 0;
      optimized = false;
      dynamicChildren = null;
    }
    if (oldProps.innerHTML && newProps.innerHTML == null || oldProps.textContent && newProps.textContent == null) {
      hostSetElementText(el, "");
    }
    if (dynamicChildren) {
      patchBlockChildren(
        n1.dynamicChildren,
        dynamicChildren,
        el,
        parentComponent,
        parentSuspense,
        resolveChildrenNamespace(n2, namespace),
        slotScopeIds
      );
    } else if (!optimized) {
      patchChildren(
        n1,
        n2,
        el,
        null,
        parentComponent,
        parentSuspense,
        resolveChildrenNamespace(n2, namespace),
        slotScopeIds,
        false
      );
    }
    if (patchFlag > 0) {
      if (patchFlag & 16) {
        patchProps(el, oldProps, newProps, parentComponent, namespace);
      } else {
        if (patchFlag & 2) {
          if (oldProps.class !== newProps.class) {
            hostPatchProp(el, "class", null, newProps.class, namespace);
          }
        }
        if (patchFlag & 4) {
          hostPatchProp(el, "style", oldProps.style, newProps.style, namespace);
        }
        if (patchFlag & 8) {
          const propsToUpdate = n2.dynamicProps;
          for (let i = 0; i < propsToUpdate.length; i++) {
            const key = propsToUpdate[i];
            const prev = oldProps[key];
            const next = newProps[key];
            if (next !== prev || key === "value") {
              hostPatchProp(el, key, prev, next, namespace, parentComponent);
            }
          }
        }
      }
      if (patchFlag & 1) {
        if (n1.children !== n2.children) {
          hostSetElementText(el, n2.children);
        }
      }
    } else if (!optimized && dynamicChildren == null) {
      patchProps(el, oldProps, newProps, parentComponent, namespace);
    }
    if ((vnodeHook = newProps.onVnodeUpdated) || dirs) {
      queuePostRenderEffect(() => {
        vnodeHook && invokeVNodeHook(vnodeHook, parentComponent, n2, n1);
        dirs && invokeDirectiveHook(n2, n1, parentComponent, "updated");
      }, parentSuspense);
    }
  };
  const patchBlockChildren = (oldChildren, newChildren, fallbackContainer, parentComponent, parentSuspense, namespace, slotScopeIds) => {
    for (let i = 0; i < newChildren.length; i++) {
      const oldVNode = oldChildren[i];
      const newVNode = newChildren[i];
      const oldEl = oldVNode.el || resolveAsyncComponentPlaceholder(oldVNode);
      const container = (
        // oldVNode may be an errored async setup() component inside Suspense
        // which will not have a mounted element
        oldEl && // - In the case of a Fragment, we need to provide the actual parent
        // of the Fragment itself so it can move its children.
        (oldVNode.type === Fragment || // - In the case of different nodes, there is going to be a replacement
        // which also requires the correct parent container
        !isSameVNodeType(oldVNode, newVNode) || // - In the case of a component, it could contain anything.
        oldVNode.shapeFlag & (6 | 64 | 128)) ? hostParentNode(oldEl) : (
          // In other cases, the parent container is not actually used so we
          // just pass the block element here to avoid a DOM parentNode call.
          fallbackContainer
        )
      );
      patch(
        oldVNode,
        newVNode,
        container,
        null,
        parentComponent,
        parentSuspense,
        namespace,
        slotScopeIds,
        true
      );
    }
  };
  const patchProps = (el, oldProps, newProps, parentComponent, namespace) => {
    if (oldProps !== newProps) {
      if (oldProps !== EMPTY_OBJ) {
        for (const key in oldProps) {
          if (!isReservedProp(key) && !(key in newProps)) {
            hostPatchProp(
              el,
              key,
              oldProps[key],
              null,
              namespace,
              parentComponent
            );
          }
        }
      }
      for (const key in newProps) {
        if (isReservedProp(key)) continue;
        const next = newProps[key];
        const prev = oldProps[key];
        if (next !== prev && key !== "value") {
          hostPatchProp(el, key, prev, next, namespace, parentComponent);
        }
      }
      if ("value" in newProps) {
        hostPatchProp(el, "value", oldProps.value, newProps.value, namespace);
      }
    }
  };
  const processFragment = (n1, n2, container, anchor, parentComponent, parentSuspense, namespace, slotScopeIds, optimized) => {
    const fragmentStartAnchor = n2.el = n1 ? n1.el : hostCreateText("");
    const fragmentEndAnchor = n2.anchor = n1 ? n1.anchor : hostCreateText("");
    let { patchFlag, dynamicChildren, slotScopeIds: fragmentSlotScopeIds } = n2;
    if (fragmentSlotScopeIds) {
      slotScopeIds = slotScopeIds ? slotScopeIds.concat(fragmentSlotScopeIds) : fragmentSlotScopeIds;
    }
    if (n1 == null) {
      hostInsert(fragmentStartAnchor, container, anchor);
      hostInsert(fragmentEndAnchor, container, anchor);
      mountChildren(
        // #10007
        // such fragment like `<></>` will be compiled into
        // a fragment which doesn't have a children.
        // In this case fallback to an empty array
        n2.children || [],
        container,
        fragmentEndAnchor,
        parentComponent,
        parentSuspense,
        namespace,
        slotScopeIds,
        optimized
      );
    } else {
      if (patchFlag > 0 && patchFlag & 64 && dynamicChildren && // #2715 the previous fragment could've been a BAILed one as a result
      // of renderSlot() with no valid children
      n1.dynamicChildren && n1.dynamicChildren.length === dynamicChildren.length) {
        patchBlockChildren(
          n1.dynamicChildren,
          dynamicChildren,
          container,
          parentComponent,
          parentSuspense,
          namespace,
          slotScopeIds
        );
        if (
          // #2080 if the stable fragment has a key, it's a <template v-for> that may
          //  get moved around. Make sure all root level vnodes inherit el.
          // #2134 or if it's a component root, it may also get moved around
          // as the component is being moved.
          n2.key != null || parentComponent && n2 === parentComponent.subTree
        ) {
          traverseStaticChildren(
            n1,
            n2,
            true
            /* shallow */
          );
        }
      } else {
        patchChildren(
          n1,
          n2,
          container,
          fragmentEndAnchor,
          parentComponent,
          parentSuspense,
          namespace,
          slotScopeIds,
          optimized
        );
      }
    }
  };
  const processComponent = (n1, n2, container, anchor, parentComponent, parentSuspense, namespace, slotScopeIds, optimized) => {
    n2.slotScopeIds = slotScopeIds;
    if (n1 == null) {
      if (n2.shapeFlag & 512) {
        parentComponent.ctx.activate(
          n2,
          container,
          anchor,
          namespace,
          optimized
        );
      } else {
        mountComponent(
          n2,
          container,
          anchor,
          parentComponent,
          parentSuspense,
          namespace,
          optimized
        );
      }
    } else {
      updateComponent(n1, n2, optimized);
    }
  };
  const mountComponent = (initialVNode, container, anchor, parentComponent, parentSuspense, namespace, optimized) => {
    const instance = initialVNode.component = createComponentInstance(
      initialVNode,
      parentComponent,
      parentSuspense
    );
    if (isKeepAlive(initialVNode)) {
      instance.ctx.renderer = internals;
    }
    {
      setupComponent(instance, false, optimized);
    }
    if (instance.asyncDep) {
      parentSuspense && parentSuspense.registerDep(
        instance,
        setupRenderEffect,
        optimized,
        namespace
      );
      if (!initialVNode.el) {
        const placeholder = instance.subTree = createVNode(Comment);
        processCommentNode(null, placeholder, container, anchor);
        initialVNode.placeholder = placeholder.el;
      }
    } else {
      setupRenderEffect(
        instance,
        initialVNode,
        container,
        anchor,
        parentSuspense,
        namespace,
        optimized
      );
    }
  };
  const updateComponent = (n1, n2, optimized) => {
    const instance = n2.component = n1.component;
    if (shouldUpdateComponent(n1, n2, optimized)) {
      if (instance.asyncDep && !instance.asyncResolved) {
        n2.el = n1.el;
        n2.placeholder = n1.placeholder;
        updateComponentPreRender(instance, n2, optimized);
        return;
      } else {
        instance.next = n2;
        instance.update();
      }
    } else {
      n2.el = n1.el;
      n2.placeholder = n1.placeholder;
      instance.vnode = n2;
    }
  };
  const setupRenderEffect = (instance, initialVNode, container, anchor, parentSuspense, namespace, optimized) => {
    const componentUpdateFn = () => {
      if (!instance.isMounted) {
        let vnodeHook;
        const { el, props } = initialVNode;
        const { bm, m, parent, root: root2, type } = instance;
        const isAsyncWrapperVNode = isAsyncWrapper(initialVNode);
        toggleRecurse(instance, false);
        if (bm) {
          invokeArrayFns(bm);
        }
        if (!isAsyncWrapperVNode && (vnodeHook = props && props.onVnodeBeforeMount)) {
          invokeVNodeHook(vnodeHook, parent, initialVNode);
        }
        toggleRecurse(instance, true);
        {
          if (root2.ce && root2.ce._hasShadowRoot()) {
            root2.ce._injectChildStyle(
              type,
              instance.parent ? instance.parent.type : void 0
            );
          }
          const subTree = instance.subTree = renderComponentRoot(instance);
          patch(
            null,
            subTree,
            container,
            anchor,
            instance,
            parentSuspense,
            namespace
          );
          initialVNode.el = subTree.el;
        }
        if (m) {
          queuePostRenderEffect(m, parentSuspense);
        }
        if (!isAsyncWrapperVNode && (vnodeHook = props && props.onVnodeMounted)) {
          const scopedInitialVNode = initialVNode;
          queuePostRenderEffect(
            () => invokeVNodeHook(vnodeHook, parent, scopedInitialVNode),
            parentSuspense
          );
        }
        if (initialVNode.shapeFlag & 256 || parent && isAsyncWrapper(parent.vnode) && parent.vnode.shapeFlag & 256) {
          instance.a && queuePostRenderEffect(instance.a, parentSuspense);
        }
        instance.isMounted = true;
        initialVNode = container = anchor = null;
      } else {
        let { next, bu, u, parent, vnode } = instance;
        {
          const unresolvedAsyncRoot = locateUnresolvedAsyncRoot(instance);
          if (unresolvedAsyncRoot) {
            if (next) {
              next.el = vnode.el;
              updateComponentPreRender(instance, next, optimized);
            }
            unresolvedAsyncRoot.asyncDep.then(() => {
              const retry = () => {
                if (instance.job.flags & 8) return;
                if (parentSuspense && parentSuspense.pendingBranch) {
                  queuePostRenderEffect(retry, parentSuspense);
                } else {
                  update();
                }
              };
              retry.flags = 16 | 32;
              queuePostRenderEffect(retry, parentSuspense);
            });
            return;
          }
        }
        let originNext = next;
        let vnodeHook;
        toggleRecurse(instance, false);
        if (next) {
          next.el = vnode.el;
          updateComponentPreRender(instance, next, optimized);
        } else {
          next = vnode;
        }
        if (bu) {
          invokeArrayFns(bu);
        }
        if (vnodeHook = next.props && next.props.onVnodeBeforeUpdate) {
          invokeVNodeHook(vnodeHook, parent, next, vnode);
        }
        toggleRecurse(instance, true);
        const nextTree = renderComponentRoot(instance);
        const prevTree = instance.subTree;
        instance.subTree = nextTree;
        patch(
          prevTree,
          nextTree,
          // parent may have changed if it's in a teleport. a root that is a
          // pending async component only has its placeholder comment
          hostParentNode(
            prevTree.el || resolveAsyncComponentPlaceholder(prevTree)
          ),
          // anchor may have changed if it's in a fragment
          getNextHostNode(prevTree),
          instance,
          parentSuspense,
          namespace
        );
        next.el = nextTree.el;
        if (originNext === null) {
          updateHOCHostEl(instance, nextTree.el);
        }
        if (u) {
          queuePostRenderEffect(u, parentSuspense);
        }
        if (vnodeHook = next.props && next.props.onVnodeUpdated) {
          queuePostRenderEffect(
            () => invokeVNodeHook(vnodeHook, parent, next, vnode),
            parentSuspense
          );
        }
      }
    };
    instance.scope.on();
    const effect2 = instance.effect = new ReactiveEffect(componentUpdateFn);
    instance.scope.off();
    const update = instance.update = effect2.run.bind(effect2);
    const job = instance.job = effect2.runIfDirty.bind(effect2);
    job.i = instance;
    job.id = instance.uid;
    effect2.scheduler = () => queueJob(job);
    toggleRecurse(instance, true);
    update();
  };
  const updateComponentPreRender = (instance, nextVNode, optimized) => {
    nextVNode.component = instance;
    const prevProps = instance.vnode.props;
    instance.vnode = nextVNode;
    instance.next = null;
    updateProps(instance, nextVNode.props, prevProps, optimized);
    updateSlots(instance, nextVNode.children, optimized);
    pauseTracking();
    flushPreFlushCbs(instance);
    resetTracking();
  };
  const patchChildren = (n1, n2, container, anchor, parentComponent, parentSuspense, namespace, slotScopeIds, optimized = false) => {
    const c1 = n1 && n1.children;
    const prevShapeFlag = n1 ? n1.shapeFlag : 0;
    const c2 = n2.children;
    const { patchFlag, shapeFlag } = n2;
    if (patchFlag > 0) {
      if (patchFlag & 128) {
        patchKeyedChildren(
          c1,
          c2,
          container,
          anchor,
          parentComponent,
          parentSuspense,
          namespace,
          slotScopeIds,
          optimized
        );
        return;
      } else if (patchFlag & 256) {
        patchUnkeyedChildren(
          c1,
          c2,
          container,
          anchor,
          parentComponent,
          parentSuspense,
          namespace,
          slotScopeIds,
          optimized
        );
        return;
      }
    }
    if (shapeFlag & 8) {
      if (prevShapeFlag & 16) {
        unmountChildren(c1, parentComponent, parentSuspense);
      }
      if (c2 !== c1) {
        hostSetElementText(container, c2);
      }
    } else {
      if (prevShapeFlag & 16) {
        if (shapeFlag & 16) {
          patchKeyedChildren(
            c1,
            c2,
            container,
            anchor,
            parentComponent,
            parentSuspense,
            namespace,
            slotScopeIds,
            optimized
          );
        } else {
          unmountChildren(c1, parentComponent, parentSuspense, true);
        }
      } else {
        if (prevShapeFlag & 8) {
          hostSetElementText(container, "");
        }
        if (shapeFlag & 16) {
          mountChildren(
            c2,
            container,
            anchor,
            parentComponent,
            parentSuspense,
            namespace,
            slotScopeIds,
            optimized
          );
        }
      }
    }
  };
  const patchUnkeyedChildren = (c1, c2, container, anchor, parentComponent, parentSuspense, namespace, slotScopeIds, optimized) => {
    c1 = c1 || EMPTY_ARR;
    c2 = c2 || EMPTY_ARR;
    const oldLength = c1.length;
    const newLength = c2.length;
    const commonLength = Math.min(oldLength, newLength);
    let i;
    for (i = 0; i < commonLength; i++) {
      const nextChild = c2[i] = optimized ? cloneIfMounted(c2[i]) : normalizeVNode(c2[i]);
      patch(
        c1[i],
        nextChild,
        container,
        null,
        parentComponent,
        parentSuspense,
        namespace,
        slotScopeIds,
        optimized
      );
    }
    if (oldLength > newLength) {
      unmountChildren(
        c1,
        parentComponent,
        parentSuspense,
        true,
        false,
        commonLength
      );
    } else {
      mountChildren(
        c2,
        container,
        anchor,
        parentComponent,
        parentSuspense,
        namespace,
        slotScopeIds,
        optimized,
        commonLength
      );
    }
  };
  const patchKeyedChildren = (c1, c2, container, parentAnchor, parentComponent, parentSuspense, namespace, slotScopeIds, optimized) => {
    let i = 0;
    const l2 = c2.length;
    let e1 = c1.length - 1;
    let e2 = l2 - 1;
    while (i <= e1 && i <= e2) {
      const n1 = c1[i];
      const n2 = c2[i] = optimized ? cloneIfMounted(c2[i]) : normalizeVNode(c2[i]);
      if (isSameVNodeType(n1, n2)) {
        patch(
          n1,
          n2,
          container,
          null,
          parentComponent,
          parentSuspense,
          namespace,
          slotScopeIds,
          optimized
        );
      } else {
        break;
      }
      i++;
    }
    while (i <= e1 && i <= e2) {
      const n1 = c1[e1];
      const n2 = c2[e2] = optimized ? cloneIfMounted(c2[e2]) : normalizeVNode(c2[e2]);
      if (isSameVNodeType(n1, n2)) {
        patch(
          n1,
          n2,
          container,
          null,
          parentComponent,
          parentSuspense,
          namespace,
          slotScopeIds,
          optimized
        );
      } else {
        break;
      }
      e1--;
      e2--;
    }
    if (i > e1) {
      if (i <= e2) {
        const nextPos = e2 + 1;
        const anchor = nextPos < l2 ? c2[nextPos].el : parentAnchor;
        while (i <= e2) {
          patch(
            null,
            c2[i] = optimized ? cloneIfMounted(c2[i]) : normalizeVNode(c2[i]),
            container,
            anchor,
            parentComponent,
            parentSuspense,
            namespace,
            slotScopeIds,
            optimized
          );
          i++;
        }
      }
    } else if (i > e2) {
      while (i <= e1) {
        unmount(c1[i], parentComponent, parentSuspense, true);
        i++;
      }
    } else {
      const s1 = i;
      const s2 = i;
      const keyToNewIndexMap = /* @__PURE__ */ new Map();
      for (i = s2; i <= e2; i++) {
        const nextChild = c2[i] = optimized ? cloneIfMounted(c2[i]) : normalizeVNode(c2[i]);
        if (nextChild.key != null) {
          keyToNewIndexMap.set(nextChild.key, i);
        }
      }
      let j;
      let patched = 0;
      const toBePatched = e2 - s2 + 1;
      let moved = false;
      let maxNewIndexSoFar = 0;
      const newIndexToOldIndexMap = new Array(toBePatched);
      for (i = 0; i < toBePatched; i++) newIndexToOldIndexMap[i] = 0;
      for (i = s1; i <= e1; i++) {
        const prevChild = c1[i];
        if (patched >= toBePatched) {
          unmount(prevChild, parentComponent, parentSuspense, true);
          continue;
        }
        let newIndex;
        if (prevChild.key != null) {
          newIndex = keyToNewIndexMap.get(prevChild.key);
        } else {
          for (j = s2; j <= e2; j++) {
            if (newIndexToOldIndexMap[j - s2] === 0 && isSameVNodeType(prevChild, c2[j])) {
              newIndex = j;
              break;
            }
          }
        }
        if (newIndex === void 0) {
          unmount(prevChild, parentComponent, parentSuspense, true);
        } else {
          newIndexToOldIndexMap[newIndex - s2] = i + 1;
          if (newIndex >= maxNewIndexSoFar) {
            maxNewIndexSoFar = newIndex;
          } else {
            moved = true;
          }
          patch(
            prevChild,
            c2[newIndex],
            container,
            null,
            parentComponent,
            parentSuspense,
            namespace,
            slotScopeIds,
            optimized
          );
          patched++;
        }
      }
      const increasingNewIndexSequence = moved ? getSequence(newIndexToOldIndexMap) : EMPTY_ARR;
      j = increasingNewIndexSequence.length - 1;
      for (i = toBePatched - 1; i >= 0; i--) {
        const nextIndex = s2 + i;
        const nextChild = c2[nextIndex];
        const anchorVNode = c2[nextIndex + 1];
        const anchor = nextIndex + 1 < l2 ? (
          // #13559, #14173 fallback to el placeholder for unresolved async component
          anchorVNode.el || resolveAsyncComponentPlaceholder(anchorVNode)
        ) : parentAnchor;
        if (newIndexToOldIndexMap[i] === 0) {
          patch(
            null,
            nextChild,
            container,
            anchor,
            parentComponent,
            parentSuspense,
            namespace,
            slotScopeIds,
            optimized
          );
        } else if (moved) {
          if (j < 0 || i !== increasingNewIndexSequence[j]) {
            move(nextChild, container, anchor, 2);
          } else {
            j--;
          }
        }
      }
    }
  };
  const move = (vnode, container, anchor, moveType, parentSuspense = null) => {
    const { el, type, transition, children, shapeFlag } = vnode;
    if (shapeFlag & 6) {
      move(vnode.component.subTree, container, anchor, moveType);
      return;
    }
    if (shapeFlag & 128) {
      vnode.suspense.move(container, anchor, moveType);
      return;
    }
    if (shapeFlag & 64) {
      type.move(vnode, container, anchor, internals);
      return;
    }
    if (type === Fragment) {
      hostInsert(el, container, anchor);
      for (let i = 0; i < children.length; i++) {
        move(children[i], container, anchor, moveType);
      }
      hostInsert(vnode.anchor, container, anchor);
      return;
    }
    if (type === Static) {
      moveStaticNode(vnode, container, anchor);
      return;
    }
    const needTransition2 = moveType !== 2 && shapeFlag & 1 && transition;
    if (needTransition2) {
      if (moveType === 0) {
        if (transition.persisted && !el[leaveCbKey]) {
          hostInsert(el, container, anchor);
        } else {
          transition.beforeEnter(el);
          hostInsert(el, container, anchor);
          queuePostRenderEffect(() => transition.enter(el), parentSuspense);
        }
      } else {
        const { leave, delayLeave, afterLeave } = transition;
        const remove22 = () => {
          if (vnode.ctx.isUnmounted) {
            hostRemove(el);
          } else {
            hostInsert(el, container, anchor);
          }
        };
        const performLeave = () => {
          const wasLeaving = el._isLeaving || !!el[leaveCbKey];
          if (el._isLeaving) {
            el[leaveCbKey](
              true
              /* cancelled */
            );
          }
          if (transition.persisted && !wasLeaving) {
            remove22();
          } else {
            leave(el, () => {
              remove22();
              afterLeave && afterLeave();
            });
          }
        };
        if (delayLeave) {
          delayLeave(el, remove22, performLeave);
        } else {
          performLeave();
        }
      }
    } else {
      hostInsert(el, container, anchor);
    }
  };
  const unmount = (vnode, parentComponent, parentSuspense, doRemove = false, optimized = false) => {
    const {
      type,
      props,
      ref: ref3,
      children,
      dynamicChildren,
      shapeFlag,
      patchFlag,
      dirs,
      cacheIndex,
      memo
    } = vnode;
    if (patchFlag === -2 || dynamicChildren && dynamicChildren.hasOnce) {
      optimized = false;
    }
    if (ref3 != null) {
      pauseTracking();
      setRef(ref3, null, parentSuspense, vnode, true);
      resetTracking();
    }
    if (cacheIndex != null && (!vnode.ctx || vnode.ctx === parentComponent)) {
      parentComponent.renderCache[cacheIndex] = void 0;
    }
    if (shapeFlag & 256 && parentComponent.ctx.deactivate(vnode)) {
      return;
    }
    const shouldInvokeDirs = shapeFlag & 1 && dirs;
    const shouldInvokeVnodeHook = !isAsyncWrapper(vnode);
    let vnodeHook;
    if (shouldInvokeVnodeHook && (vnodeHook = props && props.onVnodeBeforeUnmount)) {
      invokeVNodeHook(vnodeHook, parentComponent, vnode);
    }
    if (shapeFlag & 6) {
      unmountComponent(vnode.component, parentSuspense, doRemove);
    } else {
      if (shapeFlag & 128) {
        vnode.suspense.unmount(parentSuspense, doRemove);
        return;
      }
      if (shouldInvokeDirs) {
        invokeDirectiveHook(vnode, null, parentComponent, "beforeUnmount");
      }
      if (shapeFlag & 64) {
        vnode.type.remove(
          vnode,
          parentComponent,
          parentSuspense,
          internals,
          doRemove
        );
      } else if (dynamicChildren && // #5154
      // when v-once is used inside a block, setBlockTracking(-1) marks the
      // parent block with hasOnce: true
      // so that it doesn't take the fast path during unmount - otherwise
      // components nested in v-once are never unmounted.
      !dynamicChildren.hasOnce && // #1153: fast path should not be taken for non-stable (v-for) fragments
      (type !== Fragment || patchFlag > 0 && patchFlag & 64)) {
        unmountChildren(
          dynamicChildren,
          parentComponent,
          parentSuspense,
          false,
          true
        );
      } else if (type === Fragment && patchFlag & (128 | 256) || !optimized && shapeFlag & 16) {
        unmountChildren(children, parentComponent, parentSuspense);
      }
      if (doRemove) {
        remove2(vnode);
      }
    }
    const shouldInvalidateMemo = memo != null && cacheIndex == null;
    if (shouldInvokeVnodeHook && (vnodeHook = props && props.onVnodeUnmounted) || shouldInvokeDirs || shouldInvalidateMemo) {
      queuePostRenderEffect(() => {
        vnodeHook && invokeVNodeHook(vnodeHook, parentComponent, vnode);
        shouldInvokeDirs && invokeDirectiveHook(vnode, null, parentComponent, "unmounted");
        if (shouldInvalidateMemo) {
          vnode.el = null;
        }
      }, parentSuspense);
    }
  };
  const remove2 = (vnode) => {
    const { type, el, anchor, transition } = vnode;
    const isFragment = type === Fragment;
    if (isFragment && !transition) {
      removeFragment(el, anchor);
      return;
    }
    if (type === Static) {
      removeStaticNode(vnode);
      if (transition && !transition.persisted && transition.afterLeave) {
        transition.afterLeave();
      }
      return;
    }
    const leavingNode = isFragment ? getTransitionRoot(vnode) : vnode;
    const performRemove = () => {
      if (isFragment) {
        if (hostParentNode(el)) {
          removeFragment(el, anchor);
        }
      } else {
        hostRemove(el);
      }
      if (transition && !transition.persisted && transition.afterLeave) {
        transition.afterLeave();
      }
    };
    if (leavingNode && leavingNode.shapeFlag & 1 && transition && !transition.persisted) {
      const { leave, delayLeave } = transition;
      const leavingEl = leavingNode.el;
      const performLeave = () => leave(leavingEl, performRemove);
      if (delayLeave) {
        delayLeave(leavingEl, performRemove, performLeave);
      } else {
        performLeave();
      }
    } else {
      performRemove();
    }
  };
  const removeFragment = (cur, end) => {
    let next;
    while (cur !== end) {
      next = hostNextSibling(cur);
      hostRemove(cur);
      cur = next;
    }
    hostRemove(end);
  };
  const unmountComponent = (instance, parentSuspense, doRemove) => {
    const { bum, scope, job, subTree, um, m, a } = instance;
    invalidateMount(m);
    invalidateMount(a);
    if (bum) {
      invokeArrayFns(bum);
    }
    scope.stop();
    if (job) {
      job.flags |= 8;
      unmount(subTree, instance, parentSuspense, doRemove);
    } else if (subTree) {
      subTree.transition = instance.vnode.transition;
      unmount(subTree, instance, parentSuspense, doRemove);
    }
    if (um) {
      queuePostRenderEffect(um, parentSuspense);
    }
    const markUnmounted = () => {
      instance.isUnmounted = true;
    };
    markUnmounted.flags = 16;
    queuePostRenderEffect(markUnmounted, parentSuspense);
  };
  const unmountChildren = (children, parentComponent, parentSuspense, doRemove = false, optimized = false, start = 0) => {
    for (let i = start; i < children.length; i++) {
      unmount(children[i], parentComponent, parentSuspense, doRemove, optimized);
    }
  };
  const getNextHostNode = (vnode) => {
    if (vnode.shapeFlag & 6) {
      return getNextHostNode(vnode.component.subTree);
    }
    if (vnode.shapeFlag & 128) {
      return vnode.suspense.next();
    }
    const el = hostNextSibling(vnode.anchor || vnode.el);
    const teleportEnd = el && el[TeleportEndKey];
    return teleportEnd ? hostNextSibling(teleportEnd) : el;
  };
  const render = (vnode, container, namespace) => {
    const minUid = vnode && container._vnode ? void 0 : vnode && vnode.component ? vnode.component.uid : getNextUid();
    flushOnAppMount(() => {
      if (vnode == null) {
        if (container._vnode) {
          unmount(container._vnode, null, null, true);
        }
      } else {
        patch(
          container._vnode || null,
          vnode,
          container,
          null,
          null,
          null,
          namespace
        );
      }
      container._vnode = vnode;
    }, minUid);
  };
  const internals = {
    p: patch,
    um: unmount,
    m: move,
    r: remove2,
    mt: mountComponent,
    mc: mountChildren,
    pc: patchChildren,
    pbc: patchBlockChildren,
    n: getNextHostNode,
    o: options
  };
  let hydrate;
  return {
    render,
    hydrate,
    createApp: createAppAPI(render)
  };
}
function resolveChildrenNamespace({ type, props }, currentNamespace) {
  return currentNamespace === "svg" && type === "foreignObject" || currentNamespace === "mathml" && type === "annotation-xml" && props && props.encoding && props.encoding.includes("html") ? void 0 : currentNamespace;
}
function toggleRecurse({ effect: effect2, job }, allowed) {
  if (allowed) {
    effect2.flags |= 32;
    job.flags |= 4;
  } else {
    effect2.flags &= -33;
    job.flags &= -5;
  }
}
function needTransition(parentSuspense, transition) {
  return (!parentSuspense || parentSuspense && !parentSuspense.pendingBranch) && transition && !transition.persisted;
}
function traverseStaticChildren(n1, n2, shallow = false) {
  const ch1 = n1.children;
  const ch2 = n2.children;
  if (isArray$1(ch1) && isArray$1(ch2)) {
    for (let i = 0; i < ch1.length; i++) {
      const c1 = ch1[i];
      let c2 = ch2[i];
      if (c2.shapeFlag & 1 && !c2.dynamicChildren) {
        if (c2.patchFlag <= 0 || c2.patchFlag === 32) {
          c2 = ch2[i] = cloneIfMounted(ch2[i]);
          c2.el = c1.el;
        }
        if (!shallow && c2.patchFlag !== -2)
          traverseStaticChildren(c1, c2);
      }
      if (c2.type === Text) {
        if (c2.patchFlag === -1) {
          c2 = ch2[i] = cloneIfMounted(c2);
        }
        c2.el = c1.el;
      }
      if (c2.type === Comment && !c2.el) {
        c2.el = c1.el;
      }
    }
  }
}
function getSequence(arr) {
  const p2 = arr.slice();
  const result = [0];
  let i, j, u, v, c;
  const len = arr.length;
  for (i = 0; i < len; i++) {
    const arrI = arr[i];
    if (arrI !== 0) {
      j = result[result.length - 1];
      if (arr[j] < arrI) {
        p2[i] = j;
        result.push(i);
        continue;
      }
      u = 0;
      v = result.length - 1;
      while (u < v) {
        c = u + v >> 1;
        if (arr[result[c]] < arrI) {
          u = c + 1;
        } else {
          v = c;
        }
      }
      if (arrI < arr[result[u]]) {
        if (u > 0) {
          p2[i] = result[u - 1];
        }
        result[u] = i;
      }
    }
  }
  u = result.length;
  v = result[u - 1];
  while (u-- > 0) {
    result[u] = v;
    v = p2[v];
  }
  return result;
}
function locateUnresolvedAsyncRoot(instance) {
  const subComponent = instance.subTree.component;
  if (subComponent) {
    if (subComponent.asyncDep && !subComponent.asyncResolved) {
      return subComponent;
    } else {
      return locateUnresolvedAsyncRoot(subComponent);
    }
  }
}
function invalidateMount(hooks) {
  if (hooks) {
    for (let i = 0; i < hooks.length; i++)
      hooks[i].flags |= 8;
  }
}
function resolveAsyncComponentPlaceholder(anchorVnode) {
  if (anchorVnode.placeholder) {
    return anchorVnode.placeholder;
  }
  const instance = anchorVnode.component;
  if (instance) {
    return resolveAsyncComponentPlaceholder(instance.subTree);
  }
  const suspense = anchorVnode.suspense;
  if (suspense && suspense.activeBranch) {
    return resolveAsyncComponentPlaceholder(suspense.activeBranch);
  }
  return null;
}
const isSuspense = (type) => type.__isSuspense;
const deferredEnterKey = /* @__PURE__ */ Symbol("_deferredEnter");
function queueEffectWithSuspense(fn2, suspense) {
  if (suspense && suspense.pendingBranch) {
    if (isArray$1(fn2)) {
      suspense.effects.push(...fn2);
    } else {
      suspense.effects.push(fn2);
    }
  } else {
    queuePostFlushCb(fn2);
  }
}
const Fragment = /* @__PURE__ */ Symbol.for("v-fgt");
const Text = /* @__PURE__ */ Symbol.for("v-txt");
const Comment = /* @__PURE__ */ Symbol.for("v-cmt");
const Static = /* @__PURE__ */ Symbol.for("v-stc");
const blockStack = [];
let currentBlock = null;
function openBlock(disableTracking = false) {
  blockStack.push(currentBlock = disableTracking ? null : []);
}
function closeBlock() {
  blockStack.pop();
  currentBlock = blockStack[blockStack.length - 1] || null;
}
let isBlockTreeEnabled = 1;
function setBlockTracking(value, inVOnce = false) {
  isBlockTreeEnabled += value;
  if (value < 0 && currentBlock && inVOnce) {
    currentBlock.hasOnce = true;
  }
}
function setupBlock(vnode) {
  vnode.dynamicChildren = isBlockTreeEnabled > 0 ? currentBlock || EMPTY_ARR : null;
  closeBlock();
  if (isBlockTreeEnabled > 0 && currentBlock) {
    currentBlock.push(vnode);
  }
  return vnode;
}
function createElementBlock(type, props, children, patchFlag, dynamicProps, shapeFlag) {
  return setupBlock(
    createBaseVNode(
      type,
      props,
      children,
      patchFlag,
      dynamicProps,
      shapeFlag,
      true
    )
  );
}
function createBlock(type, props, children, patchFlag, dynamicProps) {
  return setupBlock(
    createVNode(
      type,
      props,
      children,
      patchFlag,
      dynamicProps,
      true
    )
  );
}
function isVNode(value) {
  return value ? value.__v_isVNode === true : false;
}
function isSameVNodeType(n1, n2) {
  return n1.type === n2.type && n1.key === n2.key;
}
const normalizeKey = ({ key }) => key != null ? key : null;
const normalizeRef = ({
  ref: ref3,
  ref_key,
  ref_for
}) => {
  if (typeof ref3 === "number") {
    ref3 = "" + ref3;
  }
  return ref3 != null ? isString$1(ref3) || /* @__PURE__ */ isRef(ref3) || isFunction$1(ref3) ? { i: currentRenderingInstance, r: ref3, k: ref_key, f: !!ref_for } : ref3 : null;
};
function createBaseVNode(type, props = null, children = null, patchFlag = 0, dynamicProps = null, shapeFlag = type === Fragment ? 0 : 1, isBlockNode = false, needFullChildrenNormalization = false) {
  const vnode = {
    __v_isVNode: true,
    __v_skip: true,
    type,
    props,
    key: props && normalizeKey(props),
    ref: props && normalizeRef(props),
    scopeId: currentScopeId,
    slotScopeIds: null,
    children,
    component: null,
    suspense: null,
    ssContent: null,
    ssFallback: null,
    dirs: null,
    transition: null,
    el: null,
    anchor: null,
    target: null,
    targetStart: null,
    targetAnchor: null,
    staticCount: 0,
    shapeFlag,
    patchFlag,
    dynamicProps,
    dynamicChildren: null,
    appContext: null,
    ctx: currentRenderingInstance
  };
  if (needFullChildrenNormalization) {
    normalizeChildren(vnode, children);
    if (shapeFlag & 128) {
      type.normalize(vnode);
    }
  } else if (children) {
    vnode.shapeFlag |= isString$1(children) ? 8 : 16;
  }
  if (isBlockTreeEnabled > 0 && // avoid a block node from tracking itself
  !isBlockNode && // has current parent block
  currentBlock && // presence of a patch flag indicates this node needs patching on updates.
  // component nodes also should always be patched, because even if the
  // component doesn't need to update, it needs to persist the instance on to
  // the next vnode so that it can be properly unmounted later.
  (vnode.patchFlag > 0 || shapeFlag & 6) && // the EVENTS flag is only for hydration and if it is the only flag, the
  // vnode should not be considered dynamic due to handler caching.
  vnode.patchFlag !== 32) {
    currentBlock.push(vnode);
  }
  return vnode;
}
const createVNode = _createVNode;
function _createVNode(type, props = null, children = null, patchFlag = 0, dynamicProps = null, isBlockNode = false) {
  if (!type || type === NULL_DYNAMIC_COMPONENT) {
    type = Comment;
  }
  if (isVNode(type)) {
    const cloned = cloneVNode(
      type,
      props,
      true
      /* mergeRef: true */
    );
    if (children) {
      normalizeChildren(cloned, children);
    }
    if (isBlockTreeEnabled > 0 && !isBlockNode && currentBlock) {
      if (cloned.shapeFlag & 6) {
        currentBlock[currentBlock.indexOf(type)] = cloned;
      } else {
        currentBlock.push(cloned);
      }
    }
    cloned.patchFlag = -2;
    return cloned;
  }
  if (isClassComponent(type)) {
    type = type.__vccOpts;
  }
  if (props) {
    props = guardReactiveProps(props);
    let { class: klass, style } = props;
    if (klass && !isString$1(klass)) {
      props.class = normalizeClass(klass);
    }
    if (isObject$1(style)) {
      if (/* @__PURE__ */ isProxy(style) && !isArray$1(style)) {
        style = extend({}, style);
      }
      props.style = normalizeStyle(style);
    }
  }
  const shapeFlag = isString$1(type) ? 1 : isSuspense(type) ? 128 : isTeleport(type) ? 64 : isObject$1(type) ? 4 : isFunction$1(type) ? 2 : 0;
  return createBaseVNode(
    type,
    props,
    children,
    patchFlag,
    dynamicProps,
    shapeFlag,
    isBlockNode,
    true
  );
}
function guardReactiveProps(props) {
  if (!props) return null;
  if (/* @__PURE__ */ isProxy(props)) return extend({}, props);
  return isInternalObject(props) ? extend({}, props[rawAttrsKey] || props) : props;
}
function cloneVNode(vnode, extraProps, mergeRef = false, cloneTransition = false) {
  const { props, ref: ref3, patchFlag, children, transition } = vnode;
  const mergedProps = extraProps ? mergeProps(props || {}, extraProps) : props;
  const cloned = {
    __v_isVNode: true,
    __v_skip: true,
    type: vnode.type,
    props: mergedProps,
    key: mergedProps && normalizeKey(mergedProps),
    ref: extraProps && extraProps.ref ? (
      // #2078 in the case of <component :is="vnode" ref="extra"/>
      // if the vnode itself already has a ref, cloneVNode will need to merge
      // the refs so the single vnode can be set on multiple refs
      mergeRef && ref3 ? isArray$1(ref3) ? ref3.concat(normalizeRef(extraProps)) : [ref3, normalizeRef(extraProps)] : normalizeRef(extraProps)
    ) : ref3,
    scopeId: vnode.scopeId,
    slotScopeIds: vnode.slotScopeIds,
    children,
    target: vnode.target,
    targetStart: vnode.targetStart,
    targetAnchor: vnode.targetAnchor,
    staticCount: vnode.staticCount,
    shapeFlag: vnode.shapeFlag,
    // if the vnode is cloned with extra props, we can no longer assume its
    // existing patch flag to be reliable and need to add the FULL_PROPS flag.
    // note: preserve flag for fragments since they use the flag for children
    // fast paths only.
    patchFlag: extraProps && vnode.type !== Fragment ? patchFlag === -1 ? 16 : patchFlag | 16 : patchFlag,
    dynamicProps: vnode.dynamicProps,
    dynamicChildren: vnode.dynamicChildren,
    appContext: vnode.appContext,
    dirs: vnode.dirs,
    transition,
    // These should technically only be non-null on mounted VNodes. However,
    // they *should* be copied for kept-alive vnodes. So we just always copy
    // them since them being non-null during a mount doesn't affect the logic as
    // they will simply be overwritten.
    component: vnode.component,
    suspense: vnode.suspense,
    ssContent: vnode.ssContent && cloneVNode(vnode.ssContent),
    ssFallback: vnode.ssFallback && cloneVNode(vnode.ssFallback),
    placeholder: vnode.placeholder,
    el: vnode.el,
    anchor: vnode.anchor,
    ctx: vnode.ctx,
    ce: vnode.ce,
    cacheIndex: vnode.cacheIndex
  };
  if (transition && cloneTransition) {
    setTransitionHooks(
      cloned,
      transition.clone(cloned)
    );
  }
  return cloned;
}
function createTextVNode(text = " ", flag = 0) {
  return createVNode(Text, null, text, flag);
}
function createCommentVNode(text = "", asBlock = false) {
  return asBlock ? (openBlock(), createBlock(Comment, null, text)) : createVNode(Comment, null, text);
}
function normalizeVNode(child) {
  if (child == null || typeof child === "boolean") {
    return createVNode(Comment);
  } else if (isArray$1(child)) {
    return createVNode(
      Fragment,
      null,
      // #3666, avoid reference pollution when reusing vnode
      child.slice()
    );
  } else if (isVNode(child)) {
    return cloneIfMounted(child);
  } else {
    return createVNode(Text, null, String(child));
  }
}
function cloneIfMounted(child) {
  return child.el === null && child.patchFlag !== -1 || child.memo ? child : cloneVNode(child);
}
function normalizeChildren(vnode, children) {
  let type = 0;
  const { shapeFlag } = vnode;
  if (children == null) {
    children = null;
  } else if (isArray$1(children)) {
    type = 16;
  } else if (typeof children === "object") {
    if (shapeFlag & (1 | 64)) {
      const slot = children.default;
      if (slot) {
        slot._c && (slot._d = false);
        normalizeChildren(vnode, slot());
        slot._c && (slot._d = true);
      }
      return;
    } else {
      type = 32;
      const slotFlag = children._;
      if (!slotFlag && !isInternalObject(children)) {
        children._ctx = currentRenderingInstance;
      } else if (slotFlag === 3 && currentRenderingInstance) {
        if (currentRenderingInstance.slots._ === 1) {
          children._ = 1;
        } else {
          children._ = 2;
          vnode.patchFlag |= 1024;
        }
      }
    }
  } else if (isFunction$1(children)) {
    if (shapeFlag & (1 | 64)) {
      normalizeChildren(vnode, { default: children });
      return;
    }
    children = { default: children, _ctx: currentRenderingInstance };
    type = 32;
  } else {
    children = String(children);
    if (shapeFlag & 64) {
      type = 16;
      children = [createTextVNode(children)];
    } else {
      type = 8;
    }
  }
  vnode.children = children;
  vnode.shapeFlag |= type;
}
function mergeProps(...args) {
  const ret = {};
  for (let i = 0; i < args.length; i++) {
    const toMerge = args[i];
    for (const key in toMerge) {
      if (key === "class") {
        if (ret.class !== toMerge.class) {
          ret.class = normalizeClass([ret.class, toMerge.class]);
        }
      } else if (key === "style") {
        ret.style = normalizeStyle([ret.style, toMerge.style]);
      } else if (isOn(key)) {
        const existing = ret[key];
        const incoming = toMerge[key];
        if (incoming && existing !== incoming && !(isArray$1(existing) && existing.includes(incoming))) {
          ret[key] = existing ? [].concat(existing, incoming) : incoming;
        } else if (incoming == null && existing == null && // mergeProps({ 'onUpdate:modelValue': undefined }) should not retain
        // the model listener.
        !isModelListener(key)) {
          ret[key] = incoming;
        }
      } else if (key !== "") {
        ret[key] = toMerge[key];
      }
    }
  }
  return ret;
}
function invokeVNodeHook(hook, instance, vnode, prevVNode = null) {
  callWithAsyncErrorHandling(hook, instance, 7, [
    vnode,
    prevVNode
  ]);
}
const emptyAppContext = /* @__PURE__ */ createAppContext();
let uid = 0;
function getNextUid() {
  return uid;
}
function createComponentInstance(vnode, parent, suspense) {
  const type = vnode.type;
  const appContext = (parent ? parent.appContext : vnode.appContext) || emptyAppContext;
  const instance = {
    uid: uid++,
    vnode,
    type,
    parent,
    appContext,
    root: null,
    // to be immediately set
    next: null,
    subTree: null,
    // will be set synchronously right after creation
    effect: null,
    update: null,
    // will be set synchronously right after creation
    job: null,
    scope: new EffectScope(
      true
      /* detached */
    ),
    render: null,
    proxy: null,
    exposed: null,
    exposeProxy: null,
    withProxy: null,
    provides: parent ? parent.provides : Object.create(appContext.provides),
    ids: parent ? parent.ids : ["", 0, 0],
    accessCache: null,
    renderCache: [],
    // local resolved assets
    components: null,
    directives: null,
    // resolved props and emits options
    propsOptions: normalizePropsOptions(type, appContext),
    emitsOptions: normalizeEmitsOptions(type, appContext),
    // emit
    emit: null,
    // to be set immediately
    emitted: null,
    // props default value
    propsDefaults: EMPTY_OBJ,
    // inheritAttrs
    inheritAttrs: type.inheritAttrs,
    // state
    ctx: EMPTY_OBJ,
    data: EMPTY_OBJ,
    props: EMPTY_OBJ,
    attrs: EMPTY_OBJ,
    slots: EMPTY_OBJ,
    refs: EMPTY_OBJ,
    setupState: EMPTY_OBJ,
    setupContext: null,
    // suspense related
    suspense,
    suspenseId: suspense ? suspense.pendingId : 0,
    asyncDep: null,
    asyncResolved: false,
    // lifecycle hooks
    // not using enums here because it results in computed properties
    isMounted: false,
    isUnmounted: false,
    isDeactivated: false,
    bc: null,
    c: null,
    bm: null,
    m: null,
    bu: null,
    u: null,
    um: null,
    bum: null,
    da: null,
    a: null,
    rtg: null,
    rtc: null,
    ec: null,
    sp: null
  };
  {
    instance.ctx = { _: instance };
  }
  instance.root = parent ? parent.root : instance;
  instance.emit = emit.bind(null, instance);
  if (vnode.ce) {
    vnode.ce(instance);
  }
  return instance;
}
let currentInstance = null;
const getCurrentInstance = () => currentInstance || currentRenderingInstance;
let internalSetCurrentInstance;
let setInSSRSetupState;
{
  const g = getGlobalThis();
  const registerGlobalSetter = (key, setter) => {
    let setters;
    if (!(setters = g[key])) setters = g[key] = [];
    setters.push(setter);
    return (v) => {
      if (setters.length > 1) setters.forEach((set) => set(v));
      else setters[0](v);
    };
  };
  internalSetCurrentInstance = registerGlobalSetter(
    `__VUE_INSTANCE_SETTERS__`,
    (v) => currentInstance = v
  );
  setInSSRSetupState = registerGlobalSetter(
    `__VUE_SSR_SETTERS__`,
    (v) => isInSSRComponentSetup = v
  );
}
const setCurrentInstance = (instance) => {
  const prev = currentInstance;
  internalSetCurrentInstance(instance);
  instance.scope.on();
  return () => {
    instance.scope.off();
    internalSetCurrentInstance(prev);
  };
};
const unsetCurrentInstance = () => {
  currentInstance && currentInstance.scope.off();
  internalSetCurrentInstance(null);
};
function isStatefulComponent(instance) {
  return instance.vnode.shapeFlag & 4;
}
let isInSSRComponentSetup = false;
function setupComponent(instance, isSSR = false, optimized = false) {
  isSSR && setInSSRSetupState(isSSR);
  const { props, children } = instance.vnode;
  const isStateful = isStatefulComponent(instance);
  initProps(instance, props, isStateful, isSSR);
  initSlots(instance, children, optimized || isSSR);
  const setupResult = isStateful ? setupStatefulComponent(instance, isSSR) : void 0;
  isSSR && setInSSRSetupState(false);
  return setupResult;
}
function setupStatefulComponent(instance, isSSR) {
  const Component = instance.type;
  instance.accessCache = /* @__PURE__ */ Object.create(null);
  instance.proxy = new Proxy(instance.ctx, PublicInstanceProxyHandlers);
  const { setup } = Component;
  if (setup) {
    pauseTracking();
    const setupContext = instance.setupContext = setup.length > 1 ? createSetupContext(instance) : null;
    const reset = setCurrentInstance(instance);
    const setupResult = callWithErrorHandling(
      setup,
      instance,
      0,
      [
        instance.props,
        setupContext
      ]
    );
    const isAsyncSetup = isPromise(setupResult);
    resetTracking();
    reset();
    if ((isAsyncSetup || instance.sp) && !isAsyncWrapper(instance)) {
      markAsyncBoundary(instance);
    }
    if (isAsyncSetup) {
      setupResult.then(unsetCurrentInstance, unsetCurrentInstance);
      if (isSSR) {
        return setupResult.then((resolvedResult) => {
          setInSSRSetupState(true);
          try {
            handleSetupResult(instance, resolvedResult, isSSR);
          } finally {
            setInSSRSetupState(false);
          }
        }).catch((e) => {
          handleError(e, instance, 0, void 0, true);
          instance.ssrRender = (_, push) => push("<!---->");
        });
      } else {
        instance.asyncDep = setupResult;
      }
    } else {
      handleSetupResult(instance, setupResult);
    }
  } else {
    finishComponentSetup(instance);
  }
}
function handleSetupResult(instance, setupResult, isSSR) {
  if (isFunction$1(setupResult)) {
    if (instance.type.__ssrInlineRender) {
      instance.ssrRender = setupResult;
    } else {
      instance.render = setupResult;
    }
  } else if (isObject$1(setupResult)) {
    instance.setupState = proxyRefs(setupResult);
  } else ;
  finishComponentSetup(instance);
}
function finishComponentSetup(instance, isSSR, skipOptions) {
  const Component = instance.type;
  if (!instance.render) {
    instance.render = Component.render || NOOP;
  }
  {
    const reset = setCurrentInstance(instance);
    pauseTracking();
    try {
      applyOptions(instance);
    } finally {
      resetTracking();
      reset();
    }
  }
}
const rawAttrsKey = /* @__PURE__ */ Symbol();
const attrsProxyHandlers = {
  get(target, key) {
    track(target, "get", "");
    return key === rawAttrsKey ? target : target[key];
  }
};
function createSetupContext(instance) {
  const expose = (exposed) => {
    instance.exposed = exposed || {};
  };
  {
    return {
      attrs: new Proxy(instance.attrs, attrsProxyHandlers),
      slots: instance.slots,
      emit: instance.emit,
      expose
    };
  }
}
function getComponentPublicInstance(instance) {
  if (instance.exposed) {
    return instance.exposeProxy || (instance.exposeProxy = new Proxy(proxyRefs(markRaw(instance.exposed)), {
      get(target, key) {
        if (key in target) {
          return target[key];
        } else if (key in publicPropertiesMap) {
          return publicPropertiesMap[key](instance);
        }
      },
      has(target, key) {
        return key in target || key in publicPropertiesMap;
      }
    }));
  } else {
    return instance.proxy;
  }
}
const classifyRE = /(?:^|[-_])\w/g;
const classify = (str) => str.replace(classifyRE, (c) => c.toUpperCase()).replace(/[-_]/g, "");
function getComponentName(Component, includeInferred = true) {
  return isFunction$1(Component) ? Component.displayName || Component.name : Component.name || includeInferred && Component.__name;
}
function formatComponentName(instance, Component, isRoot = false) {
  let name = getComponentName(Component);
  if (!name && Component.__file) {
    const match = Component.__file.match(/([^/\\]+)\.\w+$/);
    if (match) {
      name = match[1];
    }
  }
  if (!name && instance) {
    const inferFromRegistry = (registry) => {
      for (const key in registry) {
        if (registry[key] === Component) {
          return key;
        }
      }
    };
    name = inferFromRegistry(instance.components) || instance.parent && inferFromRegistry(
      instance.parent.type.components
    ) || inferFromRegistry(instance.appContext.components);
  }
  return name ? classify(name) : isRoot ? `App` : `Anonymous`;
}
function isClassComponent(value) {
  return isFunction$1(value) && "__vccOpts" in value;
}
const computed = (getterOrOptions, debugOptions) => {
  const c = /* @__PURE__ */ computed$1(getterOrOptions, debugOptions, isInSSRComponentSetup);
  return c;
};
function h(type, propsOrChildren, children) {
  try {
    setBlockTracking(-1);
    const l = arguments.length;
    if (l === 2) {
      if (isObject$1(propsOrChildren) && !isArray$1(propsOrChildren)) {
        if (isVNode(propsOrChildren)) {
          return createVNode(type, null, [propsOrChildren]);
        }
        return createVNode(type, propsOrChildren);
      } else {
        return createVNode(type, null, propsOrChildren);
      }
    } else {
      if (l > 3) {
        children = Array.prototype.slice.call(arguments, 2);
      } else if (l === 3 && isVNode(children)) {
        children = [children];
      }
      return createVNode(type, propsOrChildren, children);
    }
  } finally {
    setBlockTracking(1);
  }
}
const version = "3.5.47";
const warn = NOOP;
let policy = void 0;
const tt$1 = typeof window !== "undefined" && window.trustedTypes;
if (tt$1) {
  try {
    policy = /* @__PURE__ */ tt$1.createPolicy("vue", {
      createHTML: (val) => val
    });
  } catch (e) {
  }
}
const unsafeToTrustedHTML = policy ? (val) => policy.createHTML(val) : (val) => val;
const svgNS = "http://www.w3.org/2000/svg";
const mathmlNS = "http://www.w3.org/1998/Math/MathML";
const doc = typeof document !== "undefined" ? document : null;
const templateContainer = doc && /* @__PURE__ */ doc.createElement("template");
const nodeOps = {
  insert: (child, parent, anchor) => {
    parent.insertBefore(child, anchor || null);
  },
  remove: (child) => {
    const parent = child.parentNode;
    if (parent) {
      parent.removeChild(child);
    }
  },
  createElement: (tag, namespace, is, props) => {
    const el = namespace === "svg" ? doc.createElementNS(svgNS, tag) : namespace === "mathml" ? doc.createElementNS(mathmlNS, tag) : is ? doc.createElement(tag, { is }) : doc.createElement(tag);
    if (tag === "select" && props && props.multiple != null) {
      el.setAttribute("multiple", props.multiple);
    }
    return el;
  },
  createText: (text) => doc.createTextNode(text),
  createComment: (text) => doc.createComment(text),
  setText: (node, text) => {
    node.nodeValue = text;
  },
  setElementText: (el, text) => {
    el.textContent = text;
  },
  parentNode: (node) => node.parentNode,
  nextSibling: (node) => node.nextSibling,
  querySelector: (selector) => doc.querySelector(selector),
  setScopeId(el, id) {
    el.setAttribute(id, "");
  },
  // __UNSAFE__
  // Reason: innerHTML.
  // Static content here can only come from compiled templates.
  // As long as the user only uses trusted templates, this is safe.
  insertStaticContent(content, parent, anchor, namespace, start, end) {
    const before = anchor ? anchor.previousSibling : parent.lastChild;
    if (start && (start === end || start.nextSibling)) {
      while (true) {
        parent.insertBefore(start.cloneNode(true), anchor);
        if (start === end || !(start = start.nextSibling)) break;
      }
    } else {
      templateContainer.innerHTML = unsafeToTrustedHTML(
        namespace === "svg" ? `<svg>${content}</svg>` : namespace === "mathml" ? `<math>${content}</math>` : content
      );
      const template = templateContainer.content;
      if (namespace === "svg" || namespace === "mathml") {
        const wrapper = template.firstChild;
        while (wrapper.firstChild) {
          template.appendChild(wrapper.firstChild);
        }
        template.removeChild(wrapper);
      }
      parent.insertBefore(template, anchor);
    }
    return [
      // first
      before ? before.nextSibling : parent.firstChild,
      // last
      anchor ? anchor.previousSibling : parent.lastChild
    ];
  }
};
const TRANSITION = "transition";
const ANIMATION = "animation";
const vtcKey = /* @__PURE__ */ Symbol("_vtc");
const DOMTransitionPropsValidators = {
  name: String,
  type: String,
  css: {
    type: Boolean,
    default: true
  },
  duration: [String, Number, Object],
  enterFromClass: String,
  enterActiveClass: String,
  enterToClass: String,
  appearFromClass: String,
  appearActiveClass: String,
  appearToClass: String,
  leaveFromClass: String,
  leaveActiveClass: String,
  leaveToClass: String
};
const TransitionPropsValidators = /* @__PURE__ */ extend(
  {},
  BaseTransitionPropsValidators,
  DOMTransitionPropsValidators
);
const decorate$1 = (t) => {
  t.displayName = "Transition";
  t.props = TransitionPropsValidators;
  return t;
};
const Transition = /* @__PURE__ */ decorate$1(
  (props, { slots }) => h(BaseTransition, resolveTransitionProps(props), slots)
);
const callHook = (hook, args = []) => {
  if (isArray$1(hook)) {
    hook.forEach((h2) => h2(...args));
  } else if (hook) {
    hook(...args);
  }
};
const hasExplicitCallback = (hook) => {
  return hook ? isArray$1(hook) ? hook.some((h2) => h2.length > 1) : hook.length > 1 : false;
};
function resolveTransitionProps(rawProps) {
  const baseProps = {};
  for (const key in rawProps) {
    if (!(key in DOMTransitionPropsValidators)) {
      baseProps[key] = rawProps[key];
    }
  }
  if (rawProps.css === false) {
    return baseProps;
  }
  const {
    name = "v",
    type,
    duration,
    enterFromClass = `${name}-enter-from`,
    enterActiveClass = `${name}-enter-active`,
    enterToClass = `${name}-enter-to`,
    appearFromClass = enterFromClass,
    appearActiveClass = enterActiveClass,
    appearToClass = enterToClass,
    leaveFromClass = `${name}-leave-from`,
    leaveActiveClass = `${name}-leave-active`,
    leaveToClass = `${name}-leave-to`
  } = rawProps;
  const durations = normalizeDuration(duration);
  const enterDuration = durations && durations[0];
  const leaveDuration = durations && durations[1];
  const {
    onBeforeEnter,
    onEnter,
    onEnterCancelled,
    onLeave,
    onLeaveCancelled,
    onBeforeAppear = onBeforeEnter,
    onAppear = onEnter,
    onAppearCancelled = onEnterCancelled
  } = baseProps;
  const finishEnter = (el, isAppear, done, isCancelled) => {
    el._enterResolve = void 0;
    el._enterCancelled = isCancelled;
    removeTransitionClass(el, isAppear ? appearToClass : enterToClass);
    removeTransitionClass(el, isAppear ? appearActiveClass : enterActiveClass);
    done && done();
  };
  const finishLeave = (el, done) => {
    el._leaveResolve = void 0;
    el._isLeaving = false;
    removeTransitionClass(el, leaveFromClass);
    removeTransitionClass(el, leaveToClass);
    removeTransitionClass(el, leaveActiveClass);
    done && done();
  };
  const makeEnterHook = (isAppear) => {
    return (el, done) => {
      const hook = isAppear ? onAppear : onEnter;
      const resolve2 = () => {
        if (el._enterResolve === resolve2) {
          finishEnter(el, isAppear, done);
        }
      };
      el._enterResolve = resolve2;
      callHook(hook, [el, resolve2]);
      nextFrame(() => {
        removeTransitionClass(el, isAppear ? appearFromClass : enterFromClass);
        if (el._enterResolve !== resolve2) {
          return;
        }
        addTransitionClass(el, isAppear ? appearToClass : enterToClass);
        if (!hasExplicitCallback(hook)) {
          whenTransitionEnds(el, type, enterDuration, resolve2);
        }
      });
    };
  };
  return extend(baseProps, {
    onBeforeEnter(el) {
      callHook(onBeforeEnter, [el]);
      addTransitionClass(el, enterFromClass);
      addTransitionClass(el, enterActiveClass);
    },
    onBeforeAppear(el) {
      callHook(onBeforeAppear, [el]);
      addTransitionClass(el, appearFromClass);
      addTransitionClass(el, appearActiveClass);
    },
    onEnter: makeEnterHook(false),
    onAppear: makeEnterHook(true),
    onLeave(el, done) {
      el._isLeaving = true;
      const resolve2 = () => {
        if (el._leaveResolve === resolve2) {
          finishLeave(el, done);
        }
      };
      el._leaveResolve = resolve2;
      addTransitionClass(el, leaveFromClass);
      if (!el._enterCancelled) {
        forceReflow(el);
        addTransitionClass(el, leaveActiveClass);
      } else {
        addTransitionClass(el, leaveActiveClass);
        forceReflow(el);
      }
      nextFrame(() => {
        if (el._leaveResolve !== resolve2) {
          return;
        }
        removeTransitionClass(el, leaveFromClass);
        addTransitionClass(el, leaveToClass);
        if (!hasExplicitCallback(onLeave)) {
          whenTransitionEnds(el, type, leaveDuration, resolve2);
        }
      });
      callHook(onLeave, [el, resolve2]);
    },
    onEnterCancelled(el) {
      finishEnter(el, false, void 0, true);
      callHook(onEnterCancelled, [el]);
    },
    onAppearCancelled(el) {
      finishEnter(el, true, void 0, true);
      callHook(onAppearCancelled, [el]);
    },
    onLeaveCancelled(el) {
      finishLeave(el);
      callHook(onLeaveCancelled, [el]);
    }
  });
}
function normalizeDuration(duration) {
  if (duration == null) {
    return null;
  } else if (isObject$1(duration)) {
    return [NumberOf(duration.enter), NumberOf(duration.leave)];
  } else {
    const n = NumberOf(duration);
    return [n, n];
  }
}
function NumberOf(val) {
  const res = toNumber$1(val);
  return res;
}
function addTransitionClass(el, cls) {
  cls.split(/\s+/).forEach((c) => c && el.classList.add(c));
  (el[vtcKey] || (el[vtcKey] = /* @__PURE__ */ new Set())).add(cls);
}
function removeTransitionClass(el, cls) {
  cls.split(/\s+/).forEach((c) => c && el.classList.remove(c));
  const _vtc = el[vtcKey];
  if (_vtc) {
    _vtc.delete(cls);
    if (!_vtc.size) {
      el[vtcKey] = void 0;
    }
  }
}
function nextFrame(cb) {
  requestAnimationFrame(() => {
    requestAnimationFrame(cb);
  });
}
let endId = 0;
function whenTransitionEnds(el, expectedType, explicitTimeout, resolve2) {
  const id = el._endId = ++endId;
  const resolveIfNotStale = () => {
    if (id === el._endId) {
      resolve2();
    }
  };
  if (explicitTimeout != null) {
    return setTimeout(resolveIfNotStale, explicitTimeout);
  }
  const { type, timeout, propCount } = getTransitionInfo(el, expectedType);
  if (!type) {
    return resolve2();
  }
  const endEvent = type + "end";
  let ended = 0;
  const end = () => {
    el.removeEventListener(endEvent, onEnd);
    resolveIfNotStale();
  };
  const onEnd = (e) => {
    if (e.target === el && ++ended >= propCount) {
      end();
    }
  };
  setTimeout(() => {
    if (ended < propCount) {
      end();
    }
  }, timeout + 1);
  el.addEventListener(endEvent, onEnd);
}
function getTransitionInfo(el, expectedType) {
  const styles = window.getComputedStyle(el);
  const getStyleProperties = (key) => (styles[key] || "").split(", ");
  const transitionDelays = getStyleProperties(`${TRANSITION}Delay`);
  const transitionDurations = getStyleProperties(`${TRANSITION}Duration`);
  const transitionTimeout = getTimeout(transitionDelays, transitionDurations);
  const animationDelays = getStyleProperties(`${ANIMATION}Delay`);
  const animationDurations = getStyleProperties(`${ANIMATION}Duration`);
  const animationTimeout = getTimeout(animationDelays, animationDurations);
  let type = null;
  let timeout = 0;
  let propCount = 0;
  if (expectedType === TRANSITION) {
    if (transitionTimeout > 0) {
      type = TRANSITION;
      timeout = transitionTimeout;
      propCount = transitionDurations.length;
    }
  } else if (expectedType === ANIMATION) {
    if (animationTimeout > 0) {
      type = ANIMATION;
      timeout = animationTimeout;
      propCount = animationDurations.length;
    }
  } else {
    timeout = Math.max(transitionTimeout, animationTimeout);
    type = timeout > 0 ? transitionTimeout > animationTimeout ? TRANSITION : ANIMATION : null;
    propCount = type ? type === TRANSITION ? transitionDurations.length : animationDurations.length : 0;
  }
  const hasTransform = type === TRANSITION && /\b(?:transform|all)(?:,|$)/.test(
    getStyleProperties(`${TRANSITION}Property`).toString()
  );
  return {
    type,
    timeout,
    propCount,
    hasTransform
  };
}
function getTimeout(delays, durations) {
  while (delays.length < durations.length) {
    delays = delays.concat(delays);
  }
  return Math.max(...durations.map((d, i) => toMs(d) + toMs(delays[i])));
}
function toMs(s) {
  if (s === "auto") return 0;
  return Number(s.slice(0, -1).replace(",", ".")) * 1e3;
}
function forceReflow(el) {
  const targetDocument = el ? el.ownerDocument : document;
  return targetDocument.body.offsetHeight;
}
function patchClass(el, value, isSVG) {
  const transitionClasses = el[vtcKey];
  if (transitionClasses) {
    value = (value ? [value, ...transitionClasses] : [...transitionClasses]).join(" ");
  }
  if (value == null) {
    el.removeAttribute("class");
  } else if (isSVG) {
    el.setAttribute("class", value);
  } else {
    el.className = value;
  }
}
const vShowOriginalDisplay = /* @__PURE__ */ Symbol("_vod");
const vShowHidden = /* @__PURE__ */ Symbol("_vsh");
const vShow = {
  // used for prop mismatch check during hydration
  name: "show",
  beforeMount(el, { value }, { transition }) {
    el[vShowOriginalDisplay] = el.style.display === "none" ? "" : el.style.display;
    if (transition && value) {
      transition.beforeEnter(el);
    } else {
      setDisplay(el, value);
    }
  },
  mounted(el, { value }, { transition }) {
    if (transition && value) {
      transition.enter(el);
    }
  },
  updated(el, { value, oldValue }, { transition }) {
    if (!value === !oldValue) return;
    if (transition) {
      if (value) {
        transition.beforeEnter(el);
        setDisplay(el, true);
        transition.enter(el);
      } else {
        transition.leave(el, () => {
          setDisplay(el, false);
        });
      }
    } else {
      setDisplay(el, value);
    }
  },
  beforeUnmount(el, { value }) {
    setDisplay(el, value);
  }
};
function setDisplay(el, value) {
  el.style.display = value ? el[vShowOriginalDisplay] : "none";
  el[vShowHidden] = !value;
}
const CSS_VAR_TEXT = /* @__PURE__ */ Symbol("");
const displayRE = /(?:^|;)\s*display\s*:/;
function patchStyle(el, prev, next) {
  const style = el.style;
  const isCssString = isString$1(next);
  let hasControlledDisplay = false;
  if (next && !isCssString) {
    if (prev) {
      if (!isString$1(prev)) {
        for (const key in prev) {
          if (next[key] == null) {
            setStyle(style, key, "");
          }
        }
      } else {
        for (const prevStyle of prev.split(";")) {
          const key = prevStyle.slice(0, prevStyle.indexOf(":")).trim();
          if (next[key] == null) {
            setStyle(style, key, "");
          }
        }
      }
    }
    for (const key in next) {
      if (key === "display") {
        hasControlledDisplay = true;
      }
      const value = next[key];
      if (value != null) {
        if (!shouldPreserveTextareaResizeStyle(
          el,
          key,
          !isString$1(prev) && prev ? prev[key] : void 0,
          value
        )) {
          setStyle(style, key, value);
        }
      } else {
        setStyle(style, key, "");
      }
    }
  } else {
    if (isCssString) {
      if (prev !== next) {
        const cssVarText = style[CSS_VAR_TEXT];
        if (cssVarText) {
          next += ";" + cssVarText;
        }
        style.cssText = next;
        hasControlledDisplay = displayRE.test(next);
      }
    } else if (prev) {
      el.removeAttribute("style");
    }
  }
  if (vShowOriginalDisplay in el) {
    if (!isCssString || prev !== next) {
      el[vShowOriginalDisplay] = hasControlledDisplay ? style.display : "";
    }
    if (el[vShowHidden]) {
      style.display = "none";
    }
  }
}
const importantRE = /\s*!important$/;
function setStyle(style, name, val) {
  if (isArray$1(val)) {
    val.forEach((v) => setStyle(style, name, v));
  } else {
    if (val == null) val = "";
    if (name.startsWith("--")) {
      if (importantRE.test(val)) {
        style.setProperty(name, val.replace(importantRE, ""), "important");
      } else {
        style.setProperty(name, val);
      }
    } else {
      const prefixed = autoPrefix(style, name);
      if (importantRE.test(val)) {
        style.setProperty(
          hyphenate(prefixed),
          val.replace(importantRE, ""),
          "important"
        );
      } else {
        style[prefixed] = val;
      }
    }
  }
}
const prefixes = ["Webkit", "Moz", "ms"];
const prefixCache = {};
function autoPrefix(style, rawName) {
  const cached = prefixCache[rawName];
  if (cached) {
    return cached;
  }
  let name = camelize(rawName);
  if (name !== "filter" && name in style) {
    return prefixCache[rawName] = name;
  }
  name = capitalize(name);
  for (let i = 0; i < prefixes.length; i++) {
    const prefixed = prefixes[i] + name;
    if (prefixed in style) {
      return prefixCache[rawName] = prefixed;
    }
  }
  return rawName;
}
function shouldPreserveTextareaResizeStyle(el, key, prev, next) {
  return el.tagName === "TEXTAREA" && (key === "width" || key === "height") && isString$1(next) && prev === next;
}
const xlinkNS = "http://www.w3.org/1999/xlink";
function patchAttr(el, key, value, isSVG, instance, isBoolean2 = isSpecialBooleanAttr(key)) {
  if (isSVG && key.startsWith("xlink:")) {
    if (value == null) {
      el.removeAttributeNS(xlinkNS, key.slice(6, key.length));
    } else {
      el.setAttributeNS(xlinkNS, key, value);
    }
  } else {
    if (value == null || isBoolean2 && !includeBooleanAttr(value)) {
      el.removeAttribute(key);
    } else {
      el.setAttribute(
        key,
        isBoolean2 ? "" : isSymbol$1(value) ? String(value) : value
      );
    }
  }
}
function patchDOMProp(el, key, value, parentComponent, attrName) {
  if (key === "innerHTML" || key === "textContent") {
    if (value != null) {
      el[key] = key === "innerHTML" ? unsafeToTrustedHTML(value) : value;
    }
    return;
  }
  const tag = el.tagName;
  if (key === "value" && tag !== "PROGRESS" && // custom elements may use _value internally
  !tag.includes("-")) {
    const oldValue = tag === "OPTION" ? el.getAttribute("value") || "" : el.value;
    const newValue = value == null ? (
      // #11647: value should be set as empty string for null and undefined,
      // but <input type="checkbox"> should be set as 'on'.
      el.type === "checkbox" ? "on" : ""
    ) : String(value);
    if (oldValue !== newValue || !("_value" in el)) {
      el.value = newValue;
    }
    if (value == null) {
      el.removeAttribute(key);
    }
    el._value = value;
    return;
  }
  let needRemove = false;
  if (value === "" || value == null) {
    const type = typeof el[key];
    if (type === "boolean") {
      value = includeBooleanAttr(value);
    } else if (value == null && type === "string") {
      value = "";
      needRemove = true;
    } else if (type === "number") {
      value = 0;
      needRemove = true;
    }
  }
  try {
    el[key] = value;
  } catch (e) {
  }
  needRemove && el.removeAttribute(attrName || key);
}
function addEventListener(el, event, handler, options) {
  el.addEventListener(event, handler, options);
}
function removeEventListener(el, event, handler, options) {
  el.removeEventListener(event, handler, options);
}
const veiKey = /* @__PURE__ */ Symbol("_vei");
function patchEvent(el, rawName, prevValue, nextValue, instance = null) {
  const invokers = el[veiKey] || (el[veiKey] = {});
  const existingInvoker = invokers[rawName];
  if (nextValue && existingInvoker) {
    existingInvoker.value = nextValue;
  } else {
    const [name, options] = parseName(rawName);
    if (nextValue) {
      const invoker = invokers[rawName] = createInvoker(
        nextValue,
        instance
      );
      addEventListener(el, name, invoker, options);
    } else if (existingInvoker) {
      removeEventListener(el, name, existingInvoker, options);
      invokers[rawName] = void 0;
    }
  }
}
const optionsModifierRE = /(Once|Passive|Capture)$/;
const optionsModifierEventRE = /^on:?(?:Once|Passive|Capture)$/;
function parseName(name) {
  let options;
  let m;
  while ((m = name.match(optionsModifierRE)) && !optionsModifierEventRE.test(name)) {
    if (!options) options = {};
    name = name.slice(0, name.length - m[1].length);
    options[m[1].toLowerCase()] = true;
  }
  const event = name[2] === ":" ? name.slice(3) : hyphenate(name.slice(2));
  return [event, options];
}
let cachedNow = 0;
const p = /* @__PURE__ */ Promise.resolve();
const getNow = () => cachedNow || (p.then(() => cachedNow = 0), cachedNow = Date.now());
function createInvoker(initialValue, instance) {
  const invoker = (e) => {
    if (!e._vts) {
      e._vts = Date.now();
    } else if (e._vts <= invoker.attached) {
      return;
    }
    const value = invoker.value;
    if (isArray$1(value)) {
      const originalStop = e.stopImmediatePropagation;
      e.stopImmediatePropagation = () => {
        originalStop.call(e);
        e._stopped = true;
      };
      const handlers = value.slice();
      const args = [e];
      for (let i = 0; i < handlers.length; i++) {
        if (e._stopped) {
          break;
        }
        const handler = handlers[i];
        if (handler) {
          callWithAsyncErrorHandling(
            handler,
            instance,
            5,
            args
          );
        }
      }
    } else {
      callWithAsyncErrorHandling(
        value,
        instance,
        5,
        [e]
      );
    }
  };
  invoker.value = initialValue;
  invoker.attached = getNow();
  return invoker;
}
const isNativeOn = (key) => key.charCodeAt(0) === 111 && key.charCodeAt(1) === 110 && // lowercase letter
key.charCodeAt(2) > 96 && key.charCodeAt(2) < 123;
const patchProp = (el, key, prevValue, nextValue, namespace, parentComponent) => {
  const isSVG = namespace === "svg";
  if (key === "class") {
    patchClass(el, nextValue, isSVG);
  } else if (key === "style") {
    patchStyle(el, prevValue, nextValue);
  } else if (isOn(key)) {
    if (!isModelListener(key)) {
      patchEvent(el, key, prevValue, nextValue, parentComponent);
    }
  } else if (key[0] === "." ? (key = key.slice(1), true) : key[0] === "^" ? (key = key.slice(1), false) : shouldSetAsProp(el, key, nextValue, isSVG)) {
    patchDOMProp(el, key, nextValue);
    if (!el.tagName.includes("-") && (key === "value" || key === "checked" || key === "selected")) {
      patchAttr(el, key, nextValue, isSVG, parentComponent, key !== "value");
    }
  } else if (
    // #11081 force set props for possible async custom element
    el._isVueCE && // #12408 check if it's declared prop or it's async custom element
    (shouldSetAsPropForVueCE(el, key) || // @ts-expect-error _def is private
    el._def.__asyncLoader && (/[A-Z]/.test(key) || !isString$1(nextValue)))
  ) {
    patchDOMProp(el, camelize(key), nextValue, parentComponent, key);
  } else {
    if (key === "true-value") {
      el._trueValue = nextValue;
    } else if (key === "false-value") {
      el._falseValue = nextValue;
    }
    patchAttr(el, key, nextValue, isSVG);
  }
};
function shouldSetAsProp(el, key, value, isSVG) {
  if (isSVG) {
    if (key === "innerHTML" || key === "textContent") {
      return true;
    }
    if (key in el && isNativeOn(key) && isFunction$1(value)) {
      return true;
    }
    return false;
  }
  if (key === "spellcheck" || key === "draggable" || key === "translate" || key === "autocorrect") {
    return false;
  }
  if (key === "sandbox" && el.tagName === "IFRAME") {
    return false;
  }
  if (key === "form") {
    return false;
  }
  if (key === "list" && el.tagName === "INPUT") {
    return false;
  }
  if (key === "type" && el.tagName === "TEXTAREA") {
    return false;
  }
  if (key === "width" || key === "height") {
    const tag = el.tagName;
    if (tag === "IMG" || tag === "VIDEO" || tag === "CANVAS" || tag === "SOURCE") {
      return false;
    }
  }
  if (isNativeOn(key) && isString$1(value)) {
    return false;
  }
  return key in el;
}
function shouldSetAsPropForVueCE(el, key) {
  const props = (
    // @ts-expect-error _def is private
    el._def.props
  );
  if (!props) {
    return false;
  }
  const camelKey = camelize(key);
  return Array.isArray(props) ? props.some((prop) => camelize(prop) === camelKey) : Object.keys(props).some((prop) => camelize(prop) === camelKey);
}
const getModelAssigner = (vnode) => {
  const fn2 = vnode.props["onUpdate:modelValue"] || false;
  return isArray$1(fn2) ? (value) => invokeArrayFns(fn2, value) : fn2;
};
function onCompositionStart(e) {
  e.target.composing = true;
}
function onCompositionEnd(e) {
  const target = e.target;
  if (target.composing) {
    target.composing = false;
    target.dispatchEvent(new Event("input"));
  }
}
const assignKey = /* @__PURE__ */ Symbol("_assign");
const initialValueKey = /* @__PURE__ */ Symbol("_initialValue");
function castValue(value, trim, number) {
  if (trim) value = value.trim();
  if (number) value = looseToNumber$1(value);
  return value;
}
const vModelText = {
  created(el, { modifiers: { lazy, trim, number } }, vnode) {
    if (el.parentNode) {
      if (el.type === "text") {
        el[initialValueKey] = el.defaultValue.replace(/[\r\n]/g, "");
      } else if (el.type === "textarea") {
        el[initialValueKey] = el.defaultValue.replace(/\r\n?/g, "\n");
      }
    }
    el[assignKey] = getModelAssigner(vnode);
    const castToNumber = number || vnode.props && vnode.props.type === "number";
    addEventListener(el, lazy ? "change" : "input", (e) => {
      if (e.target.composing) return;
      el[assignKey](castValue(el.value, trim, castToNumber));
    });
    if (trim || castToNumber) {
      addEventListener(el, "change", () => {
        el.value = castValue(el.value, trim, castToNumber);
      });
    }
    if (!lazy) {
      addEventListener(el, "compositionstart", onCompositionStart);
      addEventListener(el, "compositionend", onCompositionEnd);
      addEventListener(el, "change", onCompositionEnd);
    }
  },
  // set value on mounted so it's after min/max for type="range"
  mounted(el, { value, modifiers: { trim, number } }) {
    const newValue = value == null ? "" : value;
    const initialValue = el[initialValueKey];
    delete el[initialValueKey];
    if (initialValue !== void 0 && (el.type === "text" || el.type === "textarea") && el.value !== initialValue) {
      el[assignKey](castValue(el.value, trim, number));
    } else {
      el.value = newValue;
    }
  },
  beforeUpdate(el, { value, oldValue, modifiers: { lazy, trim, number } }, vnode) {
    el[assignKey] = getModelAssigner(vnode);
    if (el.composing) return;
    const elValue = (number || el.type === "number") && !/^0\d/.test(el.value) ? looseToNumber$1(el.value) : el.value;
    const newValue = value == null ? "" : value;
    if (elValue === newValue) {
      return;
    }
    const rootNode = el.getRootNode();
    if ((rootNode instanceof Document || rootNode instanceof ShadowRoot) && rootNode.activeElement === el && el.type !== "range") {
      if (lazy && value === oldValue) {
        return;
      }
      if (trim && el.value.trim() === newValue) {
        return;
      }
    }
    el.value = newValue;
  }
};
const vModelCheckbox = {
  // #4096 array checkboxes need to be deep traversed
  deep: true,
  created(el, _, vnode) {
    el[assignKey] = getModelAssigner(vnode);
    addEventListener(el, "change", () => {
      const modelValue = el._modelValue;
      const elementValue = getValue$1(el);
      const checked = el.checked;
      const assign = el[assignKey];
      if (isArray$1(modelValue)) {
        const index = looseIndexOf(modelValue, elementValue);
        const found = index !== -1;
        if (checked && !found) {
          assign(modelValue.concat(elementValue));
        } else if (!checked && found) {
          const filtered = [...modelValue];
          filtered.splice(index, 1);
          assign(filtered);
        }
      } else if (isSet(modelValue)) {
        const cloned = new Set(modelValue);
        if (checked) {
          cloned.add(elementValue);
        } else {
          cloned.delete(elementValue);
        }
        assign(cloned);
      } else {
        assign(getCheckboxValue(el, checked));
      }
    });
  },
  // set initial checked on mount to wait for true-value/false-value
  mounted: setChecked,
  beforeUpdate(el, binding, vnode) {
    el[assignKey] = getModelAssigner(vnode);
    setChecked(el, binding, vnode);
  }
};
function setChecked(el, { value, oldValue }, vnode) {
  el._modelValue = value;
  let checked;
  if (isArray$1(value)) {
    checked = looseIndexOf(value, vnode.props.value) > -1;
  } else if (isSet(value)) {
    checked = value.has(vnode.props.value);
  } else {
    if (value === oldValue) return;
    checked = looseEqual(value, getCheckboxValue(el, true));
  }
  if (el.checked !== checked) {
    el.checked = checked;
  }
}
const vModelSelect = {
  // <select multiple> value need to be deep traversed
  deep: true,
  created(el, { value, modifiers: { number } }, vnode) {
    el._modelValue = value;
    addEventListener(el, "change", () => {
      const selectedVal = Array.prototype.filter.call(el.options, (o) => o.selected).map(
        (o) => number ? looseToNumber$1(getValue$1(o)) : getValue$1(o)
      );
      const multiple = el.multiple;
      const assignedValue = multiple ? isSet(el._modelValue) ? new Set(selectedVal) : selectedVal : selectedVal[0];
      const pending = el._pendingValue = [
        multiple,
        multiple ? isArray$1(assignedValue) ? selectedVal.slice() : selectedVal : assignedValue
      ];
      try {
        el[assignKey](assignedValue);
      } finally {
        nextTick(() => {
          if (el._pendingValue === pending) {
            el._pendingValue = void 0;
          }
        });
      }
    });
    el[assignKey] = getModelAssigner(vnode);
  },
  // set value in mounted & updated because <select> relies on its children
  // <option>s.
  mounted(el, { value, modifiers: { number } }) {
    setSelected(el, value, number);
  },
  beforeUpdate(el, { value }, vnode) {
    el._modelValue = value;
    el[assignKey] = getModelAssigner(vnode);
  },
  updated(el, { value, modifiers: { number } }) {
    const pending = el._pendingValue;
    el._pendingValue = void 0;
    if (!pending || pending[0] !== el.multiple || !isSameSelectValue(value, pending[1], pending[0])) {
      setSelected(el, value, number);
    }
  }
};
function isSameSelectValue(value, assignedValue, multiple) {
  if (!multiple) return looseEqual(value, assignedValue);
  if (isArray$1(value)) return looseEqual(value, assignedValue);
  if (isSet(value)) {
    if (value.size !== assignedValue.length) return false;
    for (const item of assignedValue) {
      if (!value.has(item)) return false;
    }
    return true;
  }
  return false;
}
function setSelected(el, value, number = false) {
  const isMultiple = el.multiple;
  const isArrayValue = isArray$1(value);
  if (isMultiple && !isArrayValue && !isSet(value)) {
    return;
  }
  for (let i = 0, l = el.options.length; i < l; i++) {
    const option = el.options[i];
    const optionValue = getValue$1(option);
    if (isMultiple) {
      if (isArrayValue) {
        const optionType = typeof optionValue;
        if (optionType === "string" || optionType === "number") {
          option.selected = value.some((v) => String(v) === String(optionValue));
        } else {
          option.selected = looseIndexOf(value, optionValue) > -1;
        }
      } else {
        option.selected = value.has(optionValue) || number && typeof optionValue === "string" && value.has(looseToNumber$1(optionValue));
      }
    } else if (looseEqual(getValue$1(option), value)) {
      if (el.selectedIndex !== i) el.selectedIndex = i;
      return;
    }
  }
  if (!isMultiple && el.selectedIndex !== -1) {
    el.selectedIndex = -1;
  }
}
function getValue$1(el) {
  return "_value" in el ? el._value : el.value;
}
function getCheckboxValue(el, checked) {
  const key = checked ? "_trueValue" : "_falseValue";
  return key in el ? el[key] : checked;
}
const systemModifiers = ["ctrl", "shift", "alt", "meta"];
const modifierGuards = {
  stop: (e) => e.stopPropagation(),
  prevent: (e) => e.preventDefault(),
  self: (e) => e.target !== e.currentTarget,
  ctrl: (e) => !e.ctrlKey,
  shift: (e) => !e.shiftKey,
  alt: (e) => !e.altKey,
  meta: (e) => !e.metaKey,
  left: (e) => "button" in e && e.button !== 0,
  middle: (e) => "button" in e && e.button !== 1,
  right: (e) => "button" in e && e.button !== 2,
  exact: (e, modifiers) => systemModifiers.some((m) => e[`${m}Key`] && !modifiers.includes(m))
};
const withModifiers = (fn2, modifiers) => {
  if (!fn2) return fn2;
  const cache = fn2._withMods || (fn2._withMods = {});
  const cacheKey = modifiers.join(".");
  return cache[cacheKey] || (cache[cacheKey] = ((event, ...args) => {
    for (let i = 0; i < modifiers.length; i++) {
      const guard = modifierGuards[modifiers[i]];
      if (guard && guard(event, modifiers)) return;
    }
    return fn2(event, ...args);
  }));
};
const rendererOptions = /* @__PURE__ */ extend({ patchProp }, nodeOps);
let renderer;
function ensureRenderer() {
  return renderer || (renderer = createRenderer(rendererOptions));
}
const createApp = ((...args) => {
  const app = ensureRenderer().createApp(...args);
  const { mount } = app;
  app.mount = (containerOrSelector) => {
    const container = normalizeContainer(containerOrSelector);
    if (!container) return;
    const component = app._component;
    if (!isFunction$1(component) && !component.render && !component.template) {
      component.template = container.innerHTML;
    }
    if (container.nodeType === 1) {
      container.textContent = "";
    }
    const proxy = mount(container, false, resolveRootNamespace(container));
    if (container instanceof Element) {
      container.removeAttribute("v-cloak");
      container.setAttribute("data-v-app", "");
    }
    return proxy;
  };
  return app;
});
function resolveRootNamespace(container) {
  if (container instanceof SVGElement) {
    return "svg";
  }
  if (typeof MathMLElement === "function" && container instanceof MathMLElement) {
    return "mathml";
  }
}
function normalizeContainer(container) {
  if (isString$1(container)) {
    const res = document.querySelector(container);
    return res;
  }
  return container;
}
const scriptRel = "modulepreload";
const assetsURL = function(dep) {
  return "/" + dep;
};
const seen = {};
const __vitePreload = function preload(baseModule, deps, importerUrl) {
  let promise = Promise.resolve();
  if (deps && deps.length > 0) {
    let allSettled = function(promises$2) {
      return Promise.all(promises$2.map((p2) => Promise.resolve(p2).then((value$1) => ({
        status: "fulfilled",
        value: value$1
      }), (reason) => ({
        status: "rejected",
        reason
      }))));
    };
    document.getElementsByTagName("link");
    const cspNonceMeta = document.querySelector("meta[property=csp-nonce]");
    const cspNonce = cspNonceMeta?.nonce || cspNonceMeta?.getAttribute("nonce");
    promise = allSettled(deps.map((dep) => {
      dep = assetsURL(dep);
      if (dep in seen) return;
      seen[dep] = true;
      const isCss = dep.endsWith(".css");
      const cssSelector = isCss ? '[rel="stylesheet"]' : "";
      if (document.querySelector(`link[href="${dep}"]${cssSelector}`)) return;
      const link = document.createElement("link");
      link.rel = isCss ? "stylesheet" : scriptRel;
      if (!isCss) link.as = "script";
      link.crossOrigin = "";
      link.href = dep;
      if (cspNonce) link.setAttribute("nonce", cspNonce);
      document.head.appendChild(link);
      if (isCss) return new Promise((res, rej) => {
        link.addEventListener("load", res);
        link.addEventListener("error", () => rej(/* @__PURE__ */ new Error(`Unable to preload CSS for ${dep}`)));
      });
    }));
  }
  function handlePreloadError(err$2) {
    const e$1 = new Event("vite:preloadError", { cancelable: true });
    e$1.payload = err$2;
    window.dispatchEvent(e$1);
    if (!e$1.defaultPrevented) throw err$2;
  }
  return promise.then((res) => {
    for (const item of res || []) {
      if (item.status !== "rejected") continue;
      handlePreloadError(item.reason);
    }
    return baseModule().catch(handlePreloadError);
  });
};
var freeGlobal = typeof global == "object" && global && global.Object === Object && global;
var freeSelf = typeof self == "object" && self && self.Object === Object && self;
var root = freeGlobal || freeSelf || Function("return this")();
var Symbol$1 = root.Symbol;
var objectProto$c = Object.prototype;
var hasOwnProperty$9 = objectProto$c.hasOwnProperty;
var nativeObjectToString$1 = objectProto$c.toString;
var symToStringTag$1 = Symbol$1 ? Symbol$1.toStringTag : void 0;
function getRawTag(value) {
  var isOwn = hasOwnProperty$9.call(value, symToStringTag$1), tag = value[symToStringTag$1];
  try {
    value[symToStringTag$1] = void 0;
    var unmasked = true;
  } catch (e) {
  }
  var result = nativeObjectToString$1.call(value);
  if (unmasked) {
    if (isOwn) {
      value[symToStringTag$1] = tag;
    } else {
      delete value[symToStringTag$1];
    }
  }
  return result;
}
var objectProto$b = Object.prototype;
var nativeObjectToString = objectProto$b.toString;
function objectToString(value) {
  return nativeObjectToString.call(value);
}
var nullTag = "[object Null]", undefinedTag = "[object Undefined]";
var symToStringTag = Symbol$1 ? Symbol$1.toStringTag : void 0;
function baseGetTag(value) {
  if (value == null) {
    return value === void 0 ? undefinedTag : nullTag;
  }
  return symToStringTag && symToStringTag in Object(value) ? getRawTag(value) : objectToString(value);
}
function isObjectLike(value) {
  return value != null && typeof value == "object";
}
var symbolTag$1 = "[object Symbol]";
function isSymbol(value) {
  return typeof value == "symbol" || isObjectLike(value) && baseGetTag(value) == symbolTag$1;
}
function arrayMap(array, iteratee) {
  var index = -1, length = array == null ? 0 : array.length, result = Array(length);
  while (++index < length) {
    result[index] = iteratee(array[index], index, array);
  }
  return result;
}
var isArray = Array.isArray;
var symbolProto$1 = Symbol$1 ? Symbol$1.prototype : void 0, symbolToString = symbolProto$1 ? symbolProto$1.toString : void 0;
function baseToString(value) {
  if (typeof value == "string") {
    return value;
  }
  if (isArray(value)) {
    return arrayMap(value, baseToString) + "";
  }
  if (isSymbol(value)) {
    return symbolToString ? symbolToString.call(value) : "";
  }
  var result = value + "";
  return result == "0" && 1 / value == -Infinity ? "-0" : result;
}
var reWhitespace = /\s/;
function trimmedEndIndex(string) {
  var index = string.length;
  while (index-- && reWhitespace.test(string.charAt(index))) {
  }
  return index;
}
var reTrimStart = /^\s+/;
function baseTrim(string) {
  return string ? string.slice(0, trimmedEndIndex(string) + 1).replace(reTrimStart, "") : string;
}
function isObject(value) {
  var type = typeof value;
  return value != null && (type == "object" || type == "function");
}
var NAN = 0 / 0;
var reIsBadHex = /^[-+]0x[0-9a-f]+$/i;
var reIsBinary = /^0b[01]+$/i;
var reIsOctal = /^0o[0-7]+$/i;
var freeParseInt = parseInt;
function toNumber(value) {
  if (typeof value == "number") {
    return value;
  }
  if (isSymbol(value)) {
    return NAN;
  }
  if (isObject(value)) {
    var other = typeof value.valueOf == "function" ? value.valueOf() : value;
    value = isObject(other) ? other + "" : other;
  }
  if (typeof value != "string") {
    return value === 0 ? value : +value;
  }
  value = baseTrim(value);
  var isBinary = reIsBinary.test(value);
  return isBinary || reIsOctal.test(value) ? freeParseInt(value.slice(2), isBinary ? 2 : 8) : reIsBadHex.test(value) ? NAN : +value;
}
function identity$1(value) {
  return value;
}
var asyncTag = "[object AsyncFunction]", funcTag$1 = "[object Function]", genTag = "[object GeneratorFunction]", proxyTag = "[object Proxy]";
function isFunction(value) {
  if (!isObject(value)) {
    return false;
  }
  var tag = baseGetTag(value);
  return tag == funcTag$1 || tag == genTag || tag == asyncTag || tag == proxyTag;
}
var coreJsData = root["__core-js_shared__"];
var maskSrcKey = (function() {
  var uid2 = /[^.]+$/.exec(coreJsData && coreJsData.keys && coreJsData.keys.IE_PROTO || "");
  return uid2 ? "Symbol(src)_1." + uid2 : "";
})();
function isMasked(func) {
  return !!maskSrcKey && maskSrcKey in func;
}
var funcProto$1 = Function.prototype;
var funcToString$1 = funcProto$1.toString;
function toSource(func) {
  if (func != null) {
    try {
      return funcToString$1.call(func);
    } catch (e) {
    }
    try {
      return func + "";
    } catch (e) {
    }
  }
  return "";
}
var reRegExpChar = /[\\^$.*+?()[\]{}|]/g;
var reIsHostCtor = /^\[object .+?Constructor\]$/;
var funcProto = Function.prototype, objectProto$a = Object.prototype;
var funcToString = funcProto.toString;
var hasOwnProperty$8 = objectProto$a.hasOwnProperty;
var reIsNative = RegExp(
  "^" + funcToString.call(hasOwnProperty$8).replace(reRegExpChar, "\\$&").replace(/hasOwnProperty|(function).*?(?=\\\()| for .+?(?=\\\])/g, "$1.*?") + "$"
);
function baseIsNative(value) {
  if (!isObject(value) || isMasked(value)) {
    return false;
  }
  var pattern = isFunction(value) ? reIsNative : reIsHostCtor;
  return pattern.test(toSource(value));
}
function getValue(object, key) {
  return object == null ? void 0 : object[key];
}
function getNative(object, key) {
  var value = getValue(object, key);
  return baseIsNative(value) ? value : void 0;
}
var WeakMap$1 = getNative(root, "WeakMap");
function apply(func, thisArg, args) {
  switch (args.length) {
    case 0:
      return func.call(thisArg);
    case 1:
      return func.call(thisArg, args[0]);
    case 2:
      return func.call(thisArg, args[0], args[1]);
    case 3:
      return func.call(thisArg, args[0], args[1], args[2]);
  }
  return func.apply(thisArg, args);
}
var HOT_COUNT = 800, HOT_SPAN = 16;
var nativeNow = Date.now;
function shortOut(func) {
  var count = 0, lastCalled = 0;
  return function() {
    var stamp = nativeNow(), remaining = HOT_SPAN - (stamp - lastCalled);
    lastCalled = stamp;
    if (remaining > 0) {
      if (++count >= HOT_COUNT) {
        return arguments[0];
      }
    } else {
      count = 0;
    }
    return func.apply(void 0, arguments);
  };
}
function constant(value) {
  return function() {
    return value;
  };
}
var defineProperty = (function() {
  try {
    var func = getNative(Object, "defineProperty");
    func({}, "", {});
    return func;
  } catch (e) {
  }
})();
var baseSetToString = !defineProperty ? identity$1 : function(func, string) {
  return defineProperty(func, "toString", {
    "configurable": true,
    "enumerable": false,
    "value": constant(string),
    "writable": true
  });
};
var setToString = shortOut(baseSetToString);
function baseFindIndex(array, predicate, fromIndex, fromRight) {
  array.length;
  var index = fromIndex + 1;
  while (index--) {
    if (predicate(array[index], index, array)) {
      return index;
    }
  }
  return -1;
}
var MAX_SAFE_INTEGER$1 = 9007199254740991;
var reIsUint = /^(?:0|[1-9]\d*)$/;
function isIndex(value, length) {
  var type = typeof value;
  length = length == null ? MAX_SAFE_INTEGER$1 : length;
  return !!length && (type == "number" || type != "symbol" && reIsUint.test(value)) && (value > -1 && value % 1 == 0 && value < length);
}
function baseAssignValue(object, key, value) {
  if (key == "__proto__" && defineProperty) {
    defineProperty(object, key, {
      "configurable": true,
      "enumerable": true,
      "value": value,
      "writable": true
    });
  } else {
    object[key] = value;
  }
}
function eq(value, other) {
  return value === other || value !== value && other !== other;
}
var objectProto$9 = Object.prototype;
var hasOwnProperty$7 = objectProto$9.hasOwnProperty;
function assignValue(object, key, value) {
  var objValue = object[key];
  if (!(hasOwnProperty$7.call(object, key) && eq(objValue, value)) || value === void 0 && !(key in object)) {
    baseAssignValue(object, key, value);
  }
}
var nativeMax = Math.max;
function overRest(func, start, transform) {
  start = nativeMax(start === void 0 ? func.length - 1 : start, 0);
  return function() {
    var args = arguments, index = -1, length = nativeMax(args.length - start, 0), array = Array(length);
    while (++index < length) {
      array[index] = args[start + index];
    }
    index = -1;
    var otherArgs = Array(start + 1);
    while (++index < start) {
      otherArgs[index] = args[index];
    }
    otherArgs[start] = transform(array);
    return apply(func, this, otherArgs);
  };
}
var MAX_SAFE_INTEGER = 9007199254740991;
function isLength(value) {
  return typeof value == "number" && value > -1 && value % 1 == 0 && value <= MAX_SAFE_INTEGER;
}
function isArrayLike(value) {
  return value != null && isLength(value.length) && !isFunction(value);
}
var objectProto$8 = Object.prototype;
function isPrototype(value) {
  var Ctor = value && value.constructor, proto = typeof Ctor == "function" && Ctor.prototype || objectProto$8;
  return value === proto;
}
function baseTimes(n, iteratee) {
  var index = -1, result = Array(n);
  while (++index < n) {
    result[index] = iteratee(index);
  }
  return result;
}
var argsTag$2 = "[object Arguments]";
function baseIsArguments(value) {
  return isObjectLike(value) && baseGetTag(value) == argsTag$2;
}
var objectProto$7 = Object.prototype;
var hasOwnProperty$6 = objectProto$7.hasOwnProperty;
var propertyIsEnumerable$1 = objectProto$7.propertyIsEnumerable;
var isArguments = baseIsArguments(/* @__PURE__ */ (function() {
  return arguments;
})()) ? baseIsArguments : function(value) {
  return isObjectLike(value) && hasOwnProperty$6.call(value, "callee") && !propertyIsEnumerable$1.call(value, "callee");
};
function stubFalse() {
  return false;
}
var freeExports$1 = typeof exports == "object" && exports && !exports.nodeType && exports;
var freeModule$1 = freeExports$1 && typeof module == "object" && module && !module.nodeType && module;
var moduleExports$1 = freeModule$1 && freeModule$1.exports === freeExports$1;
var Buffer = moduleExports$1 ? root.Buffer : void 0;
var nativeIsBuffer = Buffer ? Buffer.isBuffer : void 0;
var isBuffer = nativeIsBuffer || stubFalse;
var argsTag$1 = "[object Arguments]", arrayTag$1 = "[object Array]", boolTag$1 = "[object Boolean]", dateTag$1 = "[object Date]", errorTag$1 = "[object Error]", funcTag = "[object Function]", mapTag$2 = "[object Map]", numberTag$1 = "[object Number]", objectTag$2 = "[object Object]", regexpTag$1 = "[object RegExp]", setTag$2 = "[object Set]", stringTag$1 = "[object String]", weakMapTag$1 = "[object WeakMap]";
var arrayBufferTag$1 = "[object ArrayBuffer]", dataViewTag$2 = "[object DataView]", float32Tag = "[object Float32Array]", float64Tag = "[object Float64Array]", int8Tag = "[object Int8Array]", int16Tag = "[object Int16Array]", int32Tag = "[object Int32Array]", uint8Tag = "[object Uint8Array]", uint8ClampedTag = "[object Uint8ClampedArray]", uint16Tag = "[object Uint16Array]", uint32Tag = "[object Uint32Array]";
var typedArrayTags = {};
typedArrayTags[float32Tag] = typedArrayTags[float64Tag] = typedArrayTags[int8Tag] = typedArrayTags[int16Tag] = typedArrayTags[int32Tag] = typedArrayTags[uint8Tag] = typedArrayTags[uint8ClampedTag] = typedArrayTags[uint16Tag] = typedArrayTags[uint32Tag] = true;
typedArrayTags[argsTag$1] = typedArrayTags[arrayTag$1] = typedArrayTags[arrayBufferTag$1] = typedArrayTags[boolTag$1] = typedArrayTags[dataViewTag$2] = typedArrayTags[dateTag$1] = typedArrayTags[errorTag$1] = typedArrayTags[funcTag] = typedArrayTags[mapTag$2] = typedArrayTags[numberTag$1] = typedArrayTags[objectTag$2] = typedArrayTags[regexpTag$1] = typedArrayTags[setTag$2] = typedArrayTags[stringTag$1] = typedArrayTags[weakMapTag$1] = false;
function baseIsTypedArray(value) {
  return isObjectLike(value) && isLength(value.length) && !!typedArrayTags[baseGetTag(value)];
}
function baseUnary(func) {
  return function(value) {
    return func(value);
  };
}
var freeExports = typeof exports == "object" && exports && !exports.nodeType && exports;
var freeModule = freeExports && typeof module == "object" && module && !module.nodeType && module;
var moduleExports = freeModule && freeModule.exports === freeExports;
var freeProcess = moduleExports && freeGlobal.process;
var nodeUtil = (function() {
  try {
    var types = freeModule && freeModule.require && freeModule.require("util").types;
    if (types) {
      return types;
    }
    return freeProcess && freeProcess.binding && freeProcess.binding("util");
  } catch (e) {
  }
})();
var nodeIsTypedArray = nodeUtil && nodeUtil.isTypedArray;
var isTypedArray = nodeIsTypedArray ? baseUnary(nodeIsTypedArray) : baseIsTypedArray;
var objectProto$6 = Object.prototype;
var hasOwnProperty$5 = objectProto$6.hasOwnProperty;
function arrayLikeKeys(value, inherited) {
  var isArr = isArray(value), isArg = !isArr && isArguments(value), isBuff = !isArr && !isArg && isBuffer(value), isType = !isArr && !isArg && !isBuff && isTypedArray(value), skipIndexes = isArr || isArg || isBuff || isType, result = skipIndexes ? baseTimes(value.length, String) : [], length = result.length;
  for (var key in value) {
    if (hasOwnProperty$5.call(value, key) && !(skipIndexes && // Safari 9 has enumerable `arguments.length` in strict mode.
    (key == "length" || // Node.js 0.10 has enumerable non-index properties on buffers.
    isBuff && (key == "offset" || key == "parent") || // PhantomJS 2 has enumerable non-index properties on typed arrays.
    isType && (key == "buffer" || key == "byteLength" || key == "byteOffset") || // Skip index properties.
    isIndex(key, length)))) {
      result.push(key);
    }
  }
  return result;
}
function overArg(func, transform) {
  return function(arg) {
    return func(transform(arg));
  };
}
var nativeKeys = overArg(Object.keys, Object);
var objectProto$5 = Object.prototype;
var hasOwnProperty$4 = objectProto$5.hasOwnProperty;
function baseKeys(object) {
  if (!isPrototype(object)) {
    return nativeKeys(object);
  }
  var result = [];
  for (var key in Object(object)) {
    if (hasOwnProperty$4.call(object, key) && key != "constructor") {
      result.push(key);
    }
  }
  return result;
}
function keys(object) {
  return isArrayLike(object) ? arrayLikeKeys(object) : baseKeys(object);
}
var reIsDeepProp = /\.|\[(?:[^[\]]*|(["'])(?:(?!\1)[^\\]|\\.)*?\1)\]/, reIsPlainProp = /^\w*$/;
function isKey(value, object) {
  if (isArray(value)) {
    return false;
  }
  var type = typeof value;
  if (type == "number" || type == "symbol" || type == "boolean" || value == null || isSymbol(value)) {
    return true;
  }
  return reIsPlainProp.test(value) || !reIsDeepProp.test(value) || object != null && value in Object(object);
}
var nativeCreate = getNative(Object, "create");
function hashClear() {
  this.__data__ = nativeCreate ? nativeCreate(null) : {};
  this.size = 0;
}
function hashDelete(key) {
  var result = this.has(key) && delete this.__data__[key];
  this.size -= result ? 1 : 0;
  return result;
}
var HASH_UNDEFINED$2 = "__lodash_hash_undefined__";
var objectProto$4 = Object.prototype;
var hasOwnProperty$3 = objectProto$4.hasOwnProperty;
function hashGet(key) {
  var data = this.__data__;
  if (nativeCreate) {
    var result = data[key];
    return result === HASH_UNDEFINED$2 ? void 0 : result;
  }
  return hasOwnProperty$3.call(data, key) ? data[key] : void 0;
}
var objectProto$3 = Object.prototype;
var hasOwnProperty$2 = objectProto$3.hasOwnProperty;
function hashHas(key) {
  var data = this.__data__;
  return nativeCreate ? data[key] !== void 0 : hasOwnProperty$2.call(data, key);
}
var HASH_UNDEFINED$1 = "__lodash_hash_undefined__";
function hashSet(key, value) {
  var data = this.__data__;
  this.size += this.has(key) ? 0 : 1;
  data[key] = nativeCreate && value === void 0 ? HASH_UNDEFINED$1 : value;
  return this;
}
function Hash(entries) {
  var index = -1, length = entries == null ? 0 : entries.length;
  this.clear();
  while (++index < length) {
    var entry = entries[index];
    this.set(entry[0], entry[1]);
  }
}
Hash.prototype.clear = hashClear;
Hash.prototype["delete"] = hashDelete;
Hash.prototype.get = hashGet;
Hash.prototype.has = hashHas;
Hash.prototype.set = hashSet;
function listCacheClear() {
  this.__data__ = [];
  this.size = 0;
}
function assocIndexOf(array, key) {
  var length = array.length;
  while (length--) {
    if (eq(array[length][0], key)) {
      return length;
    }
  }
  return -1;
}
var arrayProto = Array.prototype;
var splice = arrayProto.splice;
function listCacheDelete(key) {
  var data = this.__data__, index = assocIndexOf(data, key);
  if (index < 0) {
    return false;
  }
  var lastIndex = data.length - 1;
  if (index == lastIndex) {
    data.pop();
  } else {
    splice.call(data, index, 1);
  }
  --this.size;
  return true;
}
function listCacheGet(key) {
  var data = this.__data__, index = assocIndexOf(data, key);
  return index < 0 ? void 0 : data[index][1];
}
function listCacheHas(key) {
  return assocIndexOf(this.__data__, key) > -1;
}
function listCacheSet(key, value) {
  var data = this.__data__, index = assocIndexOf(data, key);
  if (index < 0) {
    ++this.size;
    data.push([key, value]);
  } else {
    data[index][1] = value;
  }
  return this;
}
function ListCache(entries) {
  var index = -1, length = entries == null ? 0 : entries.length;
  this.clear();
  while (++index < length) {
    var entry = entries[index];
    this.set(entry[0], entry[1]);
  }
}
ListCache.prototype.clear = listCacheClear;
ListCache.prototype["delete"] = listCacheDelete;
ListCache.prototype.get = listCacheGet;
ListCache.prototype.has = listCacheHas;
ListCache.prototype.set = listCacheSet;
var Map$1 = getNative(root, "Map");
function mapCacheClear() {
  this.size = 0;
  this.__data__ = {
    "hash": new Hash(),
    "map": new (Map$1 || ListCache)(),
    "string": new Hash()
  };
}
function isKeyable(value) {
  var type = typeof value;
  return type == "string" || type == "number" || type == "symbol" || type == "boolean" ? value !== "__proto__" : value === null;
}
function getMapData(map, key) {
  var data = map.__data__;
  return isKeyable(key) ? data[typeof key == "string" ? "string" : "hash"] : data.map;
}
function mapCacheDelete(key) {
  var result = getMapData(this, key)["delete"](key);
  this.size -= result ? 1 : 0;
  return result;
}
function mapCacheGet(key) {
  return getMapData(this, key).get(key);
}
function mapCacheHas(key) {
  return getMapData(this, key).has(key);
}
function mapCacheSet(key, value) {
  var data = getMapData(this, key), size = data.size;
  data.set(key, value);
  this.size += data.size == size ? 0 : 1;
  return this;
}
function MapCache(entries) {
  var index = -1, length = entries == null ? 0 : entries.length;
  this.clear();
  while (++index < length) {
    var entry = entries[index];
    this.set(entry[0], entry[1]);
  }
}
MapCache.prototype.clear = mapCacheClear;
MapCache.prototype["delete"] = mapCacheDelete;
MapCache.prototype.get = mapCacheGet;
MapCache.prototype.has = mapCacheHas;
MapCache.prototype.set = mapCacheSet;
var FUNC_ERROR_TEXT = "Expected a function";
function memoize(func, resolver) {
  if (typeof func != "function" || resolver != null && typeof resolver != "function") {
    throw new TypeError(FUNC_ERROR_TEXT);
  }
  var memoized = function() {
    var args = arguments, key = resolver ? resolver.apply(this, args) : args[0], cache = memoized.cache;
    if (cache.has(key)) {
      return cache.get(key);
    }
    var result = func.apply(this, args);
    memoized.cache = cache.set(key, result) || cache;
    return result;
  };
  memoized.cache = new (memoize.Cache || MapCache)();
  return memoized;
}
memoize.Cache = MapCache;
var MAX_MEMOIZE_SIZE = 500;
function memoizeCapped(func) {
  var result = memoize(func, function(key) {
    if (cache.size === MAX_MEMOIZE_SIZE) {
      cache.clear();
    }
    return key;
  });
  var cache = result.cache;
  return result;
}
var rePropName = /[^.[\]]+|\[(?:(-?\d+(?:\.\d+)?)|(["'])((?:(?!\2)[^\\]|\\.)*?)\2)\]|(?=(?:\.|\[\])(?:\.|\[\]|$))/g;
var reEscapeChar = /\\(\\)?/g;
var stringToPath = memoizeCapped(function(string) {
  var result = [];
  if (string.charCodeAt(0) === 46) {
    result.push("");
  }
  string.replace(rePropName, function(match, number, quote, subString) {
    result.push(quote ? subString.replace(reEscapeChar, "$1") : number || match);
  });
  return result;
});
function toString(value) {
  return value == null ? "" : baseToString(value);
}
function castPath(value, object) {
  if (isArray(value)) {
    return value;
  }
  return isKey(value, object) ? [value] : stringToPath(toString(value));
}
function toKey(value) {
  if (typeof value == "string" || isSymbol(value)) {
    return value;
  }
  var result = value + "";
  return result == "0" && 1 / value == -Infinity ? "-0" : result;
}
function baseGet(object, path) {
  path = castPath(path, object);
  var index = 0, length = path.length;
  while (object != null && index < length) {
    object = object[toKey(path[index++])];
  }
  return index && index == length ? object : void 0;
}
function get(object, path, defaultValue) {
  var result = object == null ? void 0 : baseGet(object, path);
  return result === void 0 ? defaultValue : result;
}
function arrayPush(array, values) {
  var index = -1, length = values.length, offset = array.length;
  while (++index < length) {
    array[offset + index] = values[index];
  }
  return array;
}
var spreadableSymbol = Symbol$1 ? Symbol$1.isConcatSpreadable : void 0;
function isFlattenable(value) {
  return isArray(value) || isArguments(value) || !!(spreadableSymbol && value && value[spreadableSymbol]);
}
function baseFlatten(array, depth, predicate, isStrict, result) {
  var index = -1, length = array.length;
  predicate || (predicate = isFlattenable);
  result || (result = []);
  while (++index < length) {
    var value = array[index];
    if (predicate(value)) {
      {
        arrayPush(result, value);
      }
    } else {
      result[result.length] = value;
    }
  }
  return result;
}
function flatten(array) {
  var length = array == null ? 0 : array.length;
  return length ? baseFlatten(array) : [];
}
function flatRest(func) {
  return setToString(overRest(func, void 0, flatten), func + "");
}
function castArray$1() {
  if (!arguments.length) {
    return [];
  }
  var value = arguments[0];
  return isArray(value) ? value : [value];
}
function baseClamp(number, lower, upper) {
  if (number === number) {
    if (upper !== void 0) {
      number = number <= upper ? number : upper;
    }
    if (lower !== void 0) {
      number = number >= lower ? number : lower;
    }
  }
  return number;
}
function clamp(number, lower, upper) {
  if (upper === void 0) {
    upper = lower;
    lower = void 0;
  }
  if (upper !== void 0) {
    upper = toNumber(upper);
    upper = upper === upper ? upper : 0;
  }
  if (lower !== void 0) {
    lower = toNumber(lower);
    lower = lower === lower ? lower : 0;
  }
  return baseClamp(toNumber(number), lower, upper);
}
function stackClear() {
  this.__data__ = new ListCache();
  this.size = 0;
}
function stackDelete(key) {
  var data = this.__data__, result = data["delete"](key);
  this.size = data.size;
  return result;
}
function stackGet(key) {
  return this.__data__.get(key);
}
function stackHas(key) {
  return this.__data__.has(key);
}
var LARGE_ARRAY_SIZE = 200;
function stackSet(key, value) {
  var data = this.__data__;
  if (data instanceof ListCache) {
    var pairs = data.__data__;
    if (!Map$1 || pairs.length < LARGE_ARRAY_SIZE - 1) {
      pairs.push([key, value]);
      this.size = ++data.size;
      return this;
    }
    data = this.__data__ = new MapCache(pairs);
  }
  data.set(key, value);
  this.size = data.size;
  return this;
}
function Stack(entries) {
  var data = this.__data__ = new ListCache(entries);
  this.size = data.size;
}
Stack.prototype.clear = stackClear;
Stack.prototype["delete"] = stackDelete;
Stack.prototype.get = stackGet;
Stack.prototype.has = stackHas;
Stack.prototype.set = stackSet;
function arrayFilter(array, predicate) {
  var index = -1, length = array == null ? 0 : array.length, resIndex = 0, result = [];
  while (++index < length) {
    var value = array[index];
    if (predicate(value, index, array)) {
      result[resIndex++] = value;
    }
  }
  return result;
}
function stubArray() {
  return [];
}
var objectProto$2 = Object.prototype;
var propertyIsEnumerable = objectProto$2.propertyIsEnumerable;
var nativeGetSymbols = Object.getOwnPropertySymbols;
var getSymbols = !nativeGetSymbols ? stubArray : function(object) {
  if (object == null) {
    return [];
  }
  object = Object(object);
  return arrayFilter(nativeGetSymbols(object), function(symbol) {
    return propertyIsEnumerable.call(object, symbol);
  });
};
function baseGetAllKeys(object, keysFunc, symbolsFunc) {
  var result = keysFunc(object);
  return isArray(object) ? result : arrayPush(result, symbolsFunc(object));
}
function getAllKeys(object) {
  return baseGetAllKeys(object, keys, getSymbols);
}
var DataView = getNative(root, "DataView");
var Promise$1 = getNative(root, "Promise");
var Set$1 = getNative(root, "Set");
var mapTag$1 = "[object Map]", objectTag$1 = "[object Object]", promiseTag = "[object Promise]", setTag$1 = "[object Set]", weakMapTag = "[object WeakMap]";
var dataViewTag$1 = "[object DataView]";
var dataViewCtorString = toSource(DataView), mapCtorString = toSource(Map$1), promiseCtorString = toSource(Promise$1), setCtorString = toSource(Set$1), weakMapCtorString = toSource(WeakMap$1);
var getTag = baseGetTag;
if (DataView && getTag(new DataView(new ArrayBuffer(1))) != dataViewTag$1 || Map$1 && getTag(new Map$1()) != mapTag$1 || Promise$1 && getTag(Promise$1.resolve()) != promiseTag || Set$1 && getTag(new Set$1()) != setTag$1 || WeakMap$1 && getTag(new WeakMap$1()) != weakMapTag) {
  getTag = function(value) {
    var result = baseGetTag(value), Ctor = result == objectTag$1 ? value.constructor : void 0, ctorString = Ctor ? toSource(Ctor) : "";
    if (ctorString) {
      switch (ctorString) {
        case dataViewCtorString:
          return dataViewTag$1;
        case mapCtorString:
          return mapTag$1;
        case promiseCtorString:
          return promiseTag;
        case setCtorString:
          return setTag$1;
        case weakMapCtorString:
          return weakMapTag;
      }
    }
    return result;
  };
}
const getTag$1 = getTag;
var Uint8Array$1 = root.Uint8Array;
var HASH_UNDEFINED = "__lodash_hash_undefined__";
function setCacheAdd(value) {
  this.__data__.set(value, HASH_UNDEFINED);
  return this;
}
function setCacheHas(value) {
  return this.__data__.has(value);
}
function SetCache(values) {
  var index = -1, length = values == null ? 0 : values.length;
  this.__data__ = new MapCache();
  while (++index < length) {
    this.add(values[index]);
  }
}
SetCache.prototype.add = SetCache.prototype.push = setCacheAdd;
SetCache.prototype.has = setCacheHas;
function arraySome(array, predicate) {
  var index = -1, length = array == null ? 0 : array.length;
  while (++index < length) {
    if (predicate(array[index], index, array)) {
      return true;
    }
  }
  return false;
}
function cacheHas(cache, key) {
  return cache.has(key);
}
var COMPARE_PARTIAL_FLAG$5 = 1, COMPARE_UNORDERED_FLAG$3 = 2;
function equalArrays(array, other, bitmask, customizer, equalFunc, stack2) {
  var isPartial = bitmask & COMPARE_PARTIAL_FLAG$5, arrLength = array.length, othLength = other.length;
  if (arrLength != othLength && !(isPartial && othLength > arrLength)) {
    return false;
  }
  var arrStacked = stack2.get(array);
  var othStacked = stack2.get(other);
  if (arrStacked && othStacked) {
    return arrStacked == other && othStacked == array;
  }
  var index = -1, result = true, seen2 = bitmask & COMPARE_UNORDERED_FLAG$3 ? new SetCache() : void 0;
  stack2.set(array, other);
  stack2.set(other, array);
  while (++index < arrLength) {
    var arrValue = array[index], othValue = other[index];
    if (customizer) {
      var compared = isPartial ? customizer(othValue, arrValue, index, other, array, stack2) : customizer(arrValue, othValue, index, array, other, stack2);
    }
    if (compared !== void 0) {
      if (compared) {
        continue;
      }
      result = false;
      break;
    }
    if (seen2) {
      if (!arraySome(other, function(othValue2, othIndex) {
        if (!cacheHas(seen2, othIndex) && (arrValue === othValue2 || equalFunc(arrValue, othValue2, bitmask, customizer, stack2))) {
          return seen2.push(othIndex);
        }
      })) {
        result = false;
        break;
      }
    } else if (!(arrValue === othValue || equalFunc(arrValue, othValue, bitmask, customizer, stack2))) {
      result = false;
      break;
    }
  }
  stack2["delete"](array);
  stack2["delete"](other);
  return result;
}
function mapToArray(map) {
  var index = -1, result = Array(map.size);
  map.forEach(function(value, key) {
    result[++index] = [key, value];
  });
  return result;
}
function setToArray(set) {
  var index = -1, result = Array(set.size);
  set.forEach(function(value) {
    result[++index] = value;
  });
  return result;
}
var COMPARE_PARTIAL_FLAG$4 = 1, COMPARE_UNORDERED_FLAG$2 = 2;
var boolTag = "[object Boolean]", dateTag = "[object Date]", errorTag = "[object Error]", mapTag = "[object Map]", numberTag = "[object Number]", regexpTag = "[object RegExp]", setTag = "[object Set]", stringTag = "[object String]", symbolTag = "[object Symbol]";
var arrayBufferTag = "[object ArrayBuffer]", dataViewTag = "[object DataView]";
var symbolProto = Symbol$1 ? Symbol$1.prototype : void 0, symbolValueOf = symbolProto ? symbolProto.valueOf : void 0;
function equalByTag(object, other, tag, bitmask, customizer, equalFunc, stack2) {
  switch (tag) {
    case dataViewTag:
      if (object.byteLength != other.byteLength || object.byteOffset != other.byteOffset) {
        return false;
      }
      object = object.buffer;
      other = other.buffer;
    case arrayBufferTag:
      if (object.byteLength != other.byteLength || !equalFunc(new Uint8Array$1(object), new Uint8Array$1(other))) {
        return false;
      }
      return true;
    case boolTag:
    case dateTag:
    case numberTag:
      return eq(+object, +other);
    case errorTag:
      return object.name == other.name && object.message == other.message;
    case regexpTag:
    case stringTag:
      return object == other + "";
    case mapTag:
      var convert = mapToArray;
    case setTag:
      var isPartial = bitmask & COMPARE_PARTIAL_FLAG$4;
      convert || (convert = setToArray);
      if (object.size != other.size && !isPartial) {
        return false;
      }
      var stacked = stack2.get(object);
      if (stacked) {
        return stacked == other;
      }
      bitmask |= COMPARE_UNORDERED_FLAG$2;
      stack2.set(object, other);
      var result = equalArrays(convert(object), convert(other), bitmask, customizer, equalFunc, stack2);
      stack2["delete"](object);
      return result;
    case symbolTag:
      if (symbolValueOf) {
        return symbolValueOf.call(object) == symbolValueOf.call(other);
      }
  }
  return false;
}
var COMPARE_PARTIAL_FLAG$3 = 1;
var objectProto$1 = Object.prototype;
var hasOwnProperty$1 = objectProto$1.hasOwnProperty;
function equalObjects(object, other, bitmask, customizer, equalFunc, stack2) {
  var isPartial = bitmask & COMPARE_PARTIAL_FLAG$3, objProps = getAllKeys(object), objLength = objProps.length, othProps = getAllKeys(other), othLength = othProps.length;
  if (objLength != othLength && !isPartial) {
    return false;
  }
  var index = objLength;
  while (index--) {
    var key = objProps[index];
    if (!(isPartial ? key in other : hasOwnProperty$1.call(other, key))) {
      return false;
    }
  }
  var objStacked = stack2.get(object);
  var othStacked = stack2.get(other);
  if (objStacked && othStacked) {
    return objStacked == other && othStacked == object;
  }
  var result = true;
  stack2.set(object, other);
  stack2.set(other, object);
  var skipCtor = isPartial;
  while (++index < objLength) {
    key = objProps[index];
    var objValue = object[key], othValue = other[key];
    if (customizer) {
      var compared = isPartial ? customizer(othValue, objValue, key, other, object, stack2) : customizer(objValue, othValue, key, object, other, stack2);
    }
    if (!(compared === void 0 ? objValue === othValue || equalFunc(objValue, othValue, bitmask, customizer, stack2) : compared)) {
      result = false;
      break;
    }
    skipCtor || (skipCtor = key == "constructor");
  }
  if (result && !skipCtor) {
    var objCtor = object.constructor, othCtor = other.constructor;
    if (objCtor != othCtor && ("constructor" in object && "constructor" in other) && !(typeof objCtor == "function" && objCtor instanceof objCtor && typeof othCtor == "function" && othCtor instanceof othCtor)) {
      result = false;
    }
  }
  stack2["delete"](object);
  stack2["delete"](other);
  return result;
}
var COMPARE_PARTIAL_FLAG$2 = 1;
var argsTag = "[object Arguments]", arrayTag = "[object Array]", objectTag = "[object Object]";
var objectProto = Object.prototype;
var hasOwnProperty = objectProto.hasOwnProperty;
function baseIsEqualDeep(object, other, bitmask, customizer, equalFunc, stack2) {
  var objIsArr = isArray(object), othIsArr = isArray(other), objTag = objIsArr ? arrayTag : getTag$1(object), othTag = othIsArr ? arrayTag : getTag$1(other);
  objTag = objTag == argsTag ? objectTag : objTag;
  othTag = othTag == argsTag ? objectTag : othTag;
  var objIsObj = objTag == objectTag, othIsObj = othTag == objectTag, isSameTag = objTag == othTag;
  if (isSameTag && isBuffer(object)) {
    if (!isBuffer(other)) {
      return false;
    }
    objIsArr = true;
    objIsObj = false;
  }
  if (isSameTag && !objIsObj) {
    stack2 || (stack2 = new Stack());
    return objIsArr || isTypedArray(object) ? equalArrays(object, other, bitmask, customizer, equalFunc, stack2) : equalByTag(object, other, objTag, bitmask, customizer, equalFunc, stack2);
  }
  if (!(bitmask & COMPARE_PARTIAL_FLAG$2)) {
    var objIsWrapped = objIsObj && hasOwnProperty.call(object, "__wrapped__"), othIsWrapped = othIsObj && hasOwnProperty.call(other, "__wrapped__");
    if (objIsWrapped || othIsWrapped) {
      var objUnwrapped = objIsWrapped ? object.value() : object, othUnwrapped = othIsWrapped ? other.value() : other;
      stack2 || (stack2 = new Stack());
      return equalFunc(objUnwrapped, othUnwrapped, bitmask, customizer, stack2);
    }
  }
  if (!isSameTag) {
    return false;
  }
  stack2 || (stack2 = new Stack());
  return equalObjects(object, other, bitmask, customizer, equalFunc, stack2);
}
function baseIsEqual(value, other, bitmask, customizer, stack2) {
  if (value === other) {
    return true;
  }
  if (value == null || other == null || !isObjectLike(value) && !isObjectLike(other)) {
    return value !== value && other !== other;
  }
  return baseIsEqualDeep(value, other, bitmask, customizer, baseIsEqual, stack2);
}
var COMPARE_PARTIAL_FLAG$1 = 1, COMPARE_UNORDERED_FLAG$1 = 2;
function baseIsMatch(object, source, matchData, customizer) {
  var index = matchData.length, length = index;
  if (object == null) {
    return !length;
  }
  object = Object(object);
  while (index--) {
    var data = matchData[index];
    if (data[2] ? data[1] !== object[data[0]] : !(data[0] in object)) {
      return false;
    }
  }
  while (++index < length) {
    data = matchData[index];
    var key = data[0], objValue = object[key], srcValue = data[1];
    if (data[2]) {
      if (objValue === void 0 && !(key in object)) {
        return false;
      }
    } else {
      var stack2 = new Stack();
      var result;
      if (!(result === void 0 ? baseIsEqual(srcValue, objValue, COMPARE_PARTIAL_FLAG$1 | COMPARE_UNORDERED_FLAG$1, customizer, stack2) : result)) {
        return false;
      }
    }
  }
  return true;
}
function isStrictComparable(value) {
  return value === value && !isObject(value);
}
function getMatchData(object) {
  var result = keys(object), length = result.length;
  while (length--) {
    var key = result[length], value = object[key];
    result[length] = [key, value, isStrictComparable(value)];
  }
  return result;
}
function matchesStrictComparable(key, srcValue) {
  return function(object) {
    if (object == null) {
      return false;
    }
    return object[key] === srcValue && (srcValue !== void 0 || key in Object(object));
  };
}
function baseMatches(source) {
  var matchData = getMatchData(source);
  if (matchData.length == 1 && matchData[0][2]) {
    return matchesStrictComparable(matchData[0][0], matchData[0][1]);
  }
  return function(object) {
    return object === source || baseIsMatch(object, source, matchData);
  };
}
function baseHasIn(object, key) {
  return object != null && key in Object(object);
}
function hasPath(object, path, hasFunc) {
  path = castPath(path, object);
  var index = -1, length = path.length, result = false;
  while (++index < length) {
    var key = toKey(path[index]);
    if (!(result = object != null && hasFunc(object, key))) {
      break;
    }
    object = object[key];
  }
  if (result || ++index != length) {
    return result;
  }
  length = object == null ? 0 : object.length;
  return !!length && isLength(length) && isIndex(key, length) && (isArray(object) || isArguments(object));
}
function hasIn(object, path) {
  return object != null && hasPath(object, path, baseHasIn);
}
var COMPARE_PARTIAL_FLAG = 1, COMPARE_UNORDERED_FLAG = 2;
function baseMatchesProperty(path, srcValue) {
  if (isKey(path) && isStrictComparable(srcValue)) {
    return matchesStrictComparable(toKey(path), srcValue);
  }
  return function(object) {
    var objValue = get(object, path);
    return objValue === void 0 && objValue === srcValue ? hasIn(object, path) : baseIsEqual(srcValue, objValue, COMPARE_PARTIAL_FLAG | COMPARE_UNORDERED_FLAG);
  };
}
function baseProperty(key) {
  return function(object) {
    return object == null ? void 0 : object[key];
  };
}
function basePropertyDeep(path) {
  return function(object) {
    return baseGet(object, path);
  };
}
function property(path) {
  return isKey(path) ? baseProperty(toKey(path)) : basePropertyDeep(path);
}
function baseIteratee(value) {
  if (typeof value == "function") {
    return value;
  }
  if (value == null) {
    return identity$1;
  }
  if (typeof value == "object") {
    return isArray(value) ? baseMatchesProperty(value[0], value[1]) : baseMatches(value);
  }
  return property(value);
}
function findLastIndex(array, predicate, fromIndex) {
  var length = array == null ? 0 : array.length;
  if (!length) {
    return -1;
  }
  var index = length - 1;
  return baseFindIndex(array, baseIteratee(predicate), index);
}
function fromPairs(pairs) {
  var index = -1, length = pairs == null ? 0 : pairs.length, result = {};
  while (++index < length) {
    var pair = pairs[index];
    baseAssignValue(result, pair[0], pair[1]);
  }
  return result;
}
function isEqual(value, other) {
  return baseIsEqual(value, other);
}
function isNil(value) {
  return value == null;
}
function isUndefined$1(value) {
  return value === void 0;
}
function baseSet(object, path, value, customizer) {
  if (!isObject(object)) {
    return object;
  }
  path = castPath(path, object);
  var index = -1, length = path.length, lastIndex = length - 1, nested = object;
  while (nested != null && ++index < length) {
    var key = toKey(path[index]), newValue = value;
    if (key === "__proto__" || key === "constructor" || key === "prototype") {
      return object;
    }
    if (index != lastIndex) {
      var objValue = nested[key];
      newValue = void 0;
      if (newValue === void 0) {
        newValue = isObject(objValue) ? objValue : isIndex(path[index + 1]) ? [] : {};
      }
    }
    assignValue(nested, key, newValue);
    nested = nested[key];
  }
  return object;
}
function basePickBy(object, paths, predicate) {
  var index = -1, length = paths.length, result = {};
  while (++index < length) {
    var path = paths[index], value = baseGet(object, path);
    if (predicate(value, path)) {
      baseSet(result, castPath(path, object), value);
    }
  }
  return result;
}
function basePick(object, paths) {
  return basePickBy(object, paths, function(value, path) {
    return hasIn(object, path);
  });
}
var pick = flatRest(function(object, paths) {
  return object == null ? {} : basePick(object, paths);
});
const epPropKey = "__epPropKey";
const definePropType = (val) => val;
const isEpProp = (val) => isObject$1(val) && !!val[epPropKey];
const buildProp = (prop, key) => {
  if (!isObject$1(prop) || isEpProp(prop))
    return prop;
  const { values, required, default: defaultValue, type, validator } = prop;
  const _validator = values || validator ? (val) => {
    let valid = false;
    let allowedValues = [];
    if (values) {
      allowedValues = Array.from(values);
      if (hasOwn(prop, "default")) {
        allowedValues.push(defaultValue);
      }
      valid || (valid = allowedValues.includes(val));
    }
    if (validator)
      valid || (valid = validator(val));
    if (!valid && allowedValues.length > 0) {
      const allowValuesText = [...new Set(allowedValues)].map((value) => JSON.stringify(value)).join(", ");
      warn(`Invalid prop: validation failed${key ? ` for prop "${key}"` : ""}. Expected one of [${allowValuesText}], got value ${JSON.stringify(val)}.`);
    }
    return valid;
  } : void 0;
  const epProp = {
    type,
    required: !!required,
    validator: _validator,
    [epPropKey]: true
  };
  if (hasOwn(prop, "default"))
    epProp.default = defaultValue;
  return epProp;
};
const buildProps = (props) => fromPairs(Object.entries(props).map(([key, option]) => [
  key,
  buildProp(option, key)
]));
const iconProps = buildProps({
  size: {
    type: definePropType([Number, String])
  },
  color: {
    type: String
  }
});
var _export_sfc$1 = (sfc, props) => {
  const target = sfc.__vccOpts || sfc;
  for (const [key, val] of props) {
    target[key] = val;
  }
  return target;
};
const defaultNamespace = "el";
const statePrefix = "is-";
const _bem = (namespace, block, blockSuffix, element, modifier) => {
  let cls = `${namespace}-${block}`;
  if (blockSuffix) {
    cls += `-${blockSuffix}`;
  }
  if (element) {
    cls += `__${element}`;
  }
  if (modifier) {
    cls += `--${modifier}`;
  }
  return cls;
};
const namespaceContextKey = /* @__PURE__ */ Symbol("namespaceContextKey");
const useGetDerivedNamespace = (namespaceOverrides) => {
  const derivedNamespace = getCurrentInstance() ? inject(namespaceContextKey, /* @__PURE__ */ ref(defaultNamespace)) : /* @__PURE__ */ ref(defaultNamespace);
  const namespace = computed(() => {
    return unref(derivedNamespace) || defaultNamespace;
  });
  return namespace;
};
const useNamespace = (block, namespaceOverrides) => {
  const namespace = useGetDerivedNamespace();
  const b = (blockSuffix = "") => _bem(namespace.value, block, blockSuffix, "", "");
  const e = (element) => element ? _bem(namespace.value, block, "", element, "") : "";
  const m = (modifier) => modifier ? _bem(namespace.value, block, "", "", modifier) : "";
  const be2 = (blockSuffix, element) => blockSuffix && element ? _bem(namespace.value, block, blockSuffix, element, "") : "";
  const em = (element, modifier) => element && modifier ? _bem(namespace.value, block, "", element, modifier) : "";
  const bm = (blockSuffix, modifier) => blockSuffix && modifier ? _bem(namespace.value, block, blockSuffix, "", modifier) : "";
  const bem = (blockSuffix, element, modifier) => blockSuffix && element && modifier ? _bem(namespace.value, block, blockSuffix, element, modifier) : "";
  const is = (name, ...args) => {
    const state = args.length >= 1 ? args[0] : true;
    return name && state ? `${statePrefix}${name}` : "";
  };
  const cssVar = (object) => {
    const styles = {};
    for (const key in object) {
      if (object[key]) {
        styles[`--${namespace.value}-${key}`] = object[key];
      }
    }
    return styles;
  };
  const cssVarBlock = (object) => {
    const styles = {};
    for (const key in object) {
      if (object[key]) {
        styles[`--${namespace.value}-${block}-${key}`] = object[key];
      }
    }
    return styles;
  };
  const cssVarName = (name) => `--${namespace.value}-${name}`;
  const cssVarBlockName = (name) => `--${namespace.value}-${block}-${name}`;
  return {
    namespace,
    b,
    e,
    m,
    be: be2,
    em,
    bm,
    bem,
    is,
    cssVar,
    cssVarName,
    cssVarBlock,
    cssVarBlockName
  };
};
const isUndefined = (val) => val === void 0;
const isBoolean = (val) => typeof val === "boolean";
const isNumber = (val) => typeof val === "number";
const isEmpty = (val) => !val && val !== 0 || isArray$1(val) && val.length === 0 || isObject$1(val) && !Object.keys(val).length;
const isElement = (e) => {
  if (typeof Element === "undefined")
    return false;
  return e instanceof Element;
};
const isStringNumber = (val) => {
  if (!isString$1(val)) {
    return false;
  }
  return !Number.isNaN(Number(val));
};
var __defProp$9 = Object.defineProperty;
var __defProps$6 = Object.defineProperties;
var __getOwnPropDescs$6 = Object.getOwnPropertyDescriptors;
var __getOwnPropSymbols$b = Object.getOwnPropertySymbols;
var __hasOwnProp$b = Object.prototype.hasOwnProperty;
var __propIsEnum$b = Object.prototype.propertyIsEnumerable;
var __defNormalProp$9 = (obj, key, value) => key in obj ? __defProp$9(obj, key, { enumerable: true, configurable: true, writable: true, value }) : obj[key] = value;
var __spreadValues$9 = (a, b) => {
  for (var prop in b || (b = {}))
    if (__hasOwnProp$b.call(b, prop))
      __defNormalProp$9(a, prop, b[prop]);
  if (__getOwnPropSymbols$b)
    for (var prop of __getOwnPropSymbols$b(b)) {
      if (__propIsEnum$b.call(b, prop))
        __defNormalProp$9(a, prop, b[prop]);
    }
  return a;
};
var __spreadProps$6 = (a, b) => __defProps$6(a, __getOwnPropDescs$6(b));
function computedEager(fn2, options) {
  var _a2;
  const result = /* @__PURE__ */ shallowRef();
  watchEffect(() => {
    result.value = fn2();
  }, __spreadProps$6(__spreadValues$9({}, options), {
    flush: (_a2 = void 0) != null ? _a2 : "sync"
  }));
  return /* @__PURE__ */ readonly(result);
}
var _a;
const isClient = typeof window !== "undefined";
const isString = (val) => typeof val === "string";
const noop = () => {
};
const isIOS = isClient && ((_a = window == null ? void 0 : window.navigator) == null ? void 0 : _a.userAgent) && /iP(ad|hone|od)/.test(window.navigator.userAgent);
function resolveUnref(r) {
  return typeof r === "function" ? r() : unref(r);
}
function createFilterWrapper(filter, fn2) {
  function wrapper(...args) {
    return new Promise((resolve2, reject) => {
      Promise.resolve(filter(() => fn2.apply(this, args), { fn: fn2, thisArg: this, args })).then(resolve2).catch(reject);
    });
  }
  return wrapper;
}
function debounceFilter(ms, options = {}) {
  let timer;
  let maxTimer;
  let lastRejector = noop;
  const _clearTimeout = (timer2) => {
    clearTimeout(timer2);
    lastRejector();
    lastRejector = noop;
  };
  const filter = (invoke) => {
    const duration = resolveUnref(ms);
    const maxDuration = resolveUnref(options.maxWait);
    if (timer)
      _clearTimeout(timer);
    if (duration <= 0 || maxDuration !== void 0 && maxDuration <= 0) {
      if (maxTimer) {
        _clearTimeout(maxTimer);
        maxTimer = null;
      }
      return Promise.resolve(invoke());
    }
    return new Promise((resolve2, reject) => {
      lastRejector = options.rejectOnCancel ? reject : resolve2;
      if (maxDuration && !maxTimer) {
        maxTimer = setTimeout(() => {
          if (timer)
            _clearTimeout(timer);
          maxTimer = null;
          resolve2(invoke());
        }, maxDuration);
      }
      timer = setTimeout(() => {
        if (maxTimer)
          _clearTimeout(maxTimer);
        maxTimer = null;
        resolve2(invoke());
      }, duration);
    });
  };
  return filter;
}
function identity(arg) {
  return arg;
}
function tryOnScopeDispose(fn2) {
  if (getCurrentScope()) {
    onScopeDispose(fn2);
    return true;
  }
  return false;
}
function useDebounceFn(fn2, ms = 200, options = {}) {
  return createFilterWrapper(debounceFilter(ms, options), fn2);
}
function tryOnMounted(fn2, sync = true) {
  if (getCurrentInstance())
    onMounted(fn2);
  else if (sync)
    fn2();
  else
    nextTick(fn2);
}
function useTimeoutFn(cb, interval, options = {}) {
  const {
    immediate = true
  } = options;
  const isPending = /* @__PURE__ */ ref(false);
  let timer = null;
  function clear() {
    if (timer) {
      clearTimeout(timer);
      timer = null;
    }
  }
  function stop() {
    isPending.value = false;
    clear();
  }
  function start(...args) {
    clear();
    isPending.value = true;
    timer = setTimeout(() => {
      isPending.value = false;
      timer = null;
      cb(...args);
    }, resolveUnref(interval));
  }
  if (immediate) {
    isPending.value = true;
    if (isClient)
      start();
  }
  tryOnScopeDispose(stop);
  return {
    isPending: /* @__PURE__ */ readonly(isPending),
    start,
    stop
  };
}
function unrefElement(elRef) {
  var _a2;
  const plain = resolveUnref(elRef);
  return (_a2 = plain == null ? void 0 : plain.$el) != null ? _a2 : plain;
}
const defaultWindow = isClient ? window : void 0;
function useEventListener(...args) {
  let target;
  let events;
  let listeners;
  let options;
  if (isString(args[0]) || Array.isArray(args[0])) {
    [events, listeners, options] = args;
    target = defaultWindow;
  } else {
    [target, events, listeners, options] = args;
  }
  if (!target)
    return noop;
  if (!Array.isArray(events))
    events = [events];
  if (!Array.isArray(listeners))
    listeners = [listeners];
  const cleanups = [];
  const cleanup = () => {
    cleanups.forEach((fn2) => fn2());
    cleanups.length = 0;
  };
  const register = (el, event, listener, options2) => {
    el.addEventListener(event, listener, options2);
    return () => el.removeEventListener(event, listener, options2);
  };
  const stopWatch = watch(() => [unrefElement(target), resolveUnref(options)], ([el, options2]) => {
    cleanup();
    if (!el)
      return;
    cleanups.push(...events.flatMap((event) => {
      return listeners.map((listener) => register(el, event, listener, options2));
    }));
  }, { immediate: true, flush: "post" });
  const stop = () => {
    stopWatch();
    cleanup();
  };
  tryOnScopeDispose(stop);
  return stop;
}
let _iOSWorkaround = false;
function onClickOutside(target, handler, options = {}) {
  const { window: window2 = defaultWindow, ignore = [], capture = true, detectIframe = false } = options;
  if (!window2)
    return;
  if (isIOS && !_iOSWorkaround) {
    _iOSWorkaround = true;
    Array.from(window2.document.body.children).forEach((el) => el.addEventListener("click", noop));
  }
  let shouldListen = true;
  const shouldIgnore = (event) => {
    return ignore.some((target2) => {
      if (typeof target2 === "string") {
        return Array.from(window2.document.querySelectorAll(target2)).some((el) => el === event.target || event.composedPath().includes(el));
      } else {
        const el = unrefElement(target2);
        return el && (event.target === el || event.composedPath().includes(el));
      }
    });
  };
  const listener = (event) => {
    const el = unrefElement(target);
    if (!el || el === event.target || event.composedPath().includes(el))
      return;
    if (event.detail === 0)
      shouldListen = !shouldIgnore(event);
    if (!shouldListen) {
      shouldListen = true;
      return;
    }
    handler(event);
  };
  const cleanup = [
    useEventListener(window2, "click", listener, { passive: true, capture }),
    useEventListener(window2, "pointerdown", (e) => {
      const el = unrefElement(target);
      if (el)
        shouldListen = !e.composedPath().includes(el) && !shouldIgnore(e);
    }, { passive: true }),
    detectIframe && useEventListener(window2, "blur", (event) => {
      var _a2;
      const el = unrefElement(target);
      if (((_a2 = window2.document.activeElement) == null ? void 0 : _a2.tagName) === "IFRAME" && !(el == null ? void 0 : el.contains(window2.document.activeElement)))
        handler(event);
    })
  ].filter(Boolean);
  const stop = () => cleanup.forEach((fn2) => fn2());
  return stop;
}
function useSupported(callback, sync = false) {
  const isSupported = /* @__PURE__ */ ref();
  const update = () => isSupported.value = Boolean(callback());
  update();
  tryOnMounted(update, sync);
  return isSupported;
}
const _global = typeof globalThis !== "undefined" ? globalThis : typeof window !== "undefined" ? window : typeof global !== "undefined" ? global : typeof self !== "undefined" ? self : {};
const globalKey = "__vueuse_ssr_handlers__";
_global[globalKey] = _global[globalKey] || {};
var __getOwnPropSymbols$g = Object.getOwnPropertySymbols;
var __hasOwnProp$g = Object.prototype.hasOwnProperty;
var __propIsEnum$g = Object.prototype.propertyIsEnumerable;
var __objRest$2 = (source, exclude) => {
  var target = {};
  for (var prop in source)
    if (__hasOwnProp$g.call(source, prop) && exclude.indexOf(prop) < 0)
      target[prop] = source[prop];
  if (source != null && __getOwnPropSymbols$g)
    for (var prop of __getOwnPropSymbols$g(source)) {
      if (exclude.indexOf(prop) < 0 && __propIsEnum$g.call(source, prop))
        target[prop] = source[prop];
    }
  return target;
};
function useResizeObserver(target, callback, options = {}) {
  const _a2 = options, { window: window2 = defaultWindow } = _a2, observerOptions = __objRest$2(_a2, ["window"]);
  let observer;
  const isSupported = useSupported(() => window2 && "ResizeObserver" in window2);
  const cleanup = () => {
    if (observer) {
      observer.disconnect();
      observer = void 0;
    }
  };
  const stopWatch = watch(() => unrefElement(target), (el) => {
    cleanup();
    if (isSupported.value && window2 && el) {
      observer = new ResizeObserver(callback);
      observer.observe(el, observerOptions);
    }
  }, { immediate: true, flush: "post" });
  const stop = () => {
    cleanup();
    stopWatch();
  };
  tryOnScopeDispose(stop);
  return {
    isSupported,
    stop
  };
}
var __getOwnPropSymbols$8 = Object.getOwnPropertySymbols;
var __hasOwnProp$8 = Object.prototype.hasOwnProperty;
var __propIsEnum$8 = Object.prototype.propertyIsEnumerable;
var __objRest$1 = (source, exclude) => {
  var target = {};
  for (var prop in source)
    if (__hasOwnProp$8.call(source, prop) && exclude.indexOf(prop) < 0)
      target[prop] = source[prop];
  if (source != null && __getOwnPropSymbols$8)
    for (var prop of __getOwnPropSymbols$8(source)) {
      if (exclude.indexOf(prop) < 0 && __propIsEnum$8.call(source, prop))
        target[prop] = source[prop];
    }
  return target;
};
function useMutationObserver(target, callback, options = {}) {
  const _a2 = options, { window: window2 = defaultWindow } = _a2, mutationOptions = __objRest$1(_a2, ["window"]);
  let observer;
  const isSupported = useSupported(() => window2 && "MutationObserver" in window2);
  const cleanup = () => {
    if (observer) {
      observer.disconnect();
      observer = void 0;
    }
  };
  const stopWatch = watch(() => unrefElement(target), (el) => {
    cleanup();
    if (isSupported.value && window2 && el) {
      observer = new MutationObserver(callback);
      observer.observe(el, mutationOptions);
    }
  }, { immediate: true });
  const stop = () => {
    cleanup();
    stopWatch();
  };
  tryOnScopeDispose(stop);
  return {
    isSupported,
    stop
  };
}
var SwipeDirection;
(function(SwipeDirection2) {
  SwipeDirection2["UP"] = "UP";
  SwipeDirection2["RIGHT"] = "RIGHT";
  SwipeDirection2["DOWN"] = "DOWN";
  SwipeDirection2["LEFT"] = "LEFT";
  SwipeDirection2["NONE"] = "NONE";
})(SwipeDirection || (SwipeDirection = {}));
var __defProp = Object.defineProperty;
var __getOwnPropSymbols = Object.getOwnPropertySymbols;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __propIsEnum = Object.prototype.propertyIsEnumerable;
var __defNormalProp = (obj, key, value) => key in obj ? __defProp(obj, key, { enumerable: true, configurable: true, writable: true, value }) : obj[key] = value;
var __spreadValues = (a, b) => {
  for (var prop in b || (b = {}))
    if (__hasOwnProp.call(b, prop))
      __defNormalProp(a, prop, b[prop]);
  if (__getOwnPropSymbols)
    for (var prop of __getOwnPropSymbols(b)) {
      if (__propIsEnum.call(b, prop))
        __defNormalProp(a, prop, b[prop]);
    }
  return a;
};
const _TransitionPresets = {
  easeInSine: [0.12, 0, 0.39, 0],
  easeOutSine: [0.61, 1, 0.88, 1],
  easeInOutSine: [0.37, 0, 0.63, 1],
  easeInQuad: [0.11, 0, 0.5, 0],
  easeOutQuad: [0.5, 1, 0.89, 1],
  easeInOutQuad: [0.45, 0, 0.55, 1],
  easeInCubic: [0.32, 0, 0.67, 0],
  easeOutCubic: [0.33, 1, 0.68, 1],
  easeInOutCubic: [0.65, 0, 0.35, 1],
  easeInQuart: [0.5, 0, 0.75, 0],
  easeOutQuart: [0.25, 1, 0.5, 1],
  easeInOutQuart: [0.76, 0, 0.24, 1],
  easeInQuint: [0.64, 0, 0.78, 0],
  easeOutQuint: [0.22, 1, 0.36, 1],
  easeInOutQuint: [0.83, 0, 0.17, 1],
  easeInExpo: [0.7, 0, 0.84, 0],
  easeOutExpo: [0.16, 1, 0.3, 1],
  easeInOutExpo: [0.87, 0, 0.13, 1],
  easeInCirc: [0.55, 0, 1, 0.45],
  easeOutCirc: [0, 0.55, 0.45, 1],
  easeInOutCirc: [0.85, 0, 0.15, 1],
  easeInBack: [0.36, 0, 0.66, -0.56],
  easeOutBack: [0.34, 1.56, 0.64, 1],
  easeInOutBack: [0.68, -0.6, 0.32, 1.6]
};
__spreadValues({
  linear: identity
}, _TransitionPresets);
class ElementPlusError extends Error {
  constructor(m) {
    super(m);
    this.name = "ElementPlusError";
  }
}
function throwError(scope, m) {
  throw new ElementPlusError(`[${scope}] ${m}`);
}
function debugWarn(scope, message) {
}
const classNameToArray = (cls = "") => cls.split(" ").filter((item) => !!item.trim());
const hasClass = (el, cls) => {
  if (!el || !cls)
    return false;
  if (cls.includes(" "))
    throw new Error("className should not contain space.");
  return el.classList.contains(cls);
};
const addClass = (el, cls) => {
  if (!el || !cls.trim())
    return;
  el.classList.add(...classNameToArray(cls));
};
const removeClass = (el, cls) => {
  if (!el || !cls.trim())
    return;
  el.classList.remove(...classNameToArray(cls));
};
const getStyle = (element, styleName) => {
  var _a2;
  if (!isClient || !element || !styleName)
    return "";
  let key = camelize(styleName);
  if (key === "float")
    key = "cssFloat";
  try {
    const style = element.style[key];
    if (style)
      return style;
    const computed2 = (_a2 = document.defaultView) == null ? void 0 : _a2.getComputedStyle(element, "");
    return computed2 ? computed2[key] : "";
  } catch (e) {
    return element.style[key];
  }
};
function addUnit(value, defaultUnit = "px") {
  if (!value && value !== 0)
    return "";
  if (isNumber(value) || isStringNumber(value)) {
    return `${value}${defaultUnit}`;
  } else if (isString$1(value)) {
    return value;
  }
}
const __default__$c = /* @__PURE__ */ defineComponent({
  name: "ElIcon",
  inheritAttrs: false
});
const _sfc_main$m = /* @__PURE__ */ defineComponent({
  ...__default__$c,
  props: iconProps,
  setup(__props) {
    const props = __props;
    const ns = useNamespace("icon");
    const style = computed(() => {
      const { size, color } = props;
      const fontSize = addUnit(size);
      if (!fontSize && !color)
        return {};
      return {
        fontSize,
        "--color": color
      };
    });
    return (_ctx, _cache) => {
      return openBlock(), createElementBlock("i", mergeProps({
        class: unref(ns).b(),
        style: unref(style)
      }, _ctx.$attrs), [
        renderSlot(_ctx.$slots, "default")
      ], 16);
    };
  }
});
var Icon = /* @__PURE__ */ _export_sfc$1(_sfc_main$m, [["__file", "icon.vue"]]);
const withInstall = (main, extra) => {
  main.install = (app) => {
    for (const comp of [main, ...Object.values(extra != null ? extra : {})]) {
      app.component(comp.name, comp);
    }
  };
  if (extra) {
    for (const [key, comp] of Object.entries(extra)) {
      main[key] = comp;
    }
  }
  return main;
};
const withNoopInstall = (component) => {
  component.install = NOOP;
  return component;
};
const ElIcon = withInstall(Icon);
const buttonGroupContextKey = /* @__PURE__ */ Symbol("buttonGroupContextKey");
const useDeprecated = ({ from, replacement, scope, version: version2, ref: ref2, type = "API" }, condition) => {
  watch(() => unref(condition), (val) => {
  }, {
    immediate: true
  });
};
const configProviderContextKey = /* @__PURE__ */ Symbol();
const initial = {
  current: 0
};
const zIndex = /* @__PURE__ */ ref(0);
const defaultInitialZIndex = 2e3;
const ZINDEX_INJECTION_KEY = /* @__PURE__ */ Symbol("elZIndexContextKey");
const zIndexContextKey = /* @__PURE__ */ Symbol("zIndexContextKey");
const useZIndex = (zIndexOverrides) => {
  const increasingInjection = getCurrentInstance() ? inject(ZINDEX_INJECTION_KEY, initial) : initial;
  const zIndexInjection = getCurrentInstance() ? inject(zIndexContextKey, void 0) : void 0;
  const initialZIndex = computed(() => {
    const zIndexFromInjection = unref(zIndexInjection);
    return isNumber(zIndexFromInjection) ? zIndexFromInjection : defaultInitialZIndex;
  });
  const currentZIndex = computed(() => initialZIndex.value + zIndex.value);
  const nextZIndex = () => {
    increasingInjection.current++;
    zIndex.value = increasingInjection.current;
    return currentZIndex.value;
  };
  if (!isClient && !inject(ZINDEX_INJECTION_KEY)) ;
  return {
    initialZIndex,
    currentZIndex,
    nextZIndex
  };
};
var English = {
  name: "en",
  el: {
    breadcrumb: {
      label: "Breadcrumb"
    },
    colorpicker: {
      confirm: "OK",
      clear: "Clear",
      defaultLabel: "color picker",
      description: "current color is {color}. press enter to select a new color.",
      alphaLabel: "pick alpha value",
      alphaDescription: "alpha {alpha}, current color is {color}",
      hueLabel: "pick hue value",
      hueDescription: "hue {hue}, current color is {color}",
      svLabel: "pick saturation and brightness value",
      svDescription: "saturation {saturation}, brightness {brightness}, current color is {color}",
      predefineDescription: "select {value} as the color"
    },
    datepicker: {
      now: "Now",
      today: "Today",
      cancel: "Cancel",
      clear: "Clear",
      confirm: "OK",
      dateTablePrompt: "Use the arrow keys and enter to select the day of the month",
      monthTablePrompt: "Use the arrow keys and enter to select the month",
      yearTablePrompt: "Use the arrow keys and enter to select the year",
      selectedDate: "Selected date",
      selectDate: "Select date",
      selectTime: "Select time",
      startDate: "Start Date",
      startTime: "Start Time",
      endDate: "End Date",
      endTime: "End Time",
      prevYear: "Previous Year",
      nextYear: "Next Year",
      prevMonth: "Previous Month",
      nextMonth: "Next Month",
      year: "",
      month1: "January",
      month2: "February",
      month3: "March",
      month4: "April",
      month5: "May",
      month6: "June",
      month7: "July",
      month8: "August",
      month9: "September",
      month10: "October",
      month11: "November",
      month12: "December",
      weeks: {
        sun: "Sun",
        mon: "Mon",
        tue: "Tue",
        wed: "Wed",
        thu: "Thu",
        fri: "Fri",
        sat: "Sat"
      },
      weeksFull: {
        sun: "Sunday",
        mon: "Monday",
        tue: "Tuesday",
        wed: "Wednesday",
        thu: "Thursday",
        fri: "Friday",
        sat: "Saturday"
      },
      months: {
        jan: "Jan",
        feb: "Feb",
        mar: "Mar",
        apr: "Apr",
        may: "May",
        jun: "Jun",
        jul: "Jul",
        aug: "Aug",
        sep: "Sep",
        oct: "Oct",
        nov: "Nov",
        dec: "Dec"
      }
    },
    inputNumber: {
      decrease: "decrease number",
      increase: "increase number"
    },
    select: {
      loading: "Loading",
      noMatch: "No matching data",
      noData: "No data",
      placeholder: "Select"
    },
    mention: {
      loading: "Loading"
    },
    dropdown: {
      toggleDropdown: "Toggle Dropdown"
    },
    cascader: {
      noMatch: "No matching data",
      loading: "Loading",
      placeholder: "Select",
      noData: "No data"
    },
    pagination: {
      goto: "Go to",
      pagesize: "/page",
      total: "Total {total}",
      pageClassifier: "",
      page: "Page",
      prev: "Go to previous page",
      next: "Go to next page",
      currentPage: "page {pager}",
      prevPages: "Previous {pager} pages",
      nextPages: "Next {pager} pages",
      deprecationWarning: "Deprecated usages detected, please refer to the el-pagination documentation for more details"
    },
    dialog: {
      close: "Close this dialog"
    },
    drawer: {
      close: "Close this dialog"
    },
    messagebox: {
      title: "Message",
      confirm: "OK",
      cancel: "Cancel",
      error: "Illegal input",
      close: "Close this dialog"
    },
    upload: {
      deleteTip: "press delete to remove",
      delete: "Delete",
      preview: "Preview",
      continue: "Continue"
    },
    slider: {
      defaultLabel: "slider between {min} and {max}",
      defaultRangeStartLabel: "pick start value",
      defaultRangeEndLabel: "pick end value"
    },
    table: {
      emptyText: "No Data",
      confirmFilter: "Confirm",
      resetFilter: "Reset",
      clearFilter: "All",
      sumText: "Sum"
    },
    tour: {
      next: "Next",
      previous: "Previous",
      finish: "Finish",
      close: "Close this dialog"
    },
    tree: {
      emptyText: "No Data"
    },
    transfer: {
      noMatch: "No matching data",
      noData: "No data",
      titles: ["List 1", "List 2"],
      filterPlaceholder: "Enter keyword",
      noCheckedFormat: "{total} items",
      hasCheckedFormat: "{checked}/{total} checked"
    },
    image: {
      error: "FAILED"
    },
    pageHeader: {
      title: "Back"
    },
    popconfirm: {
      confirmButtonText: "Yes",
      cancelButtonText: "No"
    },
    carousel: {
      leftArrow: "Carousel arrow left",
      rightArrow: "Carousel arrow right",
      indicator: "Carousel switch to index {index}"
    }
  }
};
const buildTranslator = (locale) => (path, option) => translate(path, option, unref(locale));
const translate = (path, option, locale) => get(locale, path, path).replace(/\{(\w+)\}/g, (_, key) => {
  var _a2;
  return `${(_a2 = option == null ? void 0 : option[key]) != null ? _a2 : `{${key}}`}`;
});
const buildLocaleContext = (locale) => {
  const lang = computed(() => unref(locale).name);
  const localeRef = /* @__PURE__ */ isRef(locale) ? locale : /* @__PURE__ */ ref(locale);
  return {
    lang,
    locale: localeRef,
    t: buildTranslator(locale)
  };
};
const localeContextKey = /* @__PURE__ */ Symbol("localeContextKey");
const useLocale = (localeOverrides) => {
  const locale = inject(localeContextKey, /* @__PURE__ */ ref());
  return buildLocaleContext(computed(() => locale.value || English));
};
const componentSizes = ["", "default", "small", "large"];
const useSizeProp = buildProp({
  type: String,
  values: componentSizes,
  required: false
});
const SIZE_INJECTION_KEY = /* @__PURE__ */ Symbol("size");
const useGlobalSize = () => {
  const injectedSize = inject(SIZE_INJECTION_KEY, {});
  return computed(() => {
    return unref(injectedSize.size) || "";
  });
};
const emptyValuesContextKey = /* @__PURE__ */ Symbol("emptyValuesContextKey");
const DEFAULT_EMPTY_VALUES = ["", void 0, null];
const DEFAULT_VALUE_ON_CLEAR = void 0;
const useEmptyValuesProps = buildProps({
  emptyValues: Array,
  valueOnClear: {
    type: definePropType([
      String,
      Number,
      Boolean,
      Function
    ]),
    default: void 0,
    validator: (val) => {
      val = isFunction$1(val) ? val() : val;
      if (isArray$1(val)) {
        return val.every((item) => !item);
      }
      return !val;
    }
  }
});
const useEmptyValues = (props, defaultValue) => {
  const config = getCurrentInstance() ? inject(emptyValuesContextKey, /* @__PURE__ */ ref({})) : /* @__PURE__ */ ref({});
  const emptyValues = computed(() => props.emptyValues || config.value.emptyValues || DEFAULT_EMPTY_VALUES);
  const valueOnClear = computed(() => {
    if (isFunction$1(props.valueOnClear)) {
      return props.valueOnClear();
    } else if (props.valueOnClear !== void 0) {
      return props.valueOnClear;
    } else if (isFunction$1(config.value.valueOnClear)) {
      return config.value.valueOnClear();
    } else if (config.value.valueOnClear !== void 0) {
      return config.value.valueOnClear;
    }
    return DEFAULT_VALUE_ON_CLEAR;
  });
  const isEmptyValue = (value) => {
    let result = true;
    if (isArray$1(value)) {
      result = emptyValues.value.some((emptyValue) => {
        return isEqual(value, emptyValue);
      });
    } else {
      result = emptyValues.value.includes(value);
    }
    return result;
  };
  if (!isEmptyValue(valueOnClear.value)) ;
  return {
    emptyValues,
    valueOnClear,
    isEmptyValue
  };
};
const globalConfig = /* @__PURE__ */ ref();
function useGlobalConfig(key, defaultValue = void 0) {
  const config = getCurrentInstance() ? inject(configProviderContextKey, globalConfig) : globalConfig;
  if (key) {
    return computed(() => {
      var _a2, _b;
      return (_b = (_a2 = config.value) == null ? void 0 : _a2[key]) != null ? _b : defaultValue;
    });
  } else {
    return config;
  }
}
const defaultIdInjection = {
  prefix: Math.floor(Math.random() * 1e4),
  current: 0
};
const ID_INJECTION_KEY = /* @__PURE__ */ Symbol("elIdInjection");
const useIdInjection = () => {
  return getCurrentInstance() ? inject(ID_INJECTION_KEY, defaultIdInjection) : defaultIdInjection;
};
const useId = (deterministicId) => {
  const idInjection = useIdInjection();
  const namespace = useGetDerivedNamespace();
  const idRef = computedEager(() => unref(deterministicId) || `${namespace.value}-id-${idInjection.prefix}-${idInjection.current++}`);
  return idRef;
};
const formContextKey = /* @__PURE__ */ Symbol("formContextKey");
const formItemContextKey = /* @__PURE__ */ Symbol("formItemContextKey");
const useFormItem = () => {
  const form = inject(formContextKey, void 0);
  const formItem = inject(formItemContextKey, void 0);
  return {
    form,
    formItem
  };
};
const useFormItemInputId = (props, {
  formItemContext,
  disableIdGeneration,
  disableIdManagement
}) => {
  if (!disableIdGeneration) {
    disableIdGeneration = /* @__PURE__ */ ref(false);
  }
  if (!disableIdManagement) {
    disableIdManagement = /* @__PURE__ */ ref(false);
  }
  const instance = getCurrentInstance();
  const inLabel = () => {
    let parent = instance == null ? void 0 : instance.parent;
    while (parent) {
      if (parent.type.name === "ElFormItem") {
        return false;
      }
      if (parent.type.name === "ElLabelWrap") {
        return true;
      }
      parent = parent.parent;
    }
    return false;
  };
  const inputId = /* @__PURE__ */ ref();
  let idUnwatch = void 0;
  const isLabeledByFormItem = computed(() => {
    var _a2;
    return !!(!(props.label || props.ariaLabel) && formItemContext && formItemContext.inputIds && ((_a2 = formItemContext.inputIds) == null ? void 0 : _a2.length) <= 1);
  });
  onMounted(() => {
    idUnwatch = watch([/* @__PURE__ */ toRef(props, "id"), disableIdGeneration], ([id, disableIdGeneration2]) => {
      const newId = id != null ? id : !disableIdGeneration2 ? useId().value : void 0;
      if (newId !== inputId.value) {
        if ((formItemContext == null ? void 0 : formItemContext.removeInputId) && !inLabel()) {
          inputId.value && formItemContext.removeInputId(inputId.value);
          if (!(disableIdManagement == null ? void 0 : disableIdManagement.value) && !disableIdGeneration2 && newId) {
            formItemContext.addInputId(newId);
          }
        }
        inputId.value = newId;
      }
    }, { immediate: true });
  });
  onUnmounted(() => {
    idUnwatch && idUnwatch();
    if (formItemContext == null ? void 0 : formItemContext.removeInputId) {
      inputId.value && formItemContext.removeInputId(inputId.value);
    }
  });
  return {
    isLabeledByFormItem,
    inputId
  };
};
const useProp = (name) => {
  const vm = getCurrentInstance();
  return computed(() => {
    var _a2, _b;
    return (_b = (_a2 = vm == null ? void 0 : vm.proxy) == null ? void 0 : _a2.$props) == null ? void 0 : _b[name];
  });
};
const useFormSize = (fallback, ignore = {}) => {
  const emptyRef = /* @__PURE__ */ ref(void 0);
  const size = ignore.prop ? emptyRef : useProp("size");
  const globalConfig2 = ignore.global ? emptyRef : useGlobalSize();
  const form = ignore.form ? { size: void 0 } : inject(formContextKey, void 0);
  const formItem = ignore.formItem ? { size: void 0 } : inject(formItemContextKey, void 0);
  return computed(() => size.value || unref(fallback) || (formItem == null ? void 0 : formItem.size) || (form == null ? void 0 : form.size) || globalConfig2.value || "");
};
const useFormDisabled = (fallback) => {
  const disabled = useProp("disabled");
  const form = inject(formContextKey, void 0);
  return computed(() => disabled.value || unref(fallback) || (form == null ? void 0 : form.disabled) || false);
};
const useButton = (props, emit2) => {
  useDeprecated({
    from: "type.text",
    replacement: "link",
    version: "3.0.0",
    scope: "props",
    ref: "https://element-plus.org/en-US/component/button.html#button-attributes"
  }, computed(() => props.type === "text"));
  const buttonGroupContext = inject(buttonGroupContextKey, void 0);
  const globalConfig2 = useGlobalConfig("button");
  const { form } = useFormItem();
  const _size = useFormSize(computed(() => buttonGroupContext == null ? void 0 : buttonGroupContext.size));
  const _disabled = useFormDisabled();
  const _ref = /* @__PURE__ */ ref();
  const slots = useSlots();
  const _type = computed(() => {
    var _a2;
    return props.type || (buttonGroupContext == null ? void 0 : buttonGroupContext.type) || ((_a2 = globalConfig2.value) == null ? void 0 : _a2.type) || "";
  });
  const autoInsertSpace = computed(() => {
    var _a2, _b, _c;
    return (_c = (_b = props.autoInsertSpace) != null ? _b : (_a2 = globalConfig2.value) == null ? void 0 : _a2.autoInsertSpace) != null ? _c : false;
  });
  const _plain = computed(() => {
    var _a2, _b, _c;
    return (_c = (_b = props.plain) != null ? _b : (_a2 = globalConfig2.value) == null ? void 0 : _a2.plain) != null ? _c : false;
  });
  const _round = computed(() => {
    var _a2, _b, _c;
    return (_c = (_b = props.round) != null ? _b : (_a2 = globalConfig2.value) == null ? void 0 : _a2.round) != null ? _c : false;
  });
  const _text = computed(() => {
    var _a2, _b, _c;
    return (_c = (_b = props.text) != null ? _b : (_a2 = globalConfig2.value) == null ? void 0 : _a2.text) != null ? _c : false;
  });
  const _props = computed(() => {
    if (props.tag === "button") {
      return {
        ariaDisabled: _disabled.value || props.loading,
        disabled: _disabled.value || props.loading,
        autofocus: props.autofocus,
        type: props.nativeType
      };
    }
    return {};
  });
  const shouldAddSpace = computed(() => {
    var _a2;
    const defaultSlot = (_a2 = slots.default) == null ? void 0 : _a2.call(slots);
    if (autoInsertSpace.value && (defaultSlot == null ? void 0 : defaultSlot.length) === 1) {
      const slot = defaultSlot[0];
      if ((slot == null ? void 0 : slot.type) === Text) {
        const text = slot.children;
        return new RegExp("^\\p{Unified_Ideograph}{2}$", "u").test(text.trim());
      }
    }
    return false;
  });
  const handleClick = (evt) => {
    if (_disabled.value || props.loading) {
      evt.stopPropagation();
      return;
    }
    if (props.nativeType === "reset") {
      form == null ? void 0 : form.resetFields();
    }
    emit2("click", evt);
  };
  return {
    _disabled,
    _size,
    _type,
    _ref,
    _props,
    _plain,
    _round,
    _text,
    shouldAddSpace,
    handleClick
  };
};
var _sfc_main6 = /* @__PURE__ */ defineComponent({
  name: "ArrowDown",
  __name: "arrow-down",
  setup(__props) {
    return (_ctx, _cache) => (openBlock(), createElementBlock("svg", {
      xmlns: "http://www.w3.org/2000/svg",
      viewBox: "0 0 1024 1024"
    }, [
      createBaseVNode("path", {
        fill: "currentColor",
        d: "M831.872 340.864 512 652.672 192.128 340.864a30.59 30.59 0 0 0-42.752 0 29.12 29.12 0 0 0 0 41.6L489.664 714.24a32 32 0 0 0 44.672 0l340.288-331.712a29.12 29.12 0 0 0 0-41.728 30.59 30.59 0 0 0-42.752 0z"
      })
    ]));
  }
}), arrow_down_default = _sfc_main6;
var _sfc_main10 = /* @__PURE__ */ defineComponent({
  name: "ArrowRight",
  __name: "arrow-right",
  setup(__props) {
    return (_ctx, _cache) => (openBlock(), createElementBlock("svg", {
      xmlns: "http://www.w3.org/2000/svg",
      viewBox: "0 0 1024 1024"
    }, [
      createBaseVNode("path", {
        fill: "currentColor",
        d: "M340.864 149.312a30.59 30.59 0 0 0 0 42.752L652.736 512 340.864 831.872a30.59 30.59 0 0 0 0 42.752 29.12 29.12 0 0 0 41.728 0L714.24 534.336a32 32 0 0 0 0-44.672L382.592 149.376a29.12 29.12 0 0 0-41.728 0z"
      })
    ]));
  }
}), arrow_right_default = _sfc_main10;
var _sfc_main24 = /* @__PURE__ */ defineComponent({
  name: "Box",
  __name: "box",
  setup(__props) {
    return (_ctx, _cache) => (openBlock(), createElementBlock("svg", {
      xmlns: "http://www.w3.org/2000/svg",
      viewBox: "0 0 1024 1024"
    }, [
      createBaseVNode("path", {
        fill: "currentColor",
        d: "M317.056 128 128 344.064V896h768V344.064L706.944 128zm-14.528-64h418.944a32 32 0 0 1 24.064 10.88l206.528 236.096A32 32 0 0 1 960 332.032V928a32 32 0 0 1-32 32H96a32 32 0 0 1-32-32V332.032a32 32 0 0 1 7.936-21.12L278.4 75.008A32 32 0 0 1 302.528 64"
      }),
      createBaseVNode("path", {
        fill: "currentColor",
        d: "M64 320h896v64H64z"
      }),
      createBaseVNode("path", {
        fill: "currentColor",
        d: "M448 327.872V640h128V327.872L526.08 128h-28.16zM448 64h128l64 256v352a32 32 0 0 1-32 32H416a32 32 0 0 1-32-32V320z"
      })
    ]));
  }
}), box_default = _sfc_main24;
var _sfc_main43 = /* @__PURE__ */ defineComponent({
  name: "Check",
  __name: "check",
  setup(__props) {
    return (_ctx, _cache) => (openBlock(), createElementBlock("svg", {
      xmlns: "http://www.w3.org/2000/svg",
      viewBox: "0 0 1024 1024"
    }, [
      createBaseVNode("path", {
        fill: "currentColor",
        d: "M406.656 706.944 195.84 496.256a32 32 0 1 0-45.248 45.248l256 256 512-512a32 32 0 0 0-45.248-45.248L406.592 706.944z"
      })
    ]));
  }
}), check_default = _sfc_main43;
var _sfc_main49 = /* @__PURE__ */ defineComponent({
  name: "CircleCheck",
  __name: "circle-check",
  setup(__props) {
    return (_ctx, _cache) => (openBlock(), createElementBlock("svg", {
      xmlns: "http://www.w3.org/2000/svg",
      viewBox: "0 0 1024 1024"
    }, [
      createBaseVNode("path", {
        fill: "currentColor",
        d: "M512 896a384 384 0 1 0 0-768 384 384 0 0 0 0 768m0 64a448 448 0 1 1 0-896 448 448 0 0 1 0 896"
      }),
      createBaseVNode("path", {
        fill: "currentColor",
        d: "M745.344 361.344a32 32 0 0 1 45.312 45.312l-288 288a32 32 0 0 1-45.312 0l-160-160a32 32 0 1 1 45.312-45.312L480 626.752z"
      })
    ]));
  }
}), circle_check_default = _sfc_main49;
var _sfc_main51 = /* @__PURE__ */ defineComponent({
  name: "CircleClose",
  __name: "circle-close",
  setup(__props) {
    return (_ctx, _cache) => (openBlock(), createElementBlock("svg", {
      xmlns: "http://www.w3.org/2000/svg",
      viewBox: "0 0 1024 1024"
    }, [
      createBaseVNode("path", {
        fill: "currentColor",
        d: "m466.752 512-90.496-90.496a32 32 0 0 1 45.248-45.248L512 466.752l90.496-90.496a32 32 0 1 1 45.248 45.248L557.248 512l90.496 90.496a32 32 0 1 1-45.248 45.248L512 557.248l-90.496 90.496a32 32 0 0 1-45.248-45.248z"
      }),
      createBaseVNode("path", {
        fill: "currentColor",
        d: "M512 896a384 384 0 1 0 0-768 384 384 0 0 0 0 768m0 64a448 448 0 1 1 0-896 448 448 0 0 1 0 896"
      })
    ]));
  }
}), circle_close_default = _sfc_main51;
var _sfc_main54 = /* @__PURE__ */ defineComponent({
  name: "Clock",
  __name: "clock",
  setup(__props) {
    return (_ctx, _cache) => (openBlock(), createElementBlock("svg", {
      xmlns: "http://www.w3.org/2000/svg",
      viewBox: "0 0 1024 1024"
    }, [
      createBaseVNode("path", {
        fill: "currentColor",
        d: "M512 896a384 384 0 1 0 0-768 384 384 0 0 0 0 768m0 64a448 448 0 1 1 0-896 448 448 0 0 1 0 896"
      }),
      createBaseVNode("path", {
        fill: "currentColor",
        d: "M480 256a32 32 0 0 1 32 32v256a32 32 0 0 1-64 0V288a32 32 0 0 1 32-32"
      }),
      createBaseVNode("path", {
        fill: "currentColor",
        d: "M480 512h256q32 0 32 32t-32 32H480q-32 0-32-32t32-32"
      })
    ]));
  }
}), clock_default = _sfc_main54;
var _sfc_main56 = /* @__PURE__ */ defineComponent({
  name: "Close",
  __name: "close",
  setup(__props) {
    return (_ctx, _cache) => (openBlock(), createElementBlock("svg", {
      xmlns: "http://www.w3.org/2000/svg",
      viewBox: "0 0 1024 1024"
    }, [
      createBaseVNode("path", {
        fill: "currentColor",
        d: "M764.288 214.592 512 466.88 259.712 214.592a31.936 31.936 0 0 0-45.12 45.12L466.752 512 214.528 764.224a31.936 31.936 0 1 0 45.12 45.184L512 557.184l252.288 252.288a31.936 31.936 0 0 0 45.12-45.12L557.12 512.064l252.288-252.352a31.936 31.936 0 1 0-45.12-45.184z"
      })
    ]));
  }
}), close_default = _sfc_main56;
var _sfc_main66 = /* @__PURE__ */ defineComponent({
  name: "Connection",
  __name: "connection",
  setup(__props) {
    return (_ctx, _cache) => (openBlock(), createElementBlock("svg", {
      xmlns: "http://www.w3.org/2000/svg",
      viewBox: "0 0 1024 1024"
    }, [
      createBaseVNode("path", {
        fill: "currentColor",
        d: "M640 384v64H448a128 128 0 0 0-128 128v128a128 128 0 0 0 128 128h320a128 128 0 0 0 128-128V576a128 128 0 0 0-64-110.848V394.88c74.56 26.368 128 97.472 128 181.056v128a192 192 0 0 1-192 192H448a192 192 0 0 1-192-192V576a192 192 0 0 1 192-192z"
      }),
      createBaseVNode("path", {
        fill: "currentColor",
        d: "M384 640v-64h192a128 128 0 0 0 128-128V320a128 128 0 0 0-128-128H256a128 128 0 0 0-128 128v128a128 128 0 0 0 64 110.848v70.272A192.06 192.06 0 0 1 64 448V320a192 192 0 0 1 192-192h320a192 192 0 0 1 192 192v128a192 192 0 0 1-192 192z"
      })
    ]));
  }
}), connection_default = _sfc_main66;
var _sfc_main77 = /* @__PURE__ */ defineComponent({
  name: "DataLine",
  __name: "data-line",
  setup(__props) {
    return (_ctx, _cache) => (openBlock(), createElementBlock("svg", {
      xmlns: "http://www.w3.org/2000/svg",
      viewBox: "0 0 1024 1024"
    }, [
      createBaseVNode("path", {
        fill: "currentColor",
        d: "M359.168 768H160a32 32 0 0 1-32-32V192H64a32 32 0 0 1 0-64h896a32 32 0 1 1 0 64h-64v544a32 32 0 0 1-32 32H665.216l110.848 192h-73.856L591.36 768H433.024L322.176 960H248.32zM832 192H192v512h640zM342.656 534.656a32 32 0 1 1-45.312-45.312L444.992 341.76l125.44 94.08L679.04 300.032a32 32 0 1 1 49.92 39.936L581.632 524.224 451.008 426.24 342.656 534.592z"
      })
    ]));
  }
}), data_line_default = _sfc_main77;
var _sfc_main80 = /* @__PURE__ */ defineComponent({
  name: "Delete",
  __name: "delete",
  setup(__props) {
    return (_ctx, _cache) => (openBlock(), createElementBlock("svg", {
      xmlns: "http://www.w3.org/2000/svg",
      viewBox: "0 0 1024 1024"
    }, [
      createBaseVNode("path", {
        fill: "currentColor",
        d: "M160 256H96a32 32 0 0 1 0-64h256V95.936a32 32 0 0 1 32-32h256a32 32 0 0 1 32 32V192h256a32 32 0 1 1 0 64h-64v672a32 32 0 0 1-32 32H192a32 32 0 0 1-32-32zm448-64v-64H416v64zM224 896h576V256H224zm192-128a32 32 0 0 1-32-32V416a32 32 0 0 1 64 0v320a32 32 0 0 1-32 32m192 0a32 32 0 0 1-32-32V416a32 32 0 0 1 64 0v320a32 32 0 0 1-32 32"
      })
    ]));
  }
}), delete_default = _sfc_main80;
var _sfc_main90 = /* @__PURE__ */ defineComponent({
  name: "Document",
  __name: "document",
  setup(__props) {
    return (_ctx, _cache) => (openBlock(), createElementBlock("svg", {
      xmlns: "http://www.w3.org/2000/svg",
      viewBox: "0 0 1024 1024"
    }, [
      createBaseVNode("path", {
        fill: "currentColor",
        d: "M832 384H576V128H192v768h640zm-26.496-64L640 154.496V320zM160 64h480l256 256v608a32 32 0 0 1-32 32H160a32 32 0 0 1-32-32V96a32 32 0 0 1 32-32m160 448h384v64H320zm0-192h160v64H320zm0 384h384v64H320z"
      })
    ]));
  }
}), document_default = _sfc_main90;
var _sfc_main91 = /* @__PURE__ */ defineComponent({
  name: "Download",
  __name: "download",
  setup(__props) {
    return (_ctx, _cache) => (openBlock(), createElementBlock("svg", {
      xmlns: "http://www.w3.org/2000/svg",
      viewBox: "0 0 1024 1024"
    }, [
      createBaseVNode("path", {
        fill: "currentColor",
        d: "M160 832h704a32 32 0 1 1 0 64H160a32 32 0 1 1 0-64m384-253.696 236.288-236.352 45.248 45.248L508.8 704 192 387.2l45.248-45.248L480 584.704V128h64z"
      })
    ]));
  }
}), download_default = _sfc_main91;
var _sfc_main93 = /* @__PURE__ */ defineComponent({
  name: "EditPen",
  __name: "edit-pen",
  setup(__props) {
    return (_ctx, _cache) => (openBlock(), createElementBlock("svg", {
      xmlns: "http://www.w3.org/2000/svg",
      viewBox: "0 0 1024 1024"
    }, [
      createBaseVNode("path", {
        fill: "currentColor",
        d: "m199.04 672.64 193.984 112 224-387.968-193.92-112-224 388.032zm-23.872 60.16 32.896 148.288 144.896-45.696zM455.04 229.248l193.92 112 56.704-98.112-193.984-112zM104.32 708.8l384-665.024 304.768 175.936L409.152 884.8h.064l-248.448 78.336zm384 254.272v-64h448v64z"
      })
    ]));
  }
}), edit_pen_default = _sfc_main93;
var _sfc_main111 = /* @__PURE__ */ defineComponent({
  name: "FolderOpened",
  __name: "folder-opened",
  setup(__props) {
    return (_ctx, _cache) => (openBlock(), createElementBlock("svg", {
      xmlns: "http://www.w3.org/2000/svg",
      viewBox: "0 0 1024 1024"
    }, [
      createBaseVNode("path", {
        fill: "currentColor",
        d: "M878.08 448H241.92l-96 384h636.16zM832 384v-64H485.76L357.504 192H128v448l57.92-231.744A32 32 0 0 1 216.96 384zm-24.96 512H96a32 32 0 0 1-32-32V160a32 32 0 0 1 32-32h287.872l128.384 128H864a32 32 0 0 1 32 32v96h23.04a32 32 0 0 1 31.04 39.744l-112 448A32 32 0 0 1 807.04 896"
      })
    ]));
  }
}), folder_opened_default = _sfc_main111;
var _sfc_main127 = /* @__PURE__ */ defineComponent({
  name: "Grid",
  __name: "grid",
  setup(__props) {
    return (_ctx, _cache) => (openBlock(), createElementBlock("svg", {
      xmlns: "http://www.w3.org/2000/svg",
      viewBox: "0 0 1024 1024"
    }, [
      createBaseVNode("path", {
        fill: "currentColor",
        d: "M640 384v256H384V384zm64 0h192v256H704zm-64 512H384V704h256zm64 0V704h192v192zm-64-768v192H384V128zm64 0h192v192H704zM320 384v256H128V384zm0 512H128V704h192zm0-768v192H128V128z"
      })
    ]));
  }
}), grid_default = _sfc_main127;
var _sfc_main133 = /* @__PURE__ */ defineComponent({
  name: "Hide",
  __name: "hide",
  setup(__props) {
    return (_ctx, _cache) => (openBlock(), createElementBlock("svg", {
      xmlns: "http://www.w3.org/2000/svg",
      viewBox: "0 0 1024 1024"
    }, [
      createBaseVNode("path", {
        fill: "currentColor",
        d: "M876.8 156.8c0-9.6-3.2-16-9.6-22.4s-12.8-9.6-22.4-9.6-16 3.2-22.4 9.6L736 220.8c-64-32-137.6-51.2-224-60.8-160 16-288 73.6-377.6 176S0 496 0 512s48 73.6 134.4 176c22.4 25.6 44.8 48 73.6 67.2l-86.4 89.6c-6.4 6.4-9.6 12.8-9.6 22.4s3.2 16 9.6 22.4 12.8 9.6 22.4 9.6 16-3.2 22.4-9.6l704-710.4c3.2-6.4 6.4-12.8 6.4-22.4m-646.4 528Q115.2 579.2 76.8 512q43.2-72 153.6-172.8C304 272 400 230.4 512 224c64 3.2 124.8 19.2 176 44.8l-54.4 54.4C598.4 300.8 560 288 512 288c-64 0-115.2 22.4-160 64s-64 96-64 160c0 48 12.8 89.6 35.2 124.8L256 707.2c-9.6-6.4-19.2-16-25.6-22.4m140.8-96Q352 555.2 352 512c0-44.8 16-83.2 48-112s67.2-48 112-48c28.8 0 54.4 6.4 73.6 19.2zM889.599 336c-12.8-16-28.8-28.8-41.6-41.6l-48 48c73.6 67.2 124.8 124.8 150.4 169.6q-43.2 72-153.6 172.8c-73.6 67.2-172.8 108.8-284.8 115.2-51.2-3.2-99.2-12.8-140.8-28.8l-48 48c57.6 22.4 118.4 38.4 188.8 44.8 160-16 288-73.6 377.6-176S1024 528 1024 512s-48.001-73.6-134.401-176"
      }),
      createBaseVNode("path", {
        fill: "currentColor",
        d: "M511.998 672c-12.8 0-25.6-3.2-38.4-6.4l-51.2 51.2c28.8 12.8 57.6 19.2 89.6 19.2 64 0 115.2-22.4 160-64 41.6-41.6 64-96 64-160 0-32-6.4-64-19.2-89.6l-51.2 51.2c3.2 12.8 6.4 25.6 6.4 38.4 0 44.8-16 83.2-48 112s-67.2 48-112 48"
      })
    ]));
  }
}), hide_default = _sfc_main133;
var _sfc_main148 = /* @__PURE__ */ defineComponent({
  name: "Link",
  __name: "link",
  setup(__props) {
    return (_ctx, _cache) => (openBlock(), createElementBlock("svg", {
      xmlns: "http://www.w3.org/2000/svg",
      viewBox: "0 0 1024 1024"
    }, [
      createBaseVNode("path", {
        fill: "currentColor",
        d: "M715.648 625.152 670.4 579.904l90.496-90.56c75.008-74.944 85.12-186.368 22.656-248.896-62.528-62.464-173.952-52.352-248.96 22.656L444.16 353.6l-45.248-45.248 90.496-90.496c100.032-99.968 251.968-110.08 339.456-22.656 87.488 87.488 77.312 239.424-22.656 339.456l-90.496 90.496zm-90.496 90.496-90.496 90.496C434.624 906.112 282.688 916.224 195.2 828.8c-87.488-87.488-77.312-239.424 22.656-339.456l90.496-90.496 45.248 45.248-90.496 90.56c-75.008 74.944-85.12 186.368-22.656 248.896 62.528 62.464 173.952 52.352 248.96-22.656l90.496-90.496zm0-362.048 45.248 45.248L398.848 670.4 353.6 625.152z"
      })
    ]));
  }
}), link_default = _sfc_main148;
var _sfc_main150 = /* @__PURE__ */ defineComponent({
  name: "Loading",
  __name: "loading",
  setup(__props) {
    return (_ctx, _cache) => (openBlock(), createElementBlock("svg", {
      xmlns: "http://www.w3.org/2000/svg",
      viewBox: "0 0 1024 1024"
    }, [
      createBaseVNode("path", {
        fill: "currentColor",
        d: "M512 64a32 32 0 0 1 32 32v192a32 32 0 0 1-64 0V96a32 32 0 0 1 32-32m0 640a32 32 0 0 1 32 32v192a32 32 0 1 1-64 0V736a32 32 0 0 1 32-32m448-192a32 32 0 0 1-32 32H736a32 32 0 1 1 0-64h192a32 32 0 0 1 32 32m-640 0a32 32 0 0 1-32 32H96a32 32 0 0 1 0-64h192a32 32 0 0 1 32 32M195.2 195.2a32 32 0 0 1 45.248 0L376.32 331.008a32 32 0 0 1-45.248 45.248L195.2 240.448a32 32 0 0 1 0-45.248m452.544 452.544a32 32 0 0 1 45.248 0L828.8 783.552a32 32 0 0 1-45.248 45.248L647.744 692.992a32 32 0 0 1 0-45.248M828.8 195.264a32 32 0 0 1 0 45.184L692.992 376.32a32 32 0 0 1-45.248-45.248l135.808-135.808a32 32 0 0 1 45.248 0m-452.544 452.48a32 32 0 0 1 0 45.248L240.448 828.8a32 32 0 0 1-45.248-45.248l135.808-135.808a32 32 0 0 1 45.248 0"
      })
    ]));
  }
}), loading_default = _sfc_main150;
var _sfc_main171 = /* @__PURE__ */ defineComponent({
  name: "Monitor",
  __name: "monitor",
  setup(__props) {
    return (_ctx, _cache) => (openBlock(), createElementBlock("svg", {
      xmlns: "http://www.w3.org/2000/svg",
      viewBox: "0 0 1024 1024"
    }, [
      createBaseVNode("path", {
        fill: "currentColor",
        d: "M544 768v128h192a32 32 0 1 1 0 64H288a32 32 0 1 1 0-64h192V768H192A128 128 0 0 1 64 640V256a128 128 0 0 1 128-128h640a128 128 0 0 1 128 128v384a128 128 0 0 1-128 128zM192 192a64 64 0 0 0-64 64v384a64 64 0 0 0 64 64h640a64 64 0 0 0 64-64V256a64 64 0 0 0-64-64z"
      })
    ]));
  }
}), monitor_default = _sfc_main171;
var _sfc_main184 = /* @__PURE__ */ defineComponent({
  name: "Odometer",
  __name: "odometer",
  setup(__props) {
    return (_ctx, _cache) => (openBlock(), createElementBlock("svg", {
      xmlns: "http://www.w3.org/2000/svg",
      viewBox: "0 0 1024 1024"
    }, [
      createBaseVNode("path", {
        fill: "currentColor",
        d: "M512 896a384 384 0 1 0 0-768 384 384 0 0 0 0 768m0 64a448 448 0 1 1 0-896 448 448 0 0 1 0 896"
      }),
      createBaseVNode("path", {
        fill: "currentColor",
        d: "M192 512a320 320 0 1 1 640 0 32 32 0 1 1-64 0 256 256 0 1 0-512 0 32 32 0 0 1-64 0"
      }),
      createBaseVNode("path", {
        fill: "currentColor",
        d: "M570.432 627.84A96 96 0 1 1 509.568 608l60.992-187.776A32 32 0 1 1 631.424 440l-60.992 187.776zM502.08 734.464a32 32 0 1 0 19.84-60.928 32 32 0 0 0-19.84 60.928"
      })
    ]));
  }
}), odometer_default = _sfc_main184;
var _sfc_main201 = /* @__PURE__ */ defineComponent({
  name: "Plus",
  __name: "plus",
  setup(__props) {
    return (_ctx, _cache) => (openBlock(), createElementBlock("svg", {
      xmlns: "http://www.w3.org/2000/svg",
      viewBox: "0 0 1024 1024"
    }, [
      createBaseVNode("path", {
        fill: "currentColor",
        d: "M480 480V128a32 32 0 0 1 64 0v352h352a32 32 0 1 1 0 64H544v352a32 32 0 1 1-64 0V544H128a32 32 0 0 1 0-64z"
      })
    ]));
  }
}), plus_default = _sfc_main201;
var _sfc_main216 = /* @__PURE__ */ defineComponent({
  name: "RefreshRight",
  __name: "refresh-right",
  setup(__props) {
    return (_ctx, _cache) => (openBlock(), createElementBlock("svg", {
      xmlns: "http://www.w3.org/2000/svg",
      viewBox: "0 0 1024 1024"
    }, [
      createBaseVNode("path", {
        fill: "currentColor",
        d: "M784.512 230.272v-50.56a32 32 0 1 1 64 0v149.056a32 32 0 0 1-32 32H667.52a32 32 0 1 1 0-64h92.992A320 320 0 1 0 524.8 833.152a320 320 0 0 0 320-320h64a384 384 0 0 1-384 384 384 384 0 0 1-384-384 384 384 0 0 1 643.712-282.88"
      })
    ]));
  }
}), refresh_right_default = _sfc_main216;
var _sfc_main225 = /* @__PURE__ */ defineComponent({
  name: "Search",
  __name: "search",
  setup(__props) {
    return (_ctx, _cache) => (openBlock(), createElementBlock("svg", {
      xmlns: "http://www.w3.org/2000/svg",
      viewBox: "0 0 1024 1024"
    }, [
      createBaseVNode("path", {
        fill: "currentColor",
        d: "m795.904 750.72 124.992 124.928a32 32 0 0 1-45.248 45.248L750.656 795.904a416 416 0 1 1 45.248-45.248zM480 832a352 352 0 1 0 0-704 352 352 0 0 0 0 704"
      })
    ]));
  }
}), search_default = _sfc_main225;
var _sfc_main231 = /* @__PURE__ */ defineComponent({
  name: "Setting",
  __name: "setting",
  setup(__props) {
    return (_ctx, _cache) => (openBlock(), createElementBlock("svg", {
      xmlns: "http://www.w3.org/2000/svg",
      viewBox: "0 0 1024 1024"
    }, [
      createBaseVNode("path", {
        fill: "currentColor",
        d: "M600.704 64a32 32 0 0 1 30.464 22.208l35.2 109.376c14.784 7.232 28.928 15.36 42.432 24.512l112.384-24.192a32 32 0 0 1 34.432 15.36L944.32 364.8a32 32 0 0 1-4.032 37.504l-77.12 85.12a357 357 0 0 1 0 49.024l77.12 85.248a32 32 0 0 1 4.032 37.504l-88.704 153.6a32 32 0 0 1-34.432 15.296L708.8 803.904c-13.44 9.088-27.648 17.28-42.368 24.512l-35.264 109.376A32 32 0 0 1 600.704 960H423.296a32 32 0 0 1-30.464-22.208L357.696 828.48a352 352 0 0 1-42.56-24.64l-112.32 24.256a32 32 0 0 1-34.432-15.36L79.68 659.2a32 32 0 0 1 4.032-37.504l77.12-85.248a357 357 0 0 1 0-48.896l-77.12-85.248A32 32 0 0 1 79.68 364.8l88.704-153.6a32 32 0 0 1 34.432-15.296l112.32 24.256c13.568-9.152 27.776-17.408 42.56-24.64l35.2-109.312A32 32 0 0 1 423.232 64H600.64zm-23.424 64H446.72l-36.352 113.088-24.512 11.968a294 294 0 0 0-34.816 20.096l-22.656 15.36-116.224-25.088-65.28 113.152 79.68 88.192-1.92 27.136a293 293 0 0 0 0 40.192l1.92 27.136-79.808 88.192 65.344 113.152 116.224-25.024 22.656 15.296a294 294 0 0 0 34.816 20.096l24.512 11.968L446.72 896h130.688l36.48-113.152 24.448-11.904a288 288 0 0 0 34.752-20.096l22.592-15.296 116.288 25.024 65.28-113.152-79.744-88.192 1.92-27.136a293 293 0 0 0 0-40.256l-1.92-27.136 79.808-88.128-65.344-113.152-116.288 24.96-22.592-15.232a288 288 0 0 0-34.752-20.096l-24.448-11.904L577.344 128zM512 320a192 192 0 1 1 0 384 192 192 0 0 1 0-384m0 64a128 128 0 1 0 0 256 128 128 0 0 0 0-256"
      })
    ]));
  }
}), setting_default = _sfc_main231;
var _sfc_main256 = /* @__PURE__ */ defineComponent({
  name: "SwitchButton",
  __name: "switch-button",
  setup(__props) {
    return (_ctx, _cache) => (openBlock(), createElementBlock("svg", {
      xmlns: "http://www.w3.org/2000/svg",
      viewBox: "0 0 1024 1024"
    }, [
      createBaseVNode("path", {
        fill: "currentColor",
        d: "M352 159.872V230.4a352 352 0 1 0 320 0v-70.528A416.128 416.128 0 0 1 512 960a416 416 0 0 1-160-800.128"
      }),
      createBaseVNode("path", {
        fill: "currentColor",
        d: "M512 64q32 0 32 32v320q0 32-32 32t-32-32V96q0-32 32-32"
      })
    ]));
  }
}), switch_button_default = _sfc_main256;
var _sfc_main264 = /* @__PURE__ */ defineComponent({
  name: "Tools",
  __name: "tools",
  setup(__props) {
    return (_ctx, _cache) => (openBlock(), createElementBlock("svg", {
      xmlns: "http://www.w3.org/2000/svg",
      viewBox: "0 0 1024 1024"
    }, [
      createBaseVNode("path", {
        fill: "currentColor",
        d: "M764.416 254.72a351.7 351.7 0 0 1 86.336 149.184H960v192.064H850.752a351.7 351.7 0 0 1-86.336 149.312l54.72 94.72-166.272 96-54.592-94.72a352.64 352.64 0 0 1-172.48 0L371.136 936l-166.272-96 54.72-94.72a351.7 351.7 0 0 1-86.336-149.312H64v-192h109.248a351.7 351.7 0 0 1 86.336-149.312L204.8 160l166.208-96h.192l54.656 94.592a352.64 352.64 0 0 1 172.48 0L652.8 64h.128L819.2 160l-54.72 94.72zM704 499.968a192 192 0 1 0-384 0 192 192 0 0 0 384 0"
      })
    ]));
  }
}), tools_default = _sfc_main264;
var _sfc_main283 = /* @__PURE__ */ defineComponent({
  name: "View",
  __name: "view",
  setup(__props) {
    return (_ctx, _cache) => (openBlock(), createElementBlock("svg", {
      xmlns: "http://www.w3.org/2000/svg",
      viewBox: "0 0 1024 1024"
    }, [
      createBaseVNode("path", {
        fill: "currentColor",
        d: "M512 160c320 0 512 352 512 352S832 864 512 864 0 512 0 512s192-352 512-352m0 64c-225.28 0-384.128 208.064-436.8 288 52.608 79.872 211.456 288 436.8 288 225.28 0 384.128-208.064 436.8-288-52.608-79.872-211.456-288-436.8-288m0 64a224 224 0 1 1 0 448 224 224 0 0 1 0-448m0 64a160.19 160.19 0 0 0-160 160c0 88.192 71.744 160 160 160s160-71.808 160-160-71.744-160-160-160"
      })
    ]));
  }
}), view_default = _sfc_main283;
const iconPropType = definePropType([
  String,
  Object,
  Function
]);
const CloseComponents = {
  Close: close_default
};
const ValidateComponentsMap = {
  validating: loading_default,
  success: circle_check_default,
  error: circle_close_default
};
const buttonTypes = [
  "default",
  "primary",
  "success",
  "warning",
  "info",
  "danger",
  "text",
  ""
];
const buttonNativeTypes = ["button", "submit", "reset"];
const buttonProps = buildProps({
  size: useSizeProp,
  disabled: Boolean,
  type: {
    type: String,
    values: buttonTypes,
    default: ""
  },
  icon: {
    type: iconPropType
  },
  nativeType: {
    type: String,
    values: buttonNativeTypes,
    default: "button"
  },
  loading: Boolean,
  loadingIcon: {
    type: iconPropType,
    default: () => loading_default
  },
  plain: {
    type: Boolean,
    default: void 0
  },
  text: {
    type: Boolean,
    default: void 0
  },
  link: Boolean,
  bg: Boolean,
  autofocus: Boolean,
  round: {
    type: Boolean,
    default: void 0
  },
  circle: Boolean,
  color: String,
  dark: Boolean,
  autoInsertSpace: {
    type: Boolean,
    default: void 0
  },
  tag: {
    type: definePropType([String, Object]),
    default: "button"
  }
});
const buttonEmits = {
  click: (evt) => evt instanceof MouseEvent
};
function bound01(n, max) {
  if (isOnePointZero(n)) {
    n = "100%";
  }
  var isPercent = isPercentage(n);
  n = max === 360 ? n : Math.min(max, Math.max(0, parseFloat(n)));
  if (isPercent) {
    n = parseInt(String(n * max), 10) / 100;
  }
  if (Math.abs(n - max) < 1e-6) {
    return 1;
  }
  if (max === 360) {
    n = (n < 0 ? n % max + max : n % max) / parseFloat(String(max));
  } else {
    n = n % max / parseFloat(String(max));
  }
  return n;
}
function clamp01(val) {
  return Math.min(1, Math.max(0, val));
}
function isOnePointZero(n) {
  return typeof n === "string" && n.indexOf(".") !== -1 && parseFloat(n) === 1;
}
function isPercentage(n) {
  return typeof n === "string" && n.indexOf("%") !== -1;
}
function boundAlpha(a) {
  a = parseFloat(a);
  if (isNaN(a) || a < 0 || a > 1) {
    a = 1;
  }
  return a;
}
function convertToPercentage(n) {
  if (n <= 1) {
    return "".concat(Number(n) * 100, "%");
  }
  return n;
}
function pad2(c) {
  return c.length === 1 ? "0" + c : String(c);
}
function rgbToRgb(r, g, b) {
  return {
    r: bound01(r, 255) * 255,
    g: bound01(g, 255) * 255,
    b: bound01(b, 255) * 255
  };
}
function rgbToHsl(r, g, b) {
  r = bound01(r, 255);
  g = bound01(g, 255);
  b = bound01(b, 255);
  var max = Math.max(r, g, b);
  var min = Math.min(r, g, b);
  var h2 = 0;
  var s = 0;
  var l = (max + min) / 2;
  if (max === min) {
    s = 0;
    h2 = 0;
  } else {
    var d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    switch (max) {
      case r:
        h2 = (g - b) / d + (g < b ? 6 : 0);
        break;
      case g:
        h2 = (b - r) / d + 2;
        break;
      case b:
        h2 = (r - g) / d + 4;
        break;
    }
    h2 /= 6;
  }
  return { h: h2, s, l };
}
function hue2rgb(p2, q, t) {
  if (t < 0) {
    t += 1;
  }
  if (t > 1) {
    t -= 1;
  }
  if (t < 1 / 6) {
    return p2 + (q - p2) * (6 * t);
  }
  if (t < 1 / 2) {
    return q;
  }
  if (t < 2 / 3) {
    return p2 + (q - p2) * (2 / 3 - t) * 6;
  }
  return p2;
}
function hslToRgb(h2, s, l) {
  var r;
  var g;
  var b;
  h2 = bound01(h2, 360);
  s = bound01(s, 100);
  l = bound01(l, 100);
  if (s === 0) {
    g = l;
    b = l;
    r = l;
  } else {
    var q = l < 0.5 ? l * (1 + s) : l + s - l * s;
    var p2 = 2 * l - q;
    r = hue2rgb(p2, q, h2 + 1 / 3);
    g = hue2rgb(p2, q, h2);
    b = hue2rgb(p2, q, h2 - 1 / 3);
  }
  return { r: r * 255, g: g * 255, b: b * 255 };
}
function rgbToHsv(r, g, b) {
  r = bound01(r, 255);
  g = bound01(g, 255);
  b = bound01(b, 255);
  var max = Math.max(r, g, b);
  var min = Math.min(r, g, b);
  var h2 = 0;
  var v = max;
  var d = max - min;
  var s = max === 0 ? 0 : d / max;
  if (max === min) {
    h2 = 0;
  } else {
    switch (max) {
      case r:
        h2 = (g - b) / d + (g < b ? 6 : 0);
        break;
      case g:
        h2 = (b - r) / d + 2;
        break;
      case b:
        h2 = (r - g) / d + 4;
        break;
    }
    h2 /= 6;
  }
  return { h: h2, s, v };
}
function hsvToRgb(h2, s, v) {
  h2 = bound01(h2, 360) * 6;
  s = bound01(s, 100);
  v = bound01(v, 100);
  var i = Math.floor(h2);
  var f = h2 - i;
  var p2 = v * (1 - s);
  var q = v * (1 - f * s);
  var t = v * (1 - (1 - f) * s);
  var mod = i % 6;
  var r = [v, q, p2, p2, t, v][mod];
  var g = [t, v, v, q, p2, p2][mod];
  var b = [p2, p2, t, v, v, q][mod];
  return { r: r * 255, g: g * 255, b: b * 255 };
}
function rgbToHex(r, g, b, allow3Char) {
  var hex = [
    pad2(Math.round(r).toString(16)),
    pad2(Math.round(g).toString(16)),
    pad2(Math.round(b).toString(16))
  ];
  if (allow3Char && hex[0].startsWith(hex[0].charAt(1)) && hex[1].startsWith(hex[1].charAt(1)) && hex[2].startsWith(hex[2].charAt(1))) {
    return hex[0].charAt(0) + hex[1].charAt(0) + hex[2].charAt(0);
  }
  return hex.join("");
}
function rgbaToHex(r, g, b, a, allow4Char) {
  var hex = [
    pad2(Math.round(r).toString(16)),
    pad2(Math.round(g).toString(16)),
    pad2(Math.round(b).toString(16)),
    pad2(convertDecimalToHex(a))
  ];
  if (allow4Char && hex[0].startsWith(hex[0].charAt(1)) && hex[1].startsWith(hex[1].charAt(1)) && hex[2].startsWith(hex[2].charAt(1)) && hex[3].startsWith(hex[3].charAt(1))) {
    return hex[0].charAt(0) + hex[1].charAt(0) + hex[2].charAt(0) + hex[3].charAt(0);
  }
  return hex.join("");
}
function convertDecimalToHex(d) {
  return Math.round(parseFloat(d) * 255).toString(16);
}
function convertHexToDecimal(h2) {
  return parseIntFromHex(h2) / 255;
}
function parseIntFromHex(val) {
  return parseInt(val, 16);
}
function numberInputToObject(color) {
  return {
    r: color >> 16,
    g: (color & 65280) >> 8,
    b: color & 255
  };
}
var names = {
  aliceblue: "#f0f8ff",
  antiquewhite: "#faebd7",
  aqua: "#00ffff",
  aquamarine: "#7fffd4",
  azure: "#f0ffff",
  beige: "#f5f5dc",
  bisque: "#ffe4c4",
  black: "#000000",
  blanchedalmond: "#ffebcd",
  blue: "#0000ff",
  blueviolet: "#8a2be2",
  brown: "#a52a2a",
  burlywood: "#deb887",
  cadetblue: "#5f9ea0",
  chartreuse: "#7fff00",
  chocolate: "#d2691e",
  coral: "#ff7f50",
  cornflowerblue: "#6495ed",
  cornsilk: "#fff8dc",
  crimson: "#dc143c",
  cyan: "#00ffff",
  darkblue: "#00008b",
  darkcyan: "#008b8b",
  darkgoldenrod: "#b8860b",
  darkgray: "#a9a9a9",
  darkgreen: "#006400",
  darkgrey: "#a9a9a9",
  darkkhaki: "#bdb76b",
  darkmagenta: "#8b008b",
  darkolivegreen: "#556b2f",
  darkorange: "#ff8c00",
  darkorchid: "#9932cc",
  darkred: "#8b0000",
  darksalmon: "#e9967a",
  darkseagreen: "#8fbc8f",
  darkslateblue: "#483d8b",
  darkslategray: "#2f4f4f",
  darkslategrey: "#2f4f4f",
  darkturquoise: "#00ced1",
  darkviolet: "#9400d3",
  deeppink: "#ff1493",
  deepskyblue: "#00bfff",
  dimgray: "#696969",
  dimgrey: "#696969",
  dodgerblue: "#1e90ff",
  firebrick: "#b22222",
  floralwhite: "#fffaf0",
  forestgreen: "#228b22",
  fuchsia: "#ff00ff",
  gainsboro: "#dcdcdc",
  ghostwhite: "#f8f8ff",
  goldenrod: "#daa520",
  gold: "#ffd700",
  gray: "#808080",
  green: "#008000",
  greenyellow: "#adff2f",
  grey: "#808080",
  honeydew: "#f0fff0",
  hotpink: "#ff69b4",
  indianred: "#cd5c5c",
  indigo: "#4b0082",
  ivory: "#fffff0",
  khaki: "#f0e68c",
  lavenderblush: "#fff0f5",
  lavender: "#e6e6fa",
  lawngreen: "#7cfc00",
  lemonchiffon: "#fffacd",
  lightblue: "#add8e6",
  lightcoral: "#f08080",
  lightcyan: "#e0ffff",
  lightgoldenrodyellow: "#fafad2",
  lightgray: "#d3d3d3",
  lightgreen: "#90ee90",
  lightgrey: "#d3d3d3",
  lightpink: "#ffb6c1",
  lightsalmon: "#ffa07a",
  lightseagreen: "#20b2aa",
  lightskyblue: "#87cefa",
  lightslategray: "#778899",
  lightslategrey: "#778899",
  lightsteelblue: "#b0c4de",
  lightyellow: "#ffffe0",
  lime: "#00ff00",
  limegreen: "#32cd32",
  linen: "#faf0e6",
  magenta: "#ff00ff",
  maroon: "#800000",
  mediumaquamarine: "#66cdaa",
  mediumblue: "#0000cd",
  mediumorchid: "#ba55d3",
  mediumpurple: "#9370db",
  mediumseagreen: "#3cb371",
  mediumslateblue: "#7b68ee",
  mediumspringgreen: "#00fa9a",
  mediumturquoise: "#48d1cc",
  mediumvioletred: "#c71585",
  midnightblue: "#191970",
  mintcream: "#f5fffa",
  mistyrose: "#ffe4e1",
  moccasin: "#ffe4b5",
  navajowhite: "#ffdead",
  navy: "#000080",
  oldlace: "#fdf5e6",
  olive: "#808000",
  olivedrab: "#6b8e23",
  orange: "#ffa500",
  orangered: "#ff4500",
  orchid: "#da70d6",
  palegoldenrod: "#eee8aa",
  palegreen: "#98fb98",
  paleturquoise: "#afeeee",
  palevioletred: "#db7093",
  papayawhip: "#ffefd5",
  peachpuff: "#ffdab9",
  peru: "#cd853f",
  pink: "#ffc0cb",
  plum: "#dda0dd",
  powderblue: "#b0e0e6",
  purple: "#800080",
  rebeccapurple: "#663399",
  red: "#ff0000",
  rosybrown: "#bc8f8f",
  royalblue: "#4169e1",
  saddlebrown: "#8b4513",
  salmon: "#fa8072",
  sandybrown: "#f4a460",
  seagreen: "#2e8b57",
  seashell: "#fff5ee",
  sienna: "#a0522d",
  silver: "#c0c0c0",
  skyblue: "#87ceeb",
  slateblue: "#6a5acd",
  slategray: "#708090",
  slategrey: "#708090",
  snow: "#fffafa",
  springgreen: "#00ff7f",
  steelblue: "#4682b4",
  tan: "#d2b48c",
  teal: "#008080",
  thistle: "#d8bfd8",
  tomato: "#ff6347",
  turquoise: "#40e0d0",
  violet: "#ee82ee",
  wheat: "#f5deb3",
  white: "#ffffff",
  whitesmoke: "#f5f5f5",
  yellow: "#ffff00",
  yellowgreen: "#9acd32"
};
function inputToRGB(color) {
  var rgb = { r: 0, g: 0, b: 0 };
  var a = 1;
  var s = null;
  var v = null;
  var l = null;
  var ok = false;
  var format = false;
  if (typeof color === "string") {
    color = stringInputToObject(color);
  }
  if (typeof color === "object") {
    if (isValidCSSUnit(color.r) && isValidCSSUnit(color.g) && isValidCSSUnit(color.b)) {
      rgb = rgbToRgb(color.r, color.g, color.b);
      ok = true;
      format = String(color.r).substr(-1) === "%" ? "prgb" : "rgb";
    } else if (isValidCSSUnit(color.h) && isValidCSSUnit(color.s) && isValidCSSUnit(color.v)) {
      s = convertToPercentage(color.s);
      v = convertToPercentage(color.v);
      rgb = hsvToRgb(color.h, s, v);
      ok = true;
      format = "hsv";
    } else if (isValidCSSUnit(color.h) && isValidCSSUnit(color.s) && isValidCSSUnit(color.l)) {
      s = convertToPercentage(color.s);
      l = convertToPercentage(color.l);
      rgb = hslToRgb(color.h, s, l);
      ok = true;
      format = "hsl";
    }
    if (Object.prototype.hasOwnProperty.call(color, "a")) {
      a = color.a;
    }
  }
  a = boundAlpha(a);
  return {
    ok,
    format: color.format || format,
    r: Math.min(255, Math.max(rgb.r, 0)),
    g: Math.min(255, Math.max(rgb.g, 0)),
    b: Math.min(255, Math.max(rgb.b, 0)),
    a
  };
}
var CSS_INTEGER = "[-\\+]?\\d+%?";
var CSS_NUMBER = "[-\\+]?\\d*\\.\\d+%?";
var CSS_UNIT = "(?:".concat(CSS_NUMBER, ")|(?:").concat(CSS_INTEGER, ")");
var PERMISSIVE_MATCH3 = "[\\s|\\(]+(".concat(CSS_UNIT, ")[,|\\s]+(").concat(CSS_UNIT, ")[,|\\s]+(").concat(CSS_UNIT, ")\\s*\\)?");
var PERMISSIVE_MATCH4 = "[\\s|\\(]+(".concat(CSS_UNIT, ")[,|\\s]+(").concat(CSS_UNIT, ")[,|\\s]+(").concat(CSS_UNIT, ")[,|\\s]+(").concat(CSS_UNIT, ")\\s*\\)?");
var matchers = {
  CSS_UNIT: new RegExp(CSS_UNIT),
  rgb: new RegExp("rgb" + PERMISSIVE_MATCH3),
  rgba: new RegExp("rgba" + PERMISSIVE_MATCH4),
  hsl: new RegExp("hsl" + PERMISSIVE_MATCH3),
  hsla: new RegExp("hsla" + PERMISSIVE_MATCH4),
  hsv: new RegExp("hsv" + PERMISSIVE_MATCH3),
  hsva: new RegExp("hsva" + PERMISSIVE_MATCH4),
  hex3: /^#?([0-9a-fA-F]{1})([0-9a-fA-F]{1})([0-9a-fA-F]{1})$/,
  hex6: /^#?([0-9a-fA-F]{2})([0-9a-fA-F]{2})([0-9a-fA-F]{2})$/,
  hex4: /^#?([0-9a-fA-F]{1})([0-9a-fA-F]{1})([0-9a-fA-F]{1})([0-9a-fA-F]{1})$/,
  hex8: /^#?([0-9a-fA-F]{2})([0-9a-fA-F]{2})([0-9a-fA-F]{2})([0-9a-fA-F]{2})$/
};
function stringInputToObject(color) {
  color = color.trim().toLowerCase();
  if (color.length === 0) {
    return false;
  }
  var named = false;
  if (names[color]) {
    color = names[color];
    named = true;
  } else if (color === "transparent") {
    return { r: 0, g: 0, b: 0, a: 0, format: "name" };
  }
  var match = matchers.rgb.exec(color);
  if (match) {
    return { r: match[1], g: match[2], b: match[3] };
  }
  match = matchers.rgba.exec(color);
  if (match) {
    return { r: match[1], g: match[2], b: match[3], a: match[4] };
  }
  match = matchers.hsl.exec(color);
  if (match) {
    return { h: match[1], s: match[2], l: match[3] };
  }
  match = matchers.hsla.exec(color);
  if (match) {
    return { h: match[1], s: match[2], l: match[3], a: match[4] };
  }
  match = matchers.hsv.exec(color);
  if (match) {
    return { h: match[1], s: match[2], v: match[3] };
  }
  match = matchers.hsva.exec(color);
  if (match) {
    return { h: match[1], s: match[2], v: match[3], a: match[4] };
  }
  match = matchers.hex8.exec(color);
  if (match) {
    return {
      r: parseIntFromHex(match[1]),
      g: parseIntFromHex(match[2]),
      b: parseIntFromHex(match[3]),
      a: convertHexToDecimal(match[4]),
      format: named ? "name" : "hex8"
    };
  }
  match = matchers.hex6.exec(color);
  if (match) {
    return {
      r: parseIntFromHex(match[1]),
      g: parseIntFromHex(match[2]),
      b: parseIntFromHex(match[3]),
      format: named ? "name" : "hex"
    };
  }
  match = matchers.hex4.exec(color);
  if (match) {
    return {
      r: parseIntFromHex(match[1] + match[1]),
      g: parseIntFromHex(match[2] + match[2]),
      b: parseIntFromHex(match[3] + match[3]),
      a: convertHexToDecimal(match[4] + match[4]),
      format: named ? "name" : "hex8"
    };
  }
  match = matchers.hex3.exec(color);
  if (match) {
    return {
      r: parseIntFromHex(match[1] + match[1]),
      g: parseIntFromHex(match[2] + match[2]),
      b: parseIntFromHex(match[3] + match[3]),
      format: named ? "name" : "hex"
    };
  }
  return false;
}
function isValidCSSUnit(color) {
  return Boolean(matchers.CSS_UNIT.exec(String(color)));
}
var TinyColor = (
  /** @class */
  (function() {
    function TinyColor2(color, opts) {
      if (color === void 0) {
        color = "";
      }
      if (opts === void 0) {
        opts = {};
      }
      var _a2;
      if (color instanceof TinyColor2) {
        return color;
      }
      if (typeof color === "number") {
        color = numberInputToObject(color);
      }
      this.originalInput = color;
      var rgb = inputToRGB(color);
      this.originalInput = color;
      this.r = rgb.r;
      this.g = rgb.g;
      this.b = rgb.b;
      this.a = rgb.a;
      this.roundA = Math.round(100 * this.a) / 100;
      this.format = (_a2 = opts.format) !== null && _a2 !== void 0 ? _a2 : rgb.format;
      this.gradientType = opts.gradientType;
      if (this.r < 1) {
        this.r = Math.round(this.r);
      }
      if (this.g < 1) {
        this.g = Math.round(this.g);
      }
      if (this.b < 1) {
        this.b = Math.round(this.b);
      }
      this.isValid = rgb.ok;
    }
    TinyColor2.prototype.isDark = function() {
      return this.getBrightness() < 128;
    };
    TinyColor2.prototype.isLight = function() {
      return !this.isDark();
    };
    TinyColor2.prototype.getBrightness = function() {
      var rgb = this.toRgb();
      return (rgb.r * 299 + rgb.g * 587 + rgb.b * 114) / 1e3;
    };
    TinyColor2.prototype.getLuminance = function() {
      var rgb = this.toRgb();
      var R2;
      var G2;
      var B2;
      var RsRGB = rgb.r / 255;
      var GsRGB = rgb.g / 255;
      var BsRGB = rgb.b / 255;
      if (RsRGB <= 0.03928) {
        R2 = RsRGB / 12.92;
      } else {
        R2 = Math.pow((RsRGB + 0.055) / 1.055, 2.4);
      }
      if (GsRGB <= 0.03928) {
        G2 = GsRGB / 12.92;
      } else {
        G2 = Math.pow((GsRGB + 0.055) / 1.055, 2.4);
      }
      if (BsRGB <= 0.03928) {
        B2 = BsRGB / 12.92;
      } else {
        B2 = Math.pow((BsRGB + 0.055) / 1.055, 2.4);
      }
      return 0.2126 * R2 + 0.7152 * G2 + 0.0722 * B2;
    };
    TinyColor2.prototype.getAlpha = function() {
      return this.a;
    };
    TinyColor2.prototype.setAlpha = function(alpha) {
      this.a = boundAlpha(alpha);
      this.roundA = Math.round(100 * this.a) / 100;
      return this;
    };
    TinyColor2.prototype.isMonochrome = function() {
      var s = this.toHsl().s;
      return s === 0;
    };
    TinyColor2.prototype.toHsv = function() {
      var hsv = rgbToHsv(this.r, this.g, this.b);
      return { h: hsv.h * 360, s: hsv.s, v: hsv.v, a: this.a };
    };
    TinyColor2.prototype.toHsvString = function() {
      var hsv = rgbToHsv(this.r, this.g, this.b);
      var h2 = Math.round(hsv.h * 360);
      var s = Math.round(hsv.s * 100);
      var v = Math.round(hsv.v * 100);
      return this.a === 1 ? "hsv(".concat(h2, ", ").concat(s, "%, ").concat(v, "%)") : "hsva(".concat(h2, ", ").concat(s, "%, ").concat(v, "%, ").concat(this.roundA, ")");
    };
    TinyColor2.prototype.toHsl = function() {
      var hsl = rgbToHsl(this.r, this.g, this.b);
      return { h: hsl.h * 360, s: hsl.s, l: hsl.l, a: this.a };
    };
    TinyColor2.prototype.toHslString = function() {
      var hsl = rgbToHsl(this.r, this.g, this.b);
      var h2 = Math.round(hsl.h * 360);
      var s = Math.round(hsl.s * 100);
      var l = Math.round(hsl.l * 100);
      return this.a === 1 ? "hsl(".concat(h2, ", ").concat(s, "%, ").concat(l, "%)") : "hsla(".concat(h2, ", ").concat(s, "%, ").concat(l, "%, ").concat(this.roundA, ")");
    };
    TinyColor2.prototype.toHex = function(allow3Char) {
      if (allow3Char === void 0) {
        allow3Char = false;
      }
      return rgbToHex(this.r, this.g, this.b, allow3Char);
    };
    TinyColor2.prototype.toHexString = function(allow3Char) {
      if (allow3Char === void 0) {
        allow3Char = false;
      }
      return "#" + this.toHex(allow3Char);
    };
    TinyColor2.prototype.toHex8 = function(allow4Char) {
      if (allow4Char === void 0) {
        allow4Char = false;
      }
      return rgbaToHex(this.r, this.g, this.b, this.a, allow4Char);
    };
    TinyColor2.prototype.toHex8String = function(allow4Char) {
      if (allow4Char === void 0) {
        allow4Char = false;
      }
      return "#" + this.toHex8(allow4Char);
    };
    TinyColor2.prototype.toHexShortString = function(allowShortChar) {
      if (allowShortChar === void 0) {
        allowShortChar = false;
      }
      return this.a === 1 ? this.toHexString(allowShortChar) : this.toHex8String(allowShortChar);
    };
    TinyColor2.prototype.toRgb = function() {
      return {
        r: Math.round(this.r),
        g: Math.round(this.g),
        b: Math.round(this.b),
        a: this.a
      };
    };
    TinyColor2.prototype.toRgbString = function() {
      var r = Math.round(this.r);
      var g = Math.round(this.g);
      var b = Math.round(this.b);
      return this.a === 1 ? "rgb(".concat(r, ", ").concat(g, ", ").concat(b, ")") : "rgba(".concat(r, ", ").concat(g, ", ").concat(b, ", ").concat(this.roundA, ")");
    };
    TinyColor2.prototype.toPercentageRgb = function() {
      var fmt = function(x) {
        return "".concat(Math.round(bound01(x, 255) * 100), "%");
      };
      return {
        r: fmt(this.r),
        g: fmt(this.g),
        b: fmt(this.b),
        a: this.a
      };
    };
    TinyColor2.prototype.toPercentageRgbString = function() {
      var rnd = function(x) {
        return Math.round(bound01(x, 255) * 100);
      };
      return this.a === 1 ? "rgb(".concat(rnd(this.r), "%, ").concat(rnd(this.g), "%, ").concat(rnd(this.b), "%)") : "rgba(".concat(rnd(this.r), "%, ").concat(rnd(this.g), "%, ").concat(rnd(this.b), "%, ").concat(this.roundA, ")");
    };
    TinyColor2.prototype.toName = function() {
      if (this.a === 0) {
        return "transparent";
      }
      if (this.a < 1) {
        return false;
      }
      var hex = "#" + rgbToHex(this.r, this.g, this.b, false);
      for (var _i = 0, _a2 = Object.entries(names); _i < _a2.length; _i++) {
        var _b = _a2[_i], key = _b[0], value = _b[1];
        if (hex === value) {
          return key;
        }
      }
      return false;
    };
    TinyColor2.prototype.toString = function(format) {
      var formatSet = Boolean(format);
      format = format !== null && format !== void 0 ? format : this.format;
      var formattedString = false;
      var hasAlpha = this.a < 1 && this.a >= 0;
      var needsAlphaFormat = !formatSet && hasAlpha && (format.startsWith("hex") || format === "name");
      if (needsAlphaFormat) {
        if (format === "name" && this.a === 0) {
          return this.toName();
        }
        return this.toRgbString();
      }
      if (format === "rgb") {
        formattedString = this.toRgbString();
      }
      if (format === "prgb") {
        formattedString = this.toPercentageRgbString();
      }
      if (format === "hex" || format === "hex6") {
        formattedString = this.toHexString();
      }
      if (format === "hex3") {
        formattedString = this.toHexString(true);
      }
      if (format === "hex4") {
        formattedString = this.toHex8String(true);
      }
      if (format === "hex8") {
        formattedString = this.toHex8String();
      }
      if (format === "name") {
        formattedString = this.toName();
      }
      if (format === "hsl") {
        formattedString = this.toHslString();
      }
      if (format === "hsv") {
        formattedString = this.toHsvString();
      }
      return formattedString || this.toHexString();
    };
    TinyColor2.prototype.toNumber = function() {
      return (Math.round(this.r) << 16) + (Math.round(this.g) << 8) + Math.round(this.b);
    };
    TinyColor2.prototype.clone = function() {
      return new TinyColor2(this.toString());
    };
    TinyColor2.prototype.lighten = function(amount) {
      if (amount === void 0) {
        amount = 10;
      }
      var hsl = this.toHsl();
      hsl.l += amount / 100;
      hsl.l = clamp01(hsl.l);
      return new TinyColor2(hsl);
    };
    TinyColor2.prototype.brighten = function(amount) {
      if (amount === void 0) {
        amount = 10;
      }
      var rgb = this.toRgb();
      rgb.r = Math.max(0, Math.min(255, rgb.r - Math.round(255 * -(amount / 100))));
      rgb.g = Math.max(0, Math.min(255, rgb.g - Math.round(255 * -(amount / 100))));
      rgb.b = Math.max(0, Math.min(255, rgb.b - Math.round(255 * -(amount / 100))));
      return new TinyColor2(rgb);
    };
    TinyColor2.prototype.darken = function(amount) {
      if (amount === void 0) {
        amount = 10;
      }
      var hsl = this.toHsl();
      hsl.l -= amount / 100;
      hsl.l = clamp01(hsl.l);
      return new TinyColor2(hsl);
    };
    TinyColor2.prototype.tint = function(amount) {
      if (amount === void 0) {
        amount = 10;
      }
      return this.mix("white", amount);
    };
    TinyColor2.prototype.shade = function(amount) {
      if (amount === void 0) {
        amount = 10;
      }
      return this.mix("black", amount);
    };
    TinyColor2.prototype.desaturate = function(amount) {
      if (amount === void 0) {
        amount = 10;
      }
      var hsl = this.toHsl();
      hsl.s -= amount / 100;
      hsl.s = clamp01(hsl.s);
      return new TinyColor2(hsl);
    };
    TinyColor2.prototype.saturate = function(amount) {
      if (amount === void 0) {
        amount = 10;
      }
      var hsl = this.toHsl();
      hsl.s += amount / 100;
      hsl.s = clamp01(hsl.s);
      return new TinyColor2(hsl);
    };
    TinyColor2.prototype.greyscale = function() {
      return this.desaturate(100);
    };
    TinyColor2.prototype.spin = function(amount) {
      var hsl = this.toHsl();
      var hue = (hsl.h + amount) % 360;
      hsl.h = hue < 0 ? 360 + hue : hue;
      return new TinyColor2(hsl);
    };
    TinyColor2.prototype.mix = function(color, amount) {
      if (amount === void 0) {
        amount = 50;
      }
      var rgb1 = this.toRgb();
      var rgb2 = new TinyColor2(color).toRgb();
      var p2 = amount / 100;
      var rgba = {
        r: (rgb2.r - rgb1.r) * p2 + rgb1.r,
        g: (rgb2.g - rgb1.g) * p2 + rgb1.g,
        b: (rgb2.b - rgb1.b) * p2 + rgb1.b,
        a: (rgb2.a - rgb1.a) * p2 + rgb1.a
      };
      return new TinyColor2(rgba);
    };
    TinyColor2.prototype.analogous = function(results, slices) {
      if (results === void 0) {
        results = 6;
      }
      if (slices === void 0) {
        slices = 30;
      }
      var hsl = this.toHsl();
      var part = 360 / slices;
      var ret = [this];
      for (hsl.h = (hsl.h - (part * results >> 1) + 720) % 360; --results; ) {
        hsl.h = (hsl.h + part) % 360;
        ret.push(new TinyColor2(hsl));
      }
      return ret;
    };
    TinyColor2.prototype.complement = function() {
      var hsl = this.toHsl();
      hsl.h = (hsl.h + 180) % 360;
      return new TinyColor2(hsl);
    };
    TinyColor2.prototype.monochromatic = function(results) {
      if (results === void 0) {
        results = 6;
      }
      var hsv = this.toHsv();
      var h2 = hsv.h;
      var s = hsv.s;
      var v = hsv.v;
      var res = [];
      var modification = 1 / results;
      while (results--) {
        res.push(new TinyColor2({ h: h2, s, v }));
        v = (v + modification) % 1;
      }
      return res;
    };
    TinyColor2.prototype.splitcomplement = function() {
      var hsl = this.toHsl();
      var h2 = hsl.h;
      return [
        this,
        new TinyColor2({ h: (h2 + 72) % 360, s: hsl.s, l: hsl.l }),
        new TinyColor2({ h: (h2 + 216) % 360, s: hsl.s, l: hsl.l })
      ];
    };
    TinyColor2.prototype.onBackground = function(background) {
      var fg = this.toRgb();
      var bg = new TinyColor2(background).toRgb();
      var alpha = fg.a + bg.a * (1 - fg.a);
      return new TinyColor2({
        r: (fg.r * fg.a + bg.r * bg.a * (1 - fg.a)) / alpha,
        g: (fg.g * fg.a + bg.g * bg.a * (1 - fg.a)) / alpha,
        b: (fg.b * fg.a + bg.b * bg.a * (1 - fg.a)) / alpha,
        a: alpha
      });
    };
    TinyColor2.prototype.triad = function() {
      return this.polyad(3);
    };
    TinyColor2.prototype.tetrad = function() {
      return this.polyad(4);
    };
    TinyColor2.prototype.polyad = function(n) {
      var hsl = this.toHsl();
      var h2 = hsl.h;
      var result = [this];
      var increment = 360 / n;
      for (var i = 1; i < n; i++) {
        result.push(new TinyColor2({ h: (h2 + i * increment) % 360, s: hsl.s, l: hsl.l }));
      }
      return result;
    };
    TinyColor2.prototype.equals = function(color) {
      return this.toRgbString() === new TinyColor2(color).toRgbString();
    };
    return TinyColor2;
  })()
);
function darken(color, amount = 20) {
  return color.mix("#141414", amount).toString();
}
function useButtonCustomStyle(props) {
  const _disabled = useFormDisabled();
  const ns = useNamespace("button");
  return computed(() => {
    let styles = {};
    let buttonColor = props.color;
    if (buttonColor) {
      const match = buttonColor.match(/var\((.*?)\)/);
      if (match) {
        buttonColor = window.getComputedStyle(window.document.documentElement).getPropertyValue(match[1]);
      }
      const color = new TinyColor(buttonColor);
      const activeBgColor = props.dark ? color.tint(20).toString() : darken(color, 20);
      if (props.plain) {
        styles = ns.cssVarBlock({
          "bg-color": props.dark ? darken(color, 90) : color.tint(90).toString(),
          "text-color": buttonColor,
          "border-color": props.dark ? darken(color, 50) : color.tint(50).toString(),
          "hover-text-color": `var(${ns.cssVarName("color-white")})`,
          "hover-bg-color": buttonColor,
          "hover-border-color": buttonColor,
          "active-bg-color": activeBgColor,
          "active-text-color": `var(${ns.cssVarName("color-white")})`,
          "active-border-color": activeBgColor
        });
        if (_disabled.value) {
          styles[ns.cssVarBlockName("disabled-bg-color")] = props.dark ? darken(color, 90) : color.tint(90).toString();
          styles[ns.cssVarBlockName("disabled-text-color")] = props.dark ? darken(color, 50) : color.tint(50).toString();
          styles[ns.cssVarBlockName("disabled-border-color")] = props.dark ? darken(color, 80) : color.tint(80).toString();
        }
      } else {
        const hoverBgColor = props.dark ? darken(color, 30) : color.tint(30).toString();
        const textColor = color.isDark() ? `var(${ns.cssVarName("color-white")})` : `var(${ns.cssVarName("color-black")})`;
        styles = ns.cssVarBlock({
          "bg-color": buttonColor,
          "text-color": textColor,
          "border-color": buttonColor,
          "hover-bg-color": hoverBgColor,
          "hover-text-color": textColor,
          "hover-border-color": hoverBgColor,
          "active-bg-color": activeBgColor,
          "active-border-color": activeBgColor
        });
        if (_disabled.value) {
          const disabledButtonColor = props.dark ? darken(color, 50) : color.tint(50).toString();
          styles[ns.cssVarBlockName("disabled-bg-color")] = disabledButtonColor;
          styles[ns.cssVarBlockName("disabled-text-color")] = props.dark ? "rgba(255, 255, 255, 0.5)" : `var(${ns.cssVarName("color-white")})`;
          styles[ns.cssVarBlockName("disabled-border-color")] = disabledButtonColor;
        }
      }
    }
    return styles;
  });
}
const __default__$b = /* @__PURE__ */ defineComponent({
  name: "ElButton"
});
const _sfc_main$l = /* @__PURE__ */ defineComponent({
  ...__default__$b,
  props: buttonProps,
  emits: buttonEmits,
  setup(__props, { expose, emit: emit2 }) {
    const props = __props;
    const buttonStyle = useButtonCustomStyle(props);
    const ns = useNamespace("button");
    const {
      _ref,
      _size,
      _type,
      _disabled,
      _props,
      _plain,
      _round,
      _text,
      shouldAddSpace,
      handleClick
    } = useButton(props, emit2);
    const buttonKls = computed(() => [
      ns.b(),
      ns.m(_type.value),
      ns.m(_size.value),
      ns.is("disabled", _disabled.value),
      ns.is("loading", props.loading),
      ns.is("plain", _plain.value),
      ns.is("round", _round.value),
      ns.is("circle", props.circle),
      ns.is("text", _text.value),
      ns.is("link", props.link),
      ns.is("has-bg", props.bg)
    ]);
    expose({
      ref: _ref,
      size: _size,
      type: _type,
      disabled: _disabled,
      shouldAddSpace
    });
    return (_ctx, _cache) => {
      return openBlock(), createBlock(resolveDynamicComponent(_ctx.tag), mergeProps({
        ref_key: "_ref",
        ref: _ref
      }, unref(_props), {
        class: unref(buttonKls),
        style: unref(buttonStyle),
        onClick: unref(handleClick)
      }), {
        default: withCtx(() => [
          _ctx.loading ? (openBlock(), createElementBlock(Fragment, { key: 0 }, [
            _ctx.$slots.loading ? renderSlot(_ctx.$slots, "loading", { key: 0 }) : (openBlock(), createBlock(unref(ElIcon), {
              key: 1,
              class: normalizeClass(unref(ns).is("loading"))
            }, {
              default: withCtx(() => [
                (openBlock(), createBlock(resolveDynamicComponent(_ctx.loadingIcon)))
              ]),
              _: 1
            }, 8, ["class"]))
          ], 64)) : _ctx.icon || _ctx.$slots.icon ? (openBlock(), createBlock(unref(ElIcon), { key: 1 }, {
            default: withCtx(() => [
              _ctx.icon ? (openBlock(), createBlock(resolveDynamicComponent(_ctx.icon), { key: 0 })) : renderSlot(_ctx.$slots, "icon", { key: 1 })
            ]),
            _: 3
          })) : createCommentVNode("v-if", true),
          _ctx.$slots.default ? (openBlock(), createElementBlock("span", {
            key: 2,
            class: normalizeClass({ [unref(ns).em("text", "expand")]: unref(shouldAddSpace) })
          }, [
            renderSlot(_ctx.$slots, "default")
          ], 2)) : createCommentVNode("v-if", true)
        ]),
        _: 3
      }, 16, ["class", "style", "onClick"]);
    };
  }
});
var Button = /* @__PURE__ */ _export_sfc$1(_sfc_main$l, [["__file", "button.vue"]]);
const buttonGroupProps = {
  size: buttonProps.size,
  type: buttonProps.type,
  direction: {
    type: definePropType(String),
    values: ["horizontal", "vertical"],
    default: "horizontal"
  }
};
const __default__$a = /* @__PURE__ */ defineComponent({
  name: "ElButtonGroup"
});
const _sfc_main$k = /* @__PURE__ */ defineComponent({
  ...__default__$a,
  props: buttonGroupProps,
  setup(__props) {
    const props = __props;
    provide(buttonGroupContextKey, /* @__PURE__ */ reactive({
      size: /* @__PURE__ */ toRef(props, "size"),
      type: /* @__PURE__ */ toRef(props, "type")
    }));
    const ns = useNamespace("button");
    return (_ctx, _cache) => {
      return openBlock(), createElementBlock("div", {
        class: normalizeClass([unref(ns).b("group"), unref(ns).bm("group", props.direction)])
      }, [
        renderSlot(_ctx.$slots, "default")
      ], 2);
    };
  }
});
var ButtonGroup = /* @__PURE__ */ _export_sfc$1(_sfc_main$k, [["__file", "button-group.vue"]]);
const ElButton = withInstall(Button, {
  ButtonGroup
});
withNoopInstall(ButtonGroup);
const isFirefox = () => isClient && /firefox/i.test(window.navigator.userAgent);
const isAndroid = () => isClient && /android/i.test(window.navigator.userAgent);
let hiddenTextarea = void 0;
const HIDDEN_STYLE = {
  height: "0",
  visibility: "hidden",
  overflow: isFirefox() ? "" : "hidden",
  position: "absolute",
  "z-index": "-1000",
  top: "0",
  right: "0"
};
const CONTEXT_STYLE = [
  "letter-spacing",
  "line-height",
  "padding-top",
  "padding-bottom",
  "font-family",
  "font-weight",
  "font-size",
  "text-rendering",
  "text-transform",
  "width",
  "text-indent",
  "padding-left",
  "padding-right",
  "border-width",
  "box-sizing",
  "word-break"
];
const looseToNumber = (val) => {
  const n = Number.parseFloat(val);
  return Number.isNaN(n) ? val : n;
};
function calculateNodeStyling(targetElement) {
  const style = window.getComputedStyle(targetElement);
  const boxSizing = style.getPropertyValue("box-sizing");
  const paddingSize = Number.parseFloat(style.getPropertyValue("padding-bottom")) + Number.parseFloat(style.getPropertyValue("padding-top"));
  const borderSize = Number.parseFloat(style.getPropertyValue("border-bottom-width")) + Number.parseFloat(style.getPropertyValue("border-top-width"));
  const contextStyle = CONTEXT_STYLE.map((name) => [
    name,
    style.getPropertyValue(name)
  ]);
  return { contextStyle, paddingSize, borderSize, boxSizing };
}
function calcTextareaHeight(targetElement, minRows = 1, maxRows) {
  var _a2, _b;
  if (!hiddenTextarea) {
    hiddenTextarea = document.createElement("textarea");
    ((_a2 = targetElement.parentNode) != null ? _a2 : document.body).appendChild(hiddenTextarea);
  }
  const { paddingSize, borderSize, boxSizing, contextStyle } = calculateNodeStyling(targetElement);
  contextStyle.forEach(([key, value]) => hiddenTextarea == null ? void 0 : hiddenTextarea.style.setProperty(key, value));
  Object.entries(HIDDEN_STYLE).forEach(([key, value]) => hiddenTextarea == null ? void 0 : hiddenTextarea.style.setProperty(key, value, "important"));
  hiddenTextarea.value = targetElement.value || targetElement.placeholder || "";
  let height = hiddenTextarea.scrollHeight;
  const result = {};
  if (boxSizing === "border-box") {
    height = height + borderSize;
  } else if (boxSizing === "content-box") {
    height = height - paddingSize;
  }
  hiddenTextarea.value = "";
  const singleRowHeight = hiddenTextarea.scrollHeight - paddingSize;
  if (isNumber(minRows)) {
    let minHeight = singleRowHeight * minRows;
    if (boxSizing === "border-box") {
      minHeight = minHeight + paddingSize + borderSize;
    }
    height = Math.max(minHeight, height);
    result.minHeight = `${minHeight}px`;
  }
  if (isNumber(maxRows)) {
    let maxHeight = singleRowHeight * maxRows;
    if (boxSizing === "border-box") {
      maxHeight = maxHeight + paddingSize + borderSize;
    }
    height = Math.min(maxHeight, height);
  }
  result.height = `${height}px`;
  (_b = hiddenTextarea.parentNode) == null ? void 0 : _b.removeChild(hiddenTextarea);
  hiddenTextarea = void 0;
  return result;
}
const mutable = (val) => val;
const ariaProps = buildProps({
  ariaLabel: String,
  ariaOrientation: {
    type: String,
    values: ["horizontal", "vertical", "undefined"]
  },
  ariaControls: String
});
const useAriaProps = (arias) => {
  return pick(ariaProps, arias);
};
const UPDATE_MODEL_EVENT = "update:modelValue";
const CHANGE_EVENT = "change";
const INPUT_EVENT = "input";
const inputProps = buildProps({
  id: {
    type: String,
    default: void 0
  },
  size: useSizeProp,
  disabled: Boolean,
  modelValue: {
    type: definePropType([
      String,
      Number,
      Object
    ]),
    default: ""
  },
  modelModifiers: {
    type: definePropType(Object),
    default: () => ({})
  },
  maxlength: {
    type: [String, Number]
  },
  minlength: {
    type: [String, Number]
  },
  type: {
    type: definePropType(String),
    default: "text"
  },
  resize: {
    type: String,
    values: ["none", "both", "horizontal", "vertical"]
  },
  autosize: {
    type: definePropType([Boolean, Object]),
    default: false
  },
  autocomplete: {
    type: definePropType(String),
    default: "off"
  },
  formatter: {
    type: Function
  },
  parser: {
    type: Function
  },
  placeholder: {
    type: String
  },
  form: {
    type: String
  },
  readonly: Boolean,
  clearable: Boolean,
  clearIcon: {
    type: iconPropType,
    default: circle_close_default
  },
  showPassword: Boolean,
  showWordLimit: Boolean,
  wordLimitPosition: {
    type: String,
    values: ["inside", "outside"],
    default: "inside"
  },
  suffixIcon: {
    type: iconPropType
  },
  prefixIcon: {
    type: iconPropType
  },
  containerRole: {
    type: String,
    default: void 0
  },
  tabindex: {
    type: [String, Number],
    default: 0
  },
  validateEvent: {
    type: Boolean,
    default: true
  },
  inputStyle: {
    type: definePropType([Object, Array, String]),
    default: () => mutable({})
  },
  autofocus: Boolean,
  rows: {
    type: Number,
    default: 2
  },
  ...useAriaProps(["ariaLabel"]),
  inputmode: {
    type: definePropType(String),
    default: void 0
  },
  name: String
});
const inputEmits = {
  [UPDATE_MODEL_EVENT]: (value) => isString$1(value),
  input: (value) => isString$1(value),
  change: (value, evt) => isString$1(value) && (evt instanceof Event || evt === void 0),
  focus: (evt) => evt instanceof FocusEvent,
  blur: (evt) => evt instanceof FocusEvent,
  clear: () => true,
  mouseleave: (evt) => evt instanceof MouseEvent,
  mouseenter: (evt) => evt instanceof MouseEvent,
  keydown: (evt) => evt instanceof Event,
  compositionstart: (evt) => evt instanceof CompositionEvent,
  compositionupdate: (evt) => evt instanceof CompositionEvent,
  compositionend: (evt) => evt instanceof CompositionEvent
};
const DEFAULT_EXCLUDE_KEYS = ["class", "style"];
const LISTENER_PREFIX = /^on[A-Z]/;
const useAttrs = (params = {}) => {
  const { excludeListeners = false, excludeKeys } = params;
  const allExcludeKeys = computed(() => {
    return ((excludeKeys == null ? void 0 : excludeKeys.value) || []).concat(DEFAULT_EXCLUDE_KEYS);
  });
  const instance = getCurrentInstance();
  if (!instance) {
    return computed(() => ({}));
  }
  return computed(() => {
    var _a2;
    return fromPairs(Object.entries((_a2 = instance.proxy) == null ? void 0 : _a2.$attrs).filter(([key]) => !allExcludeKeys.value.includes(key) && !(excludeListeners && LISTENER_PREFIX.test(key))));
  });
};
const isHTMLElement = (e) => {
  if (typeof Element === "undefined")
    return false;
  return e instanceof Element;
};
const isFocusable = (element) => {
  if (element.tabIndex > 0 || element.tabIndex === 0 && element.getAttribute("tabIndex") !== null) {
    return true;
  }
  if (element.tabIndex < 0 || element.hasAttribute("disabled") || element.getAttribute("aria-disabled") === "true") {
    return false;
  }
  switch (element.nodeName) {
    case "A": {
      return !!element.href && element.rel !== "ignore";
    }
    case "INPUT": {
      return !(element.type === "hidden" || element.type === "file");
    }
    case "BUTTON":
    case "SELECT":
    case "TEXTAREA": {
      return true;
    }
    default: {
      return false;
    }
  }
};
const focusElement = (el, options) => {
  if (!el || !el.focus)
    return;
  let cleanup = false;
  if (isHTMLElement(el) && !isFocusable(el) && !el.getAttribute("tabindex")) {
    el.setAttribute("tabindex", "-1");
    cleanup = true;
  }
  el.focus(options);
  if (isHTMLElement(el) && cleanup) {
    el.removeAttribute("tabindex");
  }
};
function useFocusController(target, {
  disabled,
  beforeFocus,
  afterFocus,
  beforeBlur,
  afterBlur
} = {}) {
  const instance = getCurrentInstance();
  const { emit: emit2 } = instance;
  const wrapperRef = /* @__PURE__ */ shallowRef();
  const isFocused = /* @__PURE__ */ ref(false);
  const handleFocus = (event) => {
    const cancelFocus = isFunction$1(beforeFocus) ? beforeFocus(event) : false;
    if (unref(disabled) || isFocused.value || cancelFocus)
      return;
    isFocused.value = true;
    emit2("focus", event);
    afterFocus == null ? void 0 : afterFocus();
  };
  const handleBlur = (event) => {
    var _a2;
    const cancelBlur = isFunction$1(beforeBlur) ? beforeBlur(event) : false;
    if (unref(disabled) || event.relatedTarget && ((_a2 = wrapperRef.value) == null ? void 0 : _a2.contains(event.relatedTarget)) || cancelBlur)
      return;
    isFocused.value = false;
    emit2("blur", event);
    afterBlur == null ? void 0 : afterBlur();
  };
  const handleClick = (event) => {
    var _a2, _b;
    if (unref(disabled) || isFocusable(event.target) || ((_a2 = wrapperRef.value) == null ? void 0 : _a2.contains(document.activeElement)) && wrapperRef.value !== document.activeElement)
      return;
    (_b = target.value) == null ? void 0 : _b.focus();
  };
  watch([wrapperRef, () => unref(disabled)], ([el, disabled2]) => {
    if (!el)
      return;
    if (disabled2) {
      el.removeAttribute("tabindex");
    } else {
      el.setAttribute("tabindex", "-1");
    }
  });
  useEventListener(wrapperRef, "focus", handleFocus, true);
  useEventListener(wrapperRef, "blur", handleBlur, true);
  useEventListener(wrapperRef, "click", handleClick, true);
  return {
    isFocused,
    wrapperRef,
    handleFocus,
    handleBlur
  };
}
const isKorean = (text) => /([\uAC00-\uD7AF\u3130-\u318F])+/gi.test(text);
function useComposition({
  afterComposition,
  emit: emit2
}) {
  const isComposing = /* @__PURE__ */ ref(false);
  const handleCompositionStart = (event) => {
    emit2 == null ? void 0 : emit2("compositionstart", event);
    isComposing.value = true;
  };
  const handleCompositionUpdate = (event) => {
    var _a2;
    emit2 == null ? void 0 : emit2("compositionupdate", event);
    const text = (_a2 = event.target) == null ? void 0 : _a2.value;
    const lastCharacter = text[text.length - 1] || "";
    isComposing.value = !isKorean(lastCharacter);
  };
  const handleCompositionEnd = (event) => {
    emit2 == null ? void 0 : emit2("compositionend", event);
    if (isComposing.value) {
      isComposing.value = false;
      nextTick(() => afterComposition(event));
    }
  };
  const handleComposition = (event) => {
    event.type === "compositionend" ? handleCompositionEnd(event) : handleCompositionUpdate(event);
  };
  return {
    isComposing,
    handleComposition,
    handleCompositionStart,
    handleCompositionUpdate,
    handleCompositionEnd
  };
}
function useCursor(input) {
  let selectionInfo;
  function recordCursor() {
    if (input.value == void 0)
      return;
    const { selectionStart, selectionEnd, value } = input.value;
    if (selectionStart == null || selectionEnd == null)
      return;
    const beforeTxt = value.slice(0, Math.max(0, selectionStart));
    const afterTxt = value.slice(Math.max(0, selectionEnd));
    selectionInfo = {
      selectionStart,
      selectionEnd,
      value,
      beforeTxt,
      afterTxt
    };
  }
  function setCursor() {
    if (input.value == void 0 || selectionInfo == void 0)
      return;
    const { value } = input.value;
    const { beforeTxt, afterTxt, selectionStart } = selectionInfo;
    if (beforeTxt == void 0 || afterTxt == void 0 || selectionStart == void 0)
      return;
    let startPos = value.length;
    if (value.endsWith(afterTxt)) {
      startPos = value.length - afterTxt.length;
    } else if (value.startsWith(beforeTxt)) {
      startPos = beforeTxt.length;
    } else {
      const beforeLastChar = beforeTxt[selectionStart - 1];
      const newIndex = value.indexOf(beforeLastChar, selectionStart - 1);
      if (newIndex !== -1) {
        startPos = newIndex + 1;
      }
    }
    input.value.setSelectionRange(startPos, startPos);
  }
  return [recordCursor, setCursor];
}
const COMPONENT_NAME$4 = "ElInput";
const __default__$9 = /* @__PURE__ */ defineComponent({
  name: COMPONENT_NAME$4,
  inheritAttrs: false
});
const _sfc_main$j = /* @__PURE__ */ defineComponent({
  ...__default__$9,
  props: inputProps,
  emits: inputEmits,
  setup(__props, { expose, emit: emit2 }) {
    const props = __props;
    const rawAttrs = useAttrs$1();
    const attrs = useAttrs();
    const slots = useSlots();
    const containerKls = computed(() => [
      props.type === "textarea" ? nsTextarea.b() : nsInput.b(),
      nsInput.m(inputSize.value),
      nsInput.is("disabled", inputDisabled.value),
      nsInput.is("exceed", inputExceed.value),
      {
        [nsInput.b("group")]: slots.prepend || slots.append,
        [nsInput.m("prefix")]: slots.prefix || props.prefixIcon,
        [nsInput.m("suffix")]: slots.suffix || props.suffixIcon || props.clearable || props.showPassword,
        [nsInput.bm("suffix", "password-clear")]: showClear.value && showPwdVisible.value,
        [nsInput.b("hidden")]: props.type === "hidden"
      },
      rawAttrs.class
    ]);
    const wrapperKls = computed(() => [
      nsInput.e("wrapper"),
      nsInput.is("focus", isFocused.value)
    ]);
    const { form: elForm, formItem: elFormItem } = useFormItem();
    const { inputId } = useFormItemInputId(props, {
      formItemContext: elFormItem
    });
    const inputSize = useFormSize();
    const inputDisabled = useFormDisabled();
    const nsInput = useNamespace("input");
    const nsTextarea = useNamespace("textarea");
    const input = /* @__PURE__ */ shallowRef();
    const textarea = /* @__PURE__ */ shallowRef();
    const hovering = /* @__PURE__ */ ref(false);
    const passwordVisible = /* @__PURE__ */ ref(false);
    const countStyle = /* @__PURE__ */ ref();
    const textareaCalcStyle = /* @__PURE__ */ shallowRef(props.inputStyle);
    const _ref = computed(() => input.value || textarea.value);
    const { wrapperRef, isFocused, handleFocus, handleBlur } = useFocusController(_ref, {
      disabled: inputDisabled,
      afterBlur() {
        var _a2;
        if (props.validateEvent) {
          (_a2 = elFormItem == null ? void 0 : elFormItem.validate) == null ? void 0 : _a2.call(elFormItem, "blur").catch((err) => debugWarn());
        }
      }
    });
    const needStatusIcon = computed(() => {
      var _a2;
      return (_a2 = elForm == null ? void 0 : elForm.statusIcon) != null ? _a2 : false;
    });
    const validateState = computed(() => (elFormItem == null ? void 0 : elFormItem.validateState) || "");
    const validateIcon = computed(() => validateState.value && ValidateComponentsMap[validateState.value]);
    const passwordIcon = computed(() => passwordVisible.value ? view_default : hide_default);
    const containerStyle = computed(() => [
      rawAttrs.style
    ]);
    const textareaStyle = computed(() => [
      props.inputStyle,
      textareaCalcStyle.value,
      { resize: props.resize }
    ]);
    const nativeInputValue = computed(() => isNil(props.modelValue) ? "" : String(props.modelValue));
    const showClear = computed(() => props.clearable && !inputDisabled.value && !props.readonly && !!nativeInputValue.value && (isFocused.value || hovering.value));
    const showPwdVisible = computed(() => props.showPassword && !inputDisabled.value && !!nativeInputValue.value);
    const isWordLimitVisible = computed(() => props.showWordLimit && !!props.maxlength && (props.type === "text" || props.type === "textarea") && !inputDisabled.value && !props.readonly && !props.showPassword);
    const textLength = computed(() => nativeInputValue.value.length);
    const inputExceed = computed(() => !!isWordLimitVisible.value && textLength.value > Number(props.maxlength));
    const suffixVisible = computed(() => !!slots.suffix || !!props.suffixIcon || showClear.value || props.showPassword || isWordLimitVisible.value || !!validateState.value && needStatusIcon.value);
    const hasModelModifiers = computed(() => !!Object.keys(props.modelModifiers).length);
    const [recordCursor, setCursor] = useCursor(input);
    useResizeObserver(textarea, (entries) => {
      onceInitSizeTextarea();
      if (!isWordLimitVisible.value || props.resize !== "both" && props.resize !== "horizontal")
        return;
      const entry = entries[0];
      const { width } = entry.contentRect;
      countStyle.value = {
        right: `calc(100% - ${width + 22 - 10}px)`
      };
    });
    const resizeTextarea = () => {
      const { type, autosize } = props;
      if (!isClient || type !== "textarea" || !textarea.value)
        return;
      if (autosize) {
        const minRows = isObject$1(autosize) ? autosize.minRows : void 0;
        const maxRows = isObject$1(autosize) ? autosize.maxRows : void 0;
        const textareaStyle2 = calcTextareaHeight(textarea.value, minRows, maxRows);
        textareaCalcStyle.value = {
          overflowY: "hidden",
          ...textareaStyle2
        };
        nextTick(() => {
          textarea.value.offsetHeight;
          textareaCalcStyle.value = textareaStyle2;
        });
      } else {
        textareaCalcStyle.value = {
          minHeight: calcTextareaHeight(textarea.value).minHeight
        };
      }
    };
    const createOnceInitResize = (resizeTextarea2) => {
      let isInit = false;
      return () => {
        var _a2;
        if (isInit || !props.autosize)
          return;
        const isElHidden = ((_a2 = textarea.value) == null ? void 0 : _a2.offsetParent) === null;
        if (!isElHidden) {
          setTimeout(resizeTextarea2);
          isInit = true;
        }
      };
    };
    const onceInitSizeTextarea = createOnceInitResize(resizeTextarea);
    const setNativeInputValue = () => {
      const input2 = _ref.value;
      const formatterValue = props.formatter ? props.formatter(nativeInputValue.value) : nativeInputValue.value;
      if (!input2 || input2.value === formatterValue || props.type === "file")
        return;
      input2.value = formatterValue;
    };
    const formatValue = (value) => {
      const { trim, number } = props.modelModifiers;
      if (trim) {
        value = value.trim();
      }
      if (number) {
        value = `${looseToNumber(value)}`;
      }
      if (props.formatter && props.parser) {
        value = props.parser(value);
      }
      return value;
    };
    const handleInput = async (event) => {
      if (isComposing.value)
        return;
      const { lazy } = props.modelModifiers;
      let { value } = event.target;
      if (lazy) {
        emit2(INPUT_EVENT, value);
        return;
      }
      value = formatValue(value);
      if (String(value) === nativeInputValue.value) {
        if (props.formatter) {
          setNativeInputValue();
        }
        return;
      }
      recordCursor();
      emit2(UPDATE_MODEL_EVENT, value);
      emit2(INPUT_EVENT, value);
      await nextTick();
      if (props.formatter && props.parser || !hasModelModifiers.value) {
        setNativeInputValue();
      }
      setCursor();
    };
    const handleChange = async (event) => {
      let { value } = event.target;
      value = formatValue(value);
      if (props.modelModifiers.lazy) {
        emit2(UPDATE_MODEL_EVENT, value);
      }
      emit2(CHANGE_EVENT, value, event);
      await nextTick();
      setNativeInputValue();
    };
    const {
      isComposing,
      handleCompositionStart,
      handleCompositionUpdate,
      handleCompositionEnd
    } = useComposition({ emit: emit2, afterComposition: handleInput });
    const handlePasswordVisible = () => {
      passwordVisible.value = !passwordVisible.value;
    };
    const focus = () => {
      var _a2;
      return (_a2 = _ref.value) == null ? void 0 : _a2.focus();
    };
    const blur = () => {
      var _a2;
      return (_a2 = _ref.value) == null ? void 0 : _a2.blur();
    };
    const handleMouseLeave = (evt) => {
      hovering.value = false;
      emit2("mouseleave", evt);
    };
    const handleMouseEnter = (evt) => {
      hovering.value = true;
      emit2("mouseenter", evt);
    };
    const handleKeydown = (evt) => {
      emit2("keydown", evt);
    };
    const select = () => {
      var _a2;
      (_a2 = _ref.value) == null ? void 0 : _a2.select();
    };
    const clear = () => {
      emit2(UPDATE_MODEL_EVENT, "");
      emit2(CHANGE_EVENT, "");
      emit2("clear");
      emit2(INPUT_EVENT, "");
    };
    watch(() => props.modelValue, () => {
      var _a2;
      nextTick(() => resizeTextarea());
      if (props.validateEvent) {
        (_a2 = elFormItem == null ? void 0 : elFormItem.validate) == null ? void 0 : _a2.call(elFormItem, "change").catch((err) => debugWarn());
      }
    });
    watch(nativeInputValue, (newValue) => {
      if (!_ref.value) {
        return;
      }
      const { trim, number } = props.modelModifiers;
      const elValue = _ref.value.value;
      const displayValue = (number || props.type === "number") && !/^0\d/.test(elValue) ? `${looseToNumber(elValue)}` : elValue;
      if (displayValue === newValue) {
        return;
      }
      if (document.activeElement === _ref.value && _ref.value.type !== "range") {
        if (trim && displayValue.trim() === newValue) {
          return;
        }
      }
      setNativeInputValue();
    });
    watch(() => props.type, async () => {
      await nextTick();
      setNativeInputValue();
      resizeTextarea();
    });
    onMounted(() => {
      if (!props.formatter && props.parser) ;
      setNativeInputValue();
      nextTick(resizeTextarea);
    });
    expose({
      input,
      textarea,
      ref: _ref,
      textareaStyle,
      autosize: /* @__PURE__ */ toRef(props, "autosize"),
      isComposing,
      focus,
      blur,
      select,
      clear,
      resizeTextarea
    });
    return (_ctx, _cache) => {
      return openBlock(), createElementBlock("div", {
        class: normalizeClass([
          unref(containerKls),
          {
            [unref(nsInput).bm("group", "append")]: _ctx.$slots.append,
            [unref(nsInput).bm("group", "prepend")]: _ctx.$slots.prepend
          }
        ]),
        style: normalizeStyle(unref(containerStyle)),
        onMouseenter: handleMouseEnter,
        onMouseleave: handleMouseLeave
      }, [
        createCommentVNode(" input "),
        _ctx.type !== "textarea" ? (openBlock(), createElementBlock(Fragment, { key: 0 }, [
          createCommentVNode(" prepend slot "),
          _ctx.$slots.prepend ? (openBlock(), createElementBlock("div", {
            key: 0,
            class: normalizeClass(unref(nsInput).be("group", "prepend"))
          }, [
            renderSlot(_ctx.$slots, "prepend")
          ], 2)) : createCommentVNode("v-if", true),
          createBaseVNode("div", {
            ref_key: "wrapperRef",
            ref: wrapperRef,
            class: normalizeClass(unref(wrapperKls))
          }, [
            createCommentVNode(" prefix slot "),
            _ctx.$slots.prefix || _ctx.prefixIcon ? (openBlock(), createElementBlock("span", {
              key: 0,
              class: normalizeClass(unref(nsInput).e("prefix"))
            }, [
              createBaseVNode("span", {
                class: normalizeClass(unref(nsInput).e("prefix-inner"))
              }, [
                renderSlot(_ctx.$slots, "prefix"),
                _ctx.prefixIcon ? (openBlock(), createBlock(unref(ElIcon), {
                  key: 0,
                  class: normalizeClass(unref(nsInput).e("icon"))
                }, {
                  default: withCtx(() => [
                    (openBlock(), createBlock(resolveDynamicComponent(_ctx.prefixIcon)))
                  ]),
                  _: 1
                }, 8, ["class"])) : createCommentVNode("v-if", true)
              ], 2)
            ], 2)) : createCommentVNode("v-if", true),
            createBaseVNode("input", mergeProps({
              id: unref(inputId),
              ref_key: "input",
              ref: input,
              class: unref(nsInput).e("inner")
            }, unref(attrs), {
              name: _ctx.name,
              minlength: _ctx.minlength,
              maxlength: _ctx.maxlength,
              type: _ctx.showPassword ? passwordVisible.value ? "text" : "password" : _ctx.type,
              disabled: unref(inputDisabled),
              readonly: _ctx.readonly,
              autocomplete: _ctx.autocomplete,
              tabindex: _ctx.tabindex,
              "aria-label": _ctx.ariaLabel,
              placeholder: _ctx.placeholder,
              style: _ctx.inputStyle,
              form: _ctx.form,
              autofocus: _ctx.autofocus,
              role: _ctx.containerRole,
              inputmode: _ctx.inputmode,
              onCompositionstart: unref(handleCompositionStart),
              onCompositionupdate: unref(handleCompositionUpdate),
              onCompositionend: unref(handleCompositionEnd),
              onInput: handleInput,
              onChange: handleChange,
              onKeydown: handleKeydown
            }), null, 16, ["id", "name", "minlength", "maxlength", "type", "disabled", "readonly", "autocomplete", "tabindex", "aria-label", "placeholder", "form", "autofocus", "role", "inputmode", "onCompositionstart", "onCompositionupdate", "onCompositionend"]),
            createCommentVNode(" suffix slot "),
            unref(suffixVisible) ? (openBlock(), createElementBlock("span", {
              key: 1,
              class: normalizeClass(unref(nsInput).e("suffix"))
            }, [
              createBaseVNode("span", {
                class: normalizeClass(unref(nsInput).e("suffix-inner"))
              }, [
                !unref(showClear) || !unref(showPwdVisible) || !unref(isWordLimitVisible) ? (openBlock(), createElementBlock(Fragment, { key: 0 }, [
                  renderSlot(_ctx.$slots, "suffix"),
                  _ctx.suffixIcon ? (openBlock(), createBlock(unref(ElIcon), {
                    key: 0,
                    class: normalizeClass(unref(nsInput).e("icon"))
                  }, {
                    default: withCtx(() => [
                      (openBlock(), createBlock(resolveDynamicComponent(_ctx.suffixIcon)))
                    ]),
                    _: 1
                  }, 8, ["class"])) : createCommentVNode("v-if", true)
                ], 64)) : createCommentVNode("v-if", true),
                unref(showClear) ? (openBlock(), createBlock(unref(ElIcon), {
                  key: 1,
                  class: normalizeClass([unref(nsInput).e("icon"), unref(nsInput).e("clear")]),
                  onMousedown: withModifiers(unref(NOOP), ["prevent"]),
                  onClick: clear
                }, {
                  default: withCtx(() => [
                    (openBlock(), createBlock(resolveDynamicComponent(_ctx.clearIcon)))
                  ]),
                  _: 1
                }, 8, ["class", "onMousedown"])) : createCommentVNode("v-if", true),
                unref(showPwdVisible) ? (openBlock(), createBlock(unref(ElIcon), {
                  key: 2,
                  class: normalizeClass([unref(nsInput).e("icon"), unref(nsInput).e("password")]),
                  onClick: handlePasswordVisible,
                  onMousedown: withModifiers(unref(NOOP), ["prevent"]),
                  onMouseup: withModifiers(unref(NOOP), ["prevent"])
                }, {
                  default: withCtx(() => [
                    (openBlock(), createBlock(resolveDynamicComponent(unref(passwordIcon))))
                  ]),
                  _: 1
                }, 8, ["class", "onMousedown", "onMouseup"])) : createCommentVNode("v-if", true),
                unref(isWordLimitVisible) ? (openBlock(), createElementBlock("span", {
                  key: 3,
                  class: normalizeClass([
                    unref(nsInput).e("count"),
                    unref(nsInput).is("outside", _ctx.wordLimitPosition === "outside")
                  ])
                }, [
                  createBaseVNode("span", {
                    class: normalizeClass(unref(nsInput).e("count-inner"))
                  }, toDisplayString(unref(textLength)) + " / " + toDisplayString(_ctx.maxlength), 3)
                ], 2)) : createCommentVNode("v-if", true),
                unref(validateState) && unref(validateIcon) && unref(needStatusIcon) ? (openBlock(), createBlock(unref(ElIcon), {
                  key: 4,
                  class: normalizeClass([
                    unref(nsInput).e("icon"),
                    unref(nsInput).e("validateIcon"),
                    unref(nsInput).is("loading", unref(validateState) === "validating")
                  ])
                }, {
                  default: withCtx(() => [
                    (openBlock(), createBlock(resolveDynamicComponent(unref(validateIcon))))
                  ]),
                  _: 1
                }, 8, ["class"])) : createCommentVNode("v-if", true)
              ], 2)
            ], 2)) : createCommentVNode("v-if", true)
          ], 2),
          createCommentVNode(" append slot "),
          _ctx.$slots.append ? (openBlock(), createElementBlock("div", {
            key: 1,
            class: normalizeClass(unref(nsInput).be("group", "append"))
          }, [
            renderSlot(_ctx.$slots, "append")
          ], 2)) : createCommentVNode("v-if", true)
        ], 64)) : (openBlock(), createElementBlock(Fragment, { key: 1 }, [
          createCommentVNode(" textarea "),
          createBaseVNode("textarea", mergeProps({
            id: unref(inputId),
            ref_key: "textarea",
            ref: textarea,
            class: [unref(nsTextarea).e("inner"), unref(nsInput).is("focus", unref(isFocused))]
          }, unref(attrs), {
            name: _ctx.name,
            minlength: _ctx.minlength,
            maxlength: _ctx.maxlength,
            tabindex: _ctx.tabindex,
            disabled: unref(inputDisabled),
            readonly: _ctx.readonly,
            autocomplete: _ctx.autocomplete,
            style: unref(textareaStyle),
            "aria-label": _ctx.ariaLabel,
            placeholder: _ctx.placeholder,
            form: _ctx.form,
            autofocus: _ctx.autofocus,
            rows: _ctx.rows,
            role: _ctx.containerRole,
            onCompositionstart: unref(handleCompositionStart),
            onCompositionupdate: unref(handleCompositionUpdate),
            onCompositionend: unref(handleCompositionEnd),
            onInput: handleInput,
            onFocus: unref(handleFocus),
            onBlur: unref(handleBlur),
            onChange: handleChange,
            onKeydown: handleKeydown
          }), null, 16, ["id", "name", "minlength", "maxlength", "tabindex", "disabled", "readonly", "autocomplete", "aria-label", "placeholder", "form", "autofocus", "rows", "role", "onCompositionstart", "onCompositionupdate", "onCompositionend", "onFocus", "onBlur"]),
          unref(isWordLimitVisible) ? (openBlock(), createElementBlock("span", {
            key: 0,
            style: normalizeStyle(countStyle.value),
            class: normalizeClass([
              unref(nsInput).e("count"),
              unref(nsInput).is("outside", _ctx.wordLimitPosition === "outside")
            ])
          }, toDisplayString(unref(textLength)) + " / " + toDisplayString(_ctx.maxlength), 7)) : createCommentVNode("v-if", true)
        ], 64))
      ], 38);
    };
  }
});
var Input = /* @__PURE__ */ _export_sfc$1(_sfc_main$j, [["__file", "input.vue"]]);
const ElInput = withInstall(Input);
const _export_sfc = (sfc, props) => {
  const target = sfc.__vccOpts || sfc;
  for (const [key, val] of props) {
    target[key] = val;
  }
  return target;
};
const _hoisted_1$1 = {
  key: 0,
  class: "panel ingest-panel jo-status"
};
const _hoisted_2$1 = {
  key: 0,
  class: "status-stale",
  role: "status"
};
const _hoisted_3$1 = {
  key: 1,
  class: "failure",
  role: "alert"
};
const _hoisted_4$1 = {
  key: 2,
  class: "modes"
};
const _hoisted_5$1 = { class: "feed-stats" };
const _hoisted_6$1 = ["title"];
const _hoisted_7$1 = { class: "chart-heading" };
const _hoisted_8$1 = { key: 0 };
const _hoisted_9$1 = ["aria-label"];
const _hoisted_10$1 = ["title"];
const _hoisted_11$1 = { key: 0 };
const _hoisted_12$1 = {
  key: 0,
  class: "chart-foot"
};
const _hoisted_13$1 = { class: "ingest-legend" };
const _hoisted_14$1 = { class: "feed-info" };
const _hoisted_15$1 = {
  key: 1,
  class: "failure",
  role: "alert"
};
const _hoisted_16$1 = { class: "cache-health queue" };
const _hoisted_17$1 = { class: "cache-health-heading" };
const _hoisted_18$1 = { class: "queue-charts" };
const _hoisted_19$1 = ["title"];
const _hoisted_20$1 = { key: 0 };
const _hoisted_21$1 = { class: "cache-health repair" };
const _hoisted_22$1 = { class: "cache-health-heading" };
const _hoisted_23$1 = { class: "cache-metrics" };
const _hoisted_24$1 = { class: "hour-line" };
const _hoisted_25$1 = { key: 0 };
const _hoisted_26$1 = {
  key: 1,
  class: "failure"
};
const _hoisted_27$1 = { class: "cache-health integrity" };
const _hoisted_28$1 = { class: "cache-health-heading" };
const _hoisted_29$1 = { key: 0 };
const _hoisted_30$1 = { class: "cache-metrics hour-grid" };
const _hoisted_31$1 = { key: 0 };
const _hoisted_32$1 = {
  key: 0,
  class: "failure"
};
const _hoisted_33$1 = {
  class: "hour-bar",
  "aria-hidden": "true"
};
const _hoisted_34$1 = ["title"];
const _hoisted_35$1 = { class: "hour-line" };
const _hoisted_36$1 = { key: 0 };
const _hoisted_37$1 = { key: 2 };
const _hoisted_38$1 = {
  key: 3,
  class: "failure"
};
const _hoisted_39$1 = { class: "cache-health manual-state" };
const _hoisted_40$1 = { class: "cache-health-heading" };
const _hoisted_41$1 = { class: "cache-metrics" };
const _hoisted_42$1 = ["value", "max"];
const _hoisted_43$1 = { key: 1 };
const _hoisted_44$1 = { key: 2 };
const _hoisted_45$1 = {
  key: 3,
  class: "panel-empty"
};
const _hoisted_46$1 = {
  key: 1,
  class: "panel table-panel jo-stations"
};
const _hoisted_47$1 = { class: "panel-heading" };
const _hoisted_48$1 = {
  key: 0,
  class: "badge good",
  title: "同一台网下，任一实时通道在线即计为一台"
};
const _hoisted_49$1 = {
  key: 0,
  class: "failure",
  role: "alert"
};
const _hoisted_50$1 = {
  key: 1,
  class: "table-scroll"
};
const _hoisted_51$1 = { "aria-label": "JOPENS 实时通道" };
const _hoisted_52$1 = ["title"];
const _hoisted_53$1 = {
  "data-label": "项目",
  class: "station-project"
};
const _hoisted_54$1 = { class: "connection" };
const _hoisted_55$1 = { key: 1 };
const _hoisted_56$1 = { "data-label": "位置码" };
const _hoisted_57$1 = { "data-label": "分量" };
const _hoisted_58$1 = { "data-label": "采样率" };
const _hoisted_59$1 = { "data-label": "采集模式" };
const _hoisted_60$1 = {
  key: 0,
  class: "supplement"
};
const _hoisted_61$1 = {
  class: "file-count",
  "data-label": "SAC 文件数"
};
const _hoisted_62$1 = {
  class: "timestamp",
  "data-label": "最新波形时间"
};
const _hoisted_63$1 = {
  class: "timestamp",
  "data-label": "最新数据时间"
};
const _hoisted_64$1 = { key: 0 };
const _hoisted_65$1 = {
  colspan: "10",
  class: "empty"
};
const _hoisted_66$1 = {
  key: 2,
  class: "pagination"
};
const _hoisted_67$1 = {
  key: 2,
  class: "interactive-form jo"
};
const _hoisted_68$1 = { class: "server panel" };
const _hoisted_69$1 = {
  key: 0,
  class: "draft"
};
const _hoisted_70$1 = ["disabled"];
const _hoisted_71$1 = { class: "server-buttons" };
const _hoisted_72$1 = {
  key: 0,
  class: "settings-note"
};
const _hoisted_73$1 = {
  key: 1,
  class: "failure",
  role: "alert"
};
const _hoisted_74$1 = {
  key: 2,
  class: "success-note",
  role: "status"
};
const _hoisted_75$1 = {
  key: 3,
  class: "settings-note"
};
const _hoisted_76$1 = { key: 0 };
const _hoisted_77$1 = { class: "panel mode-panel" };
const _hoisted_78$1 = { "aria-label": "JOPENS 采集方式" };
const _hoisted_79$1 = ["aria-pressed", "onClick"];
const _hoisted_80$1 = ["disabled"];
const _hoisted_81$1 = {
  key: 0,
  class: "mode-options"
};
const _hoisted_82$1 = { class: "mode-description" };
const _hoisted_83$1 = {
  key: 0,
  class: "toggle"
};
const _hoisted_84$1 = {
  key: 1,
  class: "toggle"
};
const _hoisted_85$1 = {
  key: 2,
  class: "settings-note"
};
const _hoisted_86$1 = {
  key: 3,
  class: "settings-note"
};
const _hoisted_87$1 = {
  key: 0,
  class: "mode-description"
};
const _hoisted_88$1 = { class: "toggle" };
const _hoisted_89$1 = { class: "settings-note" };
const _hoisted_90$1 = {
  key: 1,
  class: "mode-description"
};
const _hoisted_91$1 = { class: "toggle" };
const _hoisted_92$1 = {
  key: 2,
  class: "wide repair-options"
};
const _hoisted_93$1 = { class: "toggle" };
const _hoisted_94$1 = { class: "schedule-fields" };
const _hoisted_95$1 = { class: "schedule-fields" };
const _hoisted_96$1 = ["value"];
const _hoisted_97$1 = ["onUpdate:modelValue", "min", "max"];
const _hoisted_98$1 = { class: "row" };
const _hoisted_99$1 = { class: "toggle" };
const _hoisted_100$1 = { class: "toggle" };
const _hoisted_101$1 = { class: "toggle" };
const _hoisted_102$1 = {
  key: 3,
  class: "subscription"
};
const _hoisted_103$1 = { class: "components" };
const _hoisted_104$1 = {
  key: 4,
  class: "schedule-fields wide timing"
};
const _hoisted_105$1 = {
  key: 5,
  class: "overlap wide"
};
const _hoisted_106$1 = {
  key: 1,
  class: "history-grid"
};
const _hoisted_107$1 = { class: "range-box" };
const _hoisted_108$1 = { class: "hour-pick" };
const _hoisted_109$1 = {
  class: "quick-ranges",
  role: "group",
  "aria-label": "快速选择补采时间"
};
const _hoisted_110$1 = ["aria-pressed", "onClick"];
const _hoisted_111$1 = { class: "date-pair" };
const _hoisted_112$1 = { class: "settings-note" };
const _hoisted_113$1 = { class: "task-box" };
const _hoisted_114$1 = {
  key: 0,
  class: "settings-note"
};
const _hoisted_115$1 = ["value", "max"];
const _hoisted_116$1 = {
  key: 1,
  class: "task-detail"
};
const _hoisted_117$1 = {
  key: 2,
  class: "settings-note"
};
const _hoisted_118$1 = {
  key: 3,
  class: "task-error"
};
const _hoisted_119$1 = { class: "channel-title" };
const _hoisted_120$1 = { key: 0 };
const _hoisted_121$1 = { class: "row channel-tools" };
const _hoisted_122$1 = { class: "check" };
const _hoisted_123$1 = {
  key: 2,
  class: "channels"
};
const _hoisted_124$1 = ["value"];
const _hoisted_125$1 = { key: 0 };
const _hoisted_126$1 = {
  key: 3,
  class: "settings-note"
};
const pageSize = 200;
const _sfc_main$i = {
  __name: "Jopens",
  props: {
    api: { type: Function, required: true },
    view: { type: String, default: "status" },
    projectsForStation: Function,
    stationFilters: Object,
    realtimeRefreshSeconds: Number,
    review: Object
  },
  emits: ["dirty", "review", "reviewed"],
  setup(__props, { expose: __expose, emit: __emit }) {
    function stationTime(value) {
      if (!value) return "—";
      const [time, fraction = ""] = value.split(".");
      return time + "." + fraction.slice(0, 6).padEnd(6, "0");
    }
    const props = __props;
    const emit2 = __emit;
    const config = /* @__PURE__ */ ref(null);
    const error = /* @__PURE__ */ ref("");
    const search = /* @__PURE__ */ ref("");
    const controller = new AbortController();
    const read = async (path, signal = controller.signal) => (await props.api("jopens" + path, { signal })).json();
    const lastStatusUpdate = /* @__PURE__ */ ref("");
    const statusClock = new Intl.DateTimeFormat("zh-CN", {
      timeZone: "Asia/Shanghai",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hourCycle: "h23"
    });
    let timer;
    function errorText(err, fallback) {
      const text = typeof err === "string" ? err : err?.message || "";
      if (/database is (locked|busy)|SQLITE_BUSY/i.test(text)) return "数据库正忙，请稍后重试。";
      if (/disk is full|no space left|SQLITE_FULL/i.test(text)) return "存储空间不足，请清理空间后重试。";
      if (err?.name === "TimeoutError" || /deadline exceeded|timed? ?out/i.test(text)) return "请求超时，请检查网络和服务器状态。";
      if (/failed to fetch|networkerror|load failed|connection refused/i.test(text)) return "无法连接服务器，请检查网络和服务地址。";
      if (err instanceof SyntaxError) return "服务器返回的数据格式异常，请刷新页面后重试。";
      return /[\u4e00-\u9fff]/.test(text) && !/[a-zA-Z]{2,}\s+[a-z]{2,}/.test(text) ? text : fallback;
    }
    async function refresh() {
      try {
        if (props.view === "stations") await loadStations();
        else {
          const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(8e3)]);
          const snapshot2 = await read("/status", signal);
          signal.throwIfAborted();
          if (!snapshot2?.auto || !snapshot2.manual || !snapshot2.integrity || !Array.isArray(snapshot2.history) || !Number.isFinite(snapshot2.window_end_minute) || !Number.isFinite(snapshot2.round_window_end)) {
            throw new Error("运行状态数据不完整");
          }
          data.value = snapshot2;
          lastStatusUpdate.value = statusClock.format();
        }
        error.value = "";
      } catch (e) {
        error.value = errorText(e, data.value ? "状态更新失败。" : "状态更新失败，正在重试。");
      }
      if (!controller.signal.aborted) timer = setTimeout(refresh, 3e3);
    }
    onMounted(() => {
      if (props.view !== "settings") refresh();
      if (props.view === "stations") refreshCounts();
    });
    onActivated(() => {
      if (props.view !== "settings") return;
      load();
      timer = setInterval(() => {
        if (history2.value.running || isHistory.value) load();
      }, 3e3);
    });
    onDeactivated(() => clearInterval(timer));
    onBeforeUnmount(() => {
      controller.abort();
      clearTimeout(timer);
    });
    const data = /* @__PURE__ */ ref(null);
    const hour = computed(() => data.value?.hour);
    const localStamp = (seconds) => new Date((seconds + 28800) * 1e3).toISOString().slice(0, 19);
    const hourTitle = computed(() => hour.value ? localStamp(hour.value.start).slice(5, 16).replace("T", " ") + " – " + clock(hour.value.start + 3600) : "");
    const hourSummary = computed(() => {
      const h2 = hour.value;
      const result = h2?.selected && !data.value.hour_error ? h2 : null;
      return [
        ["complete", "完整", result?.complete],
        ["partial", "缺测", result?.partial.length],
        ["pending-file", "待核验", result?.pending],
        ["unknown", "无记录", result?.absent.length]
      ];
    });
    const auto = computed(() => data.value?.auto);
    const integrity = computed(() => data.value?.integrity);
    const repairLabels = [["pending", "待核查"], ["retrying", "待重试"], ["unresolved", "未修复"], ["fixed", "已修复"]];
    const phase = computed(() => {
      const s = data.value;
      if (!s.enabled) return "已关闭";
      if (!s.connected) return s.error ? "等待重连" : "连接中";
      if (!s.online) return "等待波形";
      return s.online < s.selected ? "部分通道收数" : "实时采集中";
    });
    const scheduled = computed(() => {
      const a = auto.value;
      if (!a.running) return "已关闭";
      if (a.current) return "采集中";
      if (a.next) return "等待下轮";
      return "准备中";
    });
    const currentMinute = computed(() => data.value.window_end_minute + 60);
    const live = computed(() => data.value.current_live);
    const liveRows = computed(() => {
      const rows2 = data.value.history.filter((r) => r.live.enabled && r.minute > currentMinute.value - 3600).map((r) => ({ minute: r.minute, ...r.live }));
      if (live.value?.enabled || data.value.enabled) {
        rows2.push({ minute: currentMinute.value, ...live.value });
      }
      return rows2;
    });
    const rounds = computed(() => data.value?.rounds ?? []);
    const lastRound = computed(() => rounds.value.at(-1));
    const clock = (seconds, precise = false) => new Date((seconds + 28800) * 1e3).toISOString().slice(11, precise ? 19 : 16);
    const duration = (seconds) => seconds && seconds % 60 === 0 ? seconds / 60 + " 分钟" : seconds + " 秒";
    function number(value) {
      return value == null ? "—" : value.toLocaleString("zh-CN");
    }
    const countLabels = [["samples", "接收"], ["added", "新增"], ["duplicates", "重复"]];
    const legend = [["good", "有收数"], ["warning", "重连或重试"], ["danger", "解码或写入失败"], ["idle", "无收数"], ["missing", "无统计"]];
    function countTip(row) {
      return countLabels.map(([key, label]) => label + " " + number(row[key])).join(" · ");
    }
    const queueCharts = [
      { id: "depth", title: "积压峰值", unit: "包", lines: [["queue_peak", "积压峰值", "var(--accent)"]] },
      { id: "wait", title: "入队 / 等锁", unit: "ms", lines: [["wait_max_ms", "入队", "var(--accent)"], ["lock_wait_max_ms", "等锁", "#d98924"]] },
      { id: "write", title: "最长写入", unit: "ms", lines: [["write_max_ms", "写入", "#119887"]] },
      { id: "adjust", title: "时间校正", unit: "包", lines: [["adjusted", "校正", "#6281da"]] }
    ].map((chart) => ({ ...chart, format: (value) => number(value) + " " + chart.unit, empty: "暂无统计" }));
    const liveTimeline = computed(() => {
      const byMinute = new Map(liveRows.value.map((r) => [r.minute, r]));
      return Array.from({ length: 60 }, (_, i) => {
        const minute = currentMinute.value - (59 - i) * 60;
        return { minute, sample: byMinute.get(minute) };
      });
    });
    const liveTrend = computed(() => {
      const peak = Math.max(0, ...liveRows.value.map((r) => r.samples || 0));
      const bars = liveTimeline.value.map(({ minute, sample: row }) => {
        const tone = !row ? "missing" : row.failed || row.decode_errors ? "danger" : row.reconnects || row.write_retries ? "warning" : row.samples ? "good" : "idle";
        const height = row ? Math.max(tone === "danger" || tone === "warning" ? 12 : 4, 100 * (row.samples || 0) / Math.max(peak, 1)) + "%" : "100%";
        const tip = clock(minute) + " · " + (row ? countTip(row) + " · 重连 " + number(row.reconnects) + " · 写入失败 " + number(row.failed) + " · 写入重试 " + number(row.write_retries ?? 0) + " · 解码失败 " + number(row.decode_errors ?? 0) + (row.last_decode_error ? " · " + row.last_decode_error : "") : "无统计");
        return { minute, tone, height, tip };
      });
      return { bars: liveRows.value.length ? bars : [], peak };
    });
    const roundTrend = computed(() => {
      const peak = Math.max(0, ...rounds.value.map((r) => r.samples));
      const end2 = data.value.round_window_end;
      const width = Math.min(5, data.value.interval / 3600 * 69);
      const bars = rounds.value.map((row) => ({
        left: Math.max(0, Math.min(100 - width, (row.end - end2 + 3600) / 36 - width / 2)) + "%",
        width: width + "%",
        height: Math.max(4, 100 * row.samples / Math.max(1, peak)) + "%",
        tone: row.failed ? "danger" : row.samples ? "good" : "idle",
        tip: clock(row.start, true) + " – " + clock(row.end, true) + " · " + countTip(row) + " · 失败或缺测 " + number(row.failed)
      }));
      return { bars, peak, end: end2 };
    });
    const feeds = computed(() => {
      const s = data.value, a = auto.value, r = lastRound.value;
      return [
        {
          key: "live",
          title: "实时采集",
          icon: data_line_default,
          protocol: "SSS",
          state: phase.value,
          tone: s.error ? "offline" : !s.enabled ? "neutral" : !s.online || s.online < s.selected ? "warning" : "good",
          metrics: [["在线 / 已选", s.online + " / " + s.selected], ["速率（点/秒）", number(s.connected ? s.speed : 0)], ["订阅方式", s.connected ? s.wide ? "全站订阅" : s.compact ? "正则订阅" : "按台站订阅" : "未连接"]],
          period: "本分钟",
          range: clock(currentMinute.value, true) + " – " + clock(s.round_window_end, true),
          counts: live.value,
          trend: liveTrend.value,
          legend,
          empty: s.enabled ? "等待实时数据" : "实时采集已关闭",
          axis: clock(currentMinute.value - 3540) + " – " + clock(currentMinute.value),
          info: [
            ["最新波形", stationTime(s.last_received)],
            ["最新数据", stationTime(s.last_sample)],
            ["重连 / 写入失败", number(live.value?.reconnects) + " / " + number(live.value?.failed) + " 次"],
            ["解码失败 / 写入重试", number(live.value?.decode_errors ?? 0) + " / " + number(live.value?.write_retries ?? 0) + " 次"]
          ]
        },
        {
          key: "scheduled",
          title: "定时采集",
          icon: clock_default,
          protocol: "AWS",
          state: scheduled.value,
          tone: a.error ? "offline" : a.running ? "good" : "neutral",
          metrics: [["已选通道", number(s.scheduled_count)], ["采集周期", duration(s.interval)], ["采集延迟", duration(s.delay)]],
          period: "上一轮",
          range: r ? clock(r.start, true) + " – " + clock(r.end, true) : a.running ? "等待首轮完成" : "暂无记录",
          counts: r,
          trend: roundTrend.value,
          empty: a.running ? "等待首轮采集完成" : "定时采集已关闭",
          legend: [["good", "有收数"], ["danger", "失败或缺测"], ["idle", "无收数"]],
          axis: clock(s.round_window_end - 3600) + " – " + clock(s.round_window_end),
          info: [
            ["最新波形", stationTime(a.last_write)],
            a.current ? ["正在采集", a.current] : ["下次执行", a.running && a.next || "—"],
            ["跳过 / 失败或缺测", r ? number(r.skipped) + " / " + number(r.failed) + " 次" : "—"],
            ["与实时采集重叠", number(s.shared) + " 个通道" + (a.running && s.shared ? "，仅补缺测点" : "")]
          ]
        }
      ];
    });
    const fileCounts = /* @__PURE__ */ ref(null);
    let countsLoading = false;
    async function refreshCounts() {
      if (countsLoading) return;
      countsLoading = true;
      try {
        fileCounts.value = await read("/file-counts");
      } catch {
        fileCounts.value = null;
      } finally {
        countsLoading = false;
      }
    }
    __expose({ refreshCounts });
    const menu = /* @__PURE__ */ ref([]);
    const stats = /* @__PURE__ */ ref({});
    const filter = /* @__PURE__ */ ref("all");
    const page = /* @__PURE__ */ ref(1);
    const loading = /* @__PURE__ */ ref(false);
    const menuError = /* @__PURE__ */ ref("");
    async function reloadMenu() {
      if (!config.value?.address) return;
      loading.value = true;
      try {
        menu.value = await (await props.api("jopens/menu", {
          signal: controller.signal,
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ address: config.value.address })
        })).json();
        menuError.value = "";
      } catch (e) {
        menuError.value = errorText(e, "通道目录更新失败，暂用已有信息。");
      } finally {
        loading.value = false;
      }
    }
    async function loadStations() {
      const [settings, channels2] = await Promise.all([read(""), read("/stations")]);
      const changed = settings.config.address !== config.value?.address;
      config.value = settings.config;
      stats.value = channels2;
      if (changed) {
        menu.value = [];
        menuError.value = "";
        if (config.value.address) await reloadMenu();
      }
    }
    const rows = computed(() => [.../* @__PURE__ */ new Set([...menu.value, ...Object.keys(stats.value)])].sort().map((id) => {
      const [network, station, location2, channel] = id.split(".");
      const { live: live2, scheduled: scheduled2, online, backfill } = stats.value[id] || {};
      const enabled = !!live2 && config.value.realtime;
      const timed = !!scheduled2 && config.value.enabled;
      const mode2 = enabled ? timed ? "实时 + 定时" : "实时采集" : timed ? "定时采集" : "";
      return {
        id,
        station: network + "." + station,
        stationCode: station,
        location: location2,
        channel,
        live: live2,
        rate: live2?.rate || scheduled2?.rate,
        mode: mode2 || (backfill ? "" : live2 || scheduled2 ? "已关闭" : "未选择"),
        supplement: backfill === "manual" ? "手动补采中" : backfill === "automatic" ? "自动补采中" : "",
        online: enabled && online,
        offline: enabled && !online
      };
    }));
    const stationCountAll = computed(() => new Set(rows.value.map((row) => row.station)).size);
    const onlineStationCount = computed(() => new Set(rows.value.filter((row) => row.online).map((row) => row.station)).size);
    const filtered = computed(() => {
      const term = search.value.trim().toUpperCase();
      const matching = term ? rows.value.filter((row) => row.id.includes(term)) : rows.value;
      return filter.value === "all" ? matching : matching.filter((row) => row[filter.value]);
    });
    const pages = computed(() => Math.max(1, Math.ceil(filtered.value.length / pageSize)));
    const shown = computed(() => filtered.value.slice((page.value - 1) * pageSize, page.value * pageSize));
    if (props.view === "stations") {
      watch([search, filter], () => {
        page.value = 1;
      });
      watch(pages, (n) => {
        page.value = Math.min(page.value, n);
      });
    }
    const modes = [["live", "实时采集", data_line_default], ["scheduled", "定时采集", clock_default], ["history", "手动补采", download_default]];
    const repairFields = [
      ["grace", "迟到等待", 0, 3600, "秒"],
      ["attempts", "每阶段尝试上限", 1, 10, "次"],
      ["workers", "并发任务", 1, 4, "个"],
      ["lookback", "断点追溯范围", 1, 168, "小时"]
    ];
    const percent = (n, total) => total ? Math.floor(n * 1e6 / total) / 1e4 + "%" : "—";
    const mode = /* @__PURE__ */ ref("live");
    const saved = /* @__PURE__ */ ref(null);
    function snapshot(c) {
      return JSON.stringify([
        c.version,
        c.repair,
        c.reconnect,
        c.timeout,
        c.fetch_full,
        c.address,
        c.username,
        c.password || "",
        c.realtime,
        c.compact_stations,
        c.enabled,
        c.interval,
        c.delay,
        c.channels ?? [],
        c.scheduled_channels ?? []
      ]);
    }
    const dirty = computed(() => !!saved.value && !!config.value && snapshot(config.value) !== snapshot(saved.value.config));
    if (props.view === "settings") watch(dirty, (value) => {
      emit2("dirty", value);
      if (value) message.value = "";
    });
    const history2 = /* @__PURE__ */ ref({});
    const manual = /* @__PURE__ */ ref([]);
    const channels = /* @__PURE__ */ ref([]);
    const onlySelected = /* @__PURE__ */ ref(false);
    const begin = /* @__PURE__ */ ref("");
    const end = /* @__PURE__ */ ref("");
    const quickRanges = [[1, "1 天"], [3, "3 天"], [7, "7 天"], [15, "15 天"], ["month", "1 个月"]];
    const quickRange = /* @__PURE__ */ ref(null);
    const untilNow = /* @__PURE__ */ ref(false);
    function chooseRange(range) {
      if (!range) return;
      quickRange.value = range;
      const finish = new Date(Date.now() + 8 * 36e5);
      if (!untilNow.value) finish.setUTCHours(0, 0, 0, 0);
      const start = new Date(finish);
      if (range === "month") {
        start.setUTCDate(0);
        start.setUTCDate(Math.min(finish.getUTCDate(), start.getUTCDate()));
      } else {
        start.setUTCDate(start.getUTCDate() - range);
      }
      begin.value = start.toISOString().slice(0, 19);
      end.value = finish.toISOString().slice(0, 19);
    }
    const busy = /* @__PURE__ */ ref("");
    const message = /* @__PURE__ */ ref("");
    const isLive = computed(() => mode.value === "live");
    const isHistory = computed(() => mode.value === "history");
    const taskLabel = computed(() => {
      const task = history2.value;
      if (task.running) return "补采中";
      if (task.resumable) return "已暂停";
      return task.last || task.failed ? "已结束" : "未开始";
    });
    const taskDetail = computed(() => {
      const value = history2.value.current || history2.value.last || "";
      const [id, ...time] = value.split(" ");
      return { id, time: time.join(" ") };
    });
    const selected = computed({
      get: () => isHistory.value ? manual.value : isLive.value ? config.value.channels : config.value.scheduled_channels,
      set: (value) => {
        if (isHistory.value) manual.value = value;
        else if (isLive.value) config.value.channels = value;
        else config.value.scheduled_channels = value;
      }
    });
    const sharedCount = computed(() => {
      if (!config.value?.realtime) return 0;
      const liveIds = new Set(config.value.channels);
      return config.value.scheduled_channels.filter((id) => liveIds.has(id)).length;
    });
    const tabState = (key) => {
      const c = config.value;
      if (key === "history") return taskLabel.value;
      if (key === "live") return c.realtime ? c.channels.length + " 通道" : "已关闭";
      return c.enabled ? c.scheduled_channels.length + " 通道" : "已关闭";
    };
    function prepareReview(h2) {
      if (!h2?.partial?.length) {
        error.value = "上小时没有缺测通道";
        return;
      }
      if (dirty.value) {
        error.value = "请先保存当前设置，再选择上小时的通道";
        return;
      }
      changeMode("history");
      quickRange.value = null;
      begin.value = localStamp(h2.start);
      end.value = localStamp(h2.start + 3600);
      manual.value = [...h2.partial];
      onlySelected.value = true;
      message.value = "已选上小时缺测的 " + manual.value.length + " 个通道，请核对后开始补采";
    }
    if (props.view === "settings") watch([() => props.review, config, busy], ([review, c, working]) => {
      if (!review || !c || working) return;
      emit2("reviewed");
      prepareReview(review);
    }, { flush: "post" });
    const visible = computed(() => {
      const term = search.value.trim().toUpperCase();
      const ids = onlySelected.value ? selected.value : channels.value;
      return ids.filter((id) => id.includes(term));
    });
    const stationCount = computed(() => new Set(selected.value.map((id) => id.split(".").slice(0, 2).join("."))).size);
    const components = computed(() => [...new Set(selected.value.map((id) => id.split(".")[3]))].sort());
    const passwordStored = computed(() => saved.value.password_set && config.value.address === saved.value.config.address && config.value.username === saved.value.config.username);
    const request = async (path = "", data2, method = "PUT") => {
      const options = data2 ? { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(data2) } : {};
      return (await props.api("jopens" + path, { ...options, signal: controller.signal })).json();
    };
    let refreshing = false;
    async function load() {
      if (refreshing || busy.value) return;
      refreshing = true;
      try {
        const result = await request();
        if (busy.value || controller.signal.aborted) return;
        history2.value = result.history;
        if (config.value && (dirty.value || snapshot(result.config) === snapshot(saved.value.config))) return;
        saved.value = result;
        config.value = structuredClone(result.config);
        channels.value = [.../* @__PURE__ */ new Set([...config.value.channels, ...config.value.scheduled_channels])];
        manual.value = [...channels.value];
        if (config.value.address) await action("menu");
      } catch (e) {
        error.value = errorText(e, "无法读取连接设置，请稍后重试。");
      } finally {
        refreshing = false;
      }
    }
    function changeMode(key) {
      mode.value = key;
      search.value = message.value = error.value = "";
      onlySelected.value = false;
    }
    function addressChanged(address) {
      const cfg = config.value;
      if (address === cfg.address) return;
      const count = (/* @__PURE__ */ new Set([...cfg.channels, ...cfg.scheduled_channels, ...manual.value])).size;
      if (count && !window.confirm(`更换服务器会清空实时、定时和历史补采中已选的 ${count} 个通道，是否继续？`)) return;
      cfg.address = address;
      message.value = "";
      channels.value = [];
      config.value.channels = [];
      config.value.scheduled_channels = [];
      manual.value = [];
      config.value.password = "";
    }
    function dateTime(value) {
      return value.replace("T", " ") + (value.length === 16 ? ":00" : "");
    }
    async function action(kind) {
      if (kind === "save" && (!dirty.value || busy.value)) return;
      busy.value = kind;
      message.value = error.value = "";
      try {
        const cfg = config.value;
        if (kind === "partial") {
          const result = await read("/status");
          if (result.hour_error) throw new Error("无法读取上小时 SAC 核验记录");
          prepareReview(result.hour);
        } else if (kind === "login") {
          await request("/login", { address: cfg.address, username: cfg.username, password: cfg.password });
          message.value = "SSS 登录成功";
        } else if (kind === "menu") {
          const ids = await request("/menu", { address: cfg.address });
          message.value = "已同步 " + ids.length + " 个通道";
          channels.value = [.../* @__PURE__ */ new Set([...ids, ...cfg.channels, ...cfg.scheduled_channels, ...manual.value])];
        } else if (kind === "save") {
          const result = await request("", cfg);
          config.value = structuredClone(result.config);
          saved.value = result;
          message.value = "JOPENS 设置已生效";
        } else if (kind === "resume") {
          history2.value = (await request("/history/resume", {}, "POST")).history;
        } else if (kind === "discard") {
          history2.value = (await request("/history/checkpoint", {}, "DELETE")).history;
        } else if (kind === "start") {
          const options = { address: cfg.address, channels: manual.value };
          history2.value = (await request("/history", { config: options, begin: dateTime(begin.value), end: dateTime(end.value) })).history;
        } else {
          history2.value = (await request("/history", {}, "DELETE")).history;
        }
      } catch (e) {
        const fallback = {
          save: "保存连接设置失败，请检查配置后重试。",
          login: "登录失败，请检查服务器地址、用户名和密码。",
          menu: "同步通道失败，请检查服务器地址和连接状态。"
        };
        error.value = errorText(e, fallback[kind] || "补采操作失败，请稍后重试。");
      } finally {
        busy.value = "";
      }
    }
    return (_ctx, _cache) => {
      return __props.view === "status" ? (openBlock(), createElementBlock("section", _hoisted_1$1, [
        _cache[54] || (_cache[54] = createBaseVNode("div", { class: "panel-heading status-heading" }, [
          createBaseVNode("h2", null, [
            createTextVNode("JOPENS 运行状态 "),
            createBaseVNode("span", { class: "config-path" }, "每 3 秒更新 · 近 60 分钟")
          ])
        ], -1)),
        error.value && data.value ? (openBlock(), createElementBlock("p", _hoisted_2$1, toDisplayString(error.value) + " 显示上次更新的数据（北京时间 " + toDisplayString(lastStatusUpdate.value) + "），正在重试。 ", 1)) : error.value ? (openBlock(), createElementBlock("p", _hoisted_3$1, toDisplayString(error.value), 1)) : createCommentVNode("", true),
        data.value ? (openBlock(), createElementBlock("div", _hoisted_4$1, [
          (openBlock(true), createElementBlock(Fragment, null, renderList(feeds.value, (feed) => {
            return openBlock(), createElementBlock("article", {
              key: feed.key,
              class: normalizeClass(["feed", feed.key])
            }, [
              createBaseVNode("header", null, [
                (openBlock(), createBlock(resolveDynamicComponent(feed.icon))),
                createBaseVNode("h3", null, [
                  createTextVNode(toDisplayString(feed.title) + " ", 1),
                  createBaseVNode("small", null, toDisplayString(feed.protocol), 1)
                ]),
                createBaseVNode("span", {
                  class: normalizeClass(["badge", feed.tone]),
                  role: "status"
                }, toDisplayString(feed.state), 3)
              ]),
              createBaseVNode("dl", _hoisted_5$1, [
                (openBlock(true), createElementBlock(Fragment, null, renderList(feed.metrics, ([label, value]) => {
                  return openBlock(), createElementBlock("div", { key: label }, [
                    createBaseVNode("dt", null, toDisplayString(label), 1),
                    createBaseVNode("dd", null, toDisplayString(value), 1)
                  ]);
                }), 128)),
                (openBlock(), createElementBlock(Fragment, null, renderList(countLabels, ([key, label]) => {
                  return createBaseVNode("div", {
                    key,
                    title: feed.range
                  }, [
                    createBaseVNode("dt", null, toDisplayString(feed.period) + toDisplayString(label) + "（点）", 1),
                    createBaseVNode("dd", null, toDisplayString(number(feed.counts?.[key])), 1)
                  ], 8, _hoisted_6$1);
                }), 64))
              ]),
              createBaseVNode("div", _hoisted_7$1, [
                createBaseVNode("strong", null, toDisplayString(feed.key === "live" ? "每分钟" : "每轮") + "接收点数", 1),
                feed.trend.bars.length ? (openBlock(), createElementBlock("small", _hoisted_8$1, "峰值 " + toDisplayString(number(feed.trend.peak)) + " 点", 1)) : createCommentVNode("", true)
              ]),
              createBaseVNode("div", {
                class: normalizeClass(["ingest-chart", { empty: !feed.trend.bars.length }]),
                role: "img",
                "aria-label": feed.title + "近 60 分钟接收点数"
              }, [
                (openBlock(true), createElementBlock(Fragment, null, renderList(feed.trend.bars, (bar, i) => {
                  return openBlock(), createElementBlock("span", {
                    key: i,
                    class: normalizeClass(bar.tone),
                    style: normalizeStyle({ height: bar.height, left: bar.left, width: bar.width }),
                    title: bar.tip
                  }, null, 14, _hoisted_10$1);
                }), 128)),
                !feed.trend.bars.length ? (openBlock(), createElementBlock("small", _hoisted_11$1, toDisplayString(feed.empty), 1)) : createCommentVNode("", true)
              ], 10, _hoisted_9$1),
              feed.trend.bars.length ? (openBlock(), createElementBlock("div", _hoisted_12$1, [
                createBaseVNode("ul", _hoisted_13$1, [
                  (openBlock(true), createElementBlock(Fragment, null, renderList(feed.legend, ([color, label]) => {
                    return openBlock(), createElementBlock("li", { key: color }, [
                      createBaseVNode("i", {
                        class: normalizeClass(color)
                      }, null, 2),
                      createTextVNode(toDisplayString(label), 1)
                    ]);
                  }), 128))
                ]),
                createBaseVNode("small", null, toDisplayString(feed.axis), 1)
              ])) : createCommentVNode("", true),
              createBaseVNode("dl", _hoisted_14$1, [
                (openBlock(true), createElementBlock(Fragment, null, renderList(feed.info, ([label, value]) => {
                  return openBlock(), createElementBlock("div", { key: label }, [
                    createBaseVNode("dt", null, toDisplayString(label), 1),
                    createBaseVNode("dd", null, toDisplayString(value), 1)
                  ]);
                }), 128))
              ]),
              feed.key === "live" && data.value.error ? (openBlock(), createElementBlock("p", _hoisted_15$1, toDisplayString(data.value.error), 1)) : createCommentVNode("", true)
            ], 2);
          }), 128)),
          createBaseVNode("section", _hoisted_16$1, [
            createBaseVNode("div", _hoisted_17$1, [
              createBaseVNode("h3", null, [
                createVNode(unref(connection_default)),
                _cache[40] || (_cache[40] = createTextVNode("实时接收队列", -1))
              ]),
              createBaseVNode("small", null, "积压 " + toDisplayString(number(data.value.queue_depth)) + " / " + toDisplayString(number(data.value.queue_capacity)) + " 包", 1),
              createBaseVNode("small", null, "内存待写 " + toDisplayString(((data.value.pending_bytes || 0) / 1048576).toFixed(2)) + " / " + toDisplayString(data.value.buffer_limit / 1048576) + " MiB", 1)
            ]),
            createBaseVNode("div", _hoisted_18$1, [
              (openBlock(true), createElementBlock(Fragment, null, renderList(unref(queueCharts), (chart) => {
                return openBlock(), createElementBlock("section", {
                  class: "mini-metric",
                  key: chart.id
                }, [
                  createBaseVNode("h4", null, toDisplayString(chart.title) + "（" + toDisplayString(chart.unit) + "）", 1),
                  createBaseVNode("strong", null, [
                    (openBlock(true), createElementBlock(Fragment, null, renderList(chart.lines, ([key, label, color]) => {
                      return openBlock(), createElementBlock("span", { key }, [
                        createBaseVNode("i", {
                          style: normalizeStyle({ background: color }),
                          title: label
                        }, null, 12, _hoisted_19$1),
                        createTextVNode(toDisplayString(number(live.value?.[key])), 1)
                      ]);
                    }), 128))
                  ]),
                  liveRows.value.length ? renderSlot(_ctx.$slots, "trend", {
                    metric: chart,
                    rows: liveTimeline.value
                  }, void 0, true, 0) : createCommentVNode("", true)
                ]);
              }), 128))
            ]),
            !liveRows.value.length ? (openBlock(), createElementBlock("p", _hoisted_20$1, [..._cache[41] || (_cache[41] = [
              createBaseVNode("small", null, "近 60 分钟暂无队列统计", -1)
            ])])) : createCommentVNode("", true)
          ]),
          createBaseVNode("section", _hoisted_21$1, [
            createBaseVNode("div", _hoisted_22$1, [
              createBaseVNode("h3", null, [
                createVNode(unref(tools_default)),
                _cache[42] || (_cache[42] = createTextVNode("自动修复", -1))
              ]),
              createBaseVNode("span", {
                class: normalizeClass(["badge", { offline: integrity.value.unresolved, warn: integrity.value.current || integrity.value.retrying }])
              }, toDisplayString(!integrity.value.running ? "等待实时采集" : !integrity.value.enabled ? "已暂停" : integrity.value.current ? "处理中" : integrity.value.unresolved ? "存在未修复时段" : "监测中"), 3)
            ]),
            createBaseVNode("dl", _hoisted_23$1, [
              (openBlock(), createElementBlock(Fragment, null, renderList(repairLabels, ([key, label]) => {
                return createBaseVNode("div", { key }, [
                  createBaseVNode("dt", null, toDisplayString(label), 1),
                  createBaseVNode("dd", {
                    class: normalizeClass({ unresolved: key === "unresolved" && integrity.value[key] })
                  }, toDisplayString(integrity.value.running ? number(integrity.value[key]) : "—"), 3)
                ]);
              }), 64))
            ]),
            createBaseVNode("div", _hoisted_24$1, [
              createBaseVNode("span", null, [
                _cache[43] || (_cache[43] = createTextVNode("本次监测补回 ", -1)),
                createBaseVNode("b", null, toDisplayString(integrity.value.running ? number(integrity.value.added) : "—"), 1),
                _cache[44] || (_cache[44] = createTextVNode(" 点", -1))
              ]),
              _cache[45] || (_cache[45] = createBaseVNode("small", { title: "实时写入优先，迟到数据写入后只补剩余缺点。" }, "按通道和 5 分钟时段统计", -1))
            ]),
            integrity.value.current ? (openBlock(), createElementBlock("p", _hoisted_25$1, "正在处理 " + toDisplayString(integrity.value.current), 1)) : createCommentVNode("", true),
            integrity.value.error ? (openBlock(), createElementBlock("p", _hoisted_26$1, toDisplayString(integrity.value.error), 1)) : createCommentVNode("", true)
          ]),
          createBaseVNode("section", _hoisted_27$1, [
            createBaseVNode("div", _hoisted_28$1, [
              createBaseVNode("h3", null, [
                createVNode(unref(circle_check_default)),
                _cache[46] || (_cache[46] = createTextVNode("SAC 完整性 ", -1)),
                hour.value?.selected ? (openBlock(), createElementBlock("small", _hoisted_29$1, "上小时 " + toDisplayString(hourTitle.value), 1)) : createCommentVNode("", true)
              ]),
              hour.value?.selected && !data.value.hour_error ? (openBlock(), createElementBlock("span", {
                key: 0,
                class: normalizeClass(["badge", { good: hour.value.complete === hour.value.selected, warn: hour.value.partial.length }])
              }, toDisplayString(hour.value.complete === hour.value.selected ? "全部完整" : hour.value.partial.length ? "存在缺测" : hour.value.pending ? "核验中" : "有通道无记录"), 3)) : createCommentVNode("", true)
            ]),
            createBaseVNode("dl", _hoisted_30$1, [
              (openBlock(true), createElementBlock(Fragment, null, renderList(hourSummary.value, ([key, label, n]) => {
                return openBlock(), createElementBlock("div", { key }, [
                  createBaseVNode("dt", null, [
                    createBaseVNode("i", {
                      class: normalizeClass(key)
                    }, null, 2),
                    createTextVNode(toDisplayString(label), 1)
                  ]),
                  createBaseVNode("dd", null, [
                    createTextVNode(toDisplayString(number(n)) + " ", 1),
                    n != null ? (openBlock(), createElementBlock("small", _hoisted_31$1, "个通道")) : createCommentVNode("", true)
                  ])
                ]);
              }), 128))
            ]),
            data.value.hour_error ? (openBlock(), createElementBlock("p", _hoisted_32$1, "无法读取整小时核验记录")) : hour.value?.selected ? (openBlock(), createElementBlock(Fragment, { key: 1 }, [
              createBaseVNode("div", _hoisted_33$1, [
                (openBlock(true), createElementBlock(Fragment, null, renderList(hourSummary.value, ([key, label, n]) => {
                  return openBlock(), createElementBlock("span", {
                    key,
                    class: normalizeClass(key),
                    style: normalizeStyle({ flex: n }),
                    title: label + " " + number(n)
                  }, null, 14, _hoisted_34$1);
                }), 128))
              ]),
              createBaseVNode("div", _hoisted_35$1, [
                createBaseVNode("span", null, "已核验 " + toDisplayString(hour.value.complete + hour.value.partial.length) + " / " + toDisplayString(hour.value.selected) + " 个通道", 1),
                hour.value.expected ? (openBlock(), createElementBlock("span", _hoisted_36$1, "缺 " + toDisplayString(number(hour.value.missing)) + " 点", 1)) : createCommentVNode("", true),
                hour.value.partial.length ? (openBlock(), createElementBlock("button", {
                  key: 1,
                  onClick: _cache[0] || (_cache[0] = ($event) => emit2("review", hour.value))
                }, "选取缺测通道补采")) : createCommentVNode("", true)
              ])
            ], 64)) : (openBlock(), createElementBlock("p", _hoisted_37$1, [..._cache[47] || (_cache[47] = [
              createBaseVNode("small", null, "暂无启用的采集通道", -1)
            ])])),
            integrity.value.running && integrity.value.scan_error ? (openBlock(), createElementBlock("p", _hoisted_38$1, toDisplayString(integrity.value.scan_error), 1)) : createCommentVNode("", true)
          ]),
          createBaseVNode("section", _hoisted_39$1, [
            createBaseVNode("div", _hoisted_40$1, [
              createBaseVNode("h3", null, [
                createVNode(unref(download_default)),
                _cache[48] || (_cache[48] = createTextVNode("手动补采", -1))
              ]),
              createBaseVNode("span", {
                class: normalizeClass(["badge", data.value.manual.running ? "good" : data.value.manual.resumable ? "warning" : "neutral"])
              }, toDisplayString(data.value.manual.running ? "补采中" : data.value.manual.resumable ? "已暂停" : data.value.manual.total_seconds ? "已结束" : "未启动"), 3)
            ]),
            createBaseVNode("dl", _hoisted_41$1, [
              createBaseVNode("div", null, [
                _cache[49] || (_cache[49] = createBaseVNode("dt", null, "首轮进度", -1)),
                createBaseVNode("dd", null, toDisplayString(percent(data.value.manual.done_seconds, data.value.manual.total_seconds)), 1)
              ]),
              createBaseVNode("div", null, [
                _cache[50] || (_cache[50] = createBaseVNode("dt", null, "接收样点", -1)),
                createBaseVNode("dd", null, toDisplayString(data.value.manual.total_seconds ? number(data.value.manual.samples) : "—"), 1)
              ]),
              createBaseVNode("div", null, [
                _cache[51] || (_cache[51] = createBaseVNode("dt", null, "新增样点", -1)),
                createBaseVNode("dd", null, toDisplayString(data.value.manual.total_seconds ? number(data.value.manual.added) : "—"), 1)
              ]),
              createBaseVNode("div", null, [
                _cache[52] || (_cache[52] = createBaseVNode("dt", { title: "失败或缺测次数" }, "失败或缺测", -1)),
                createBaseVNode("dd", {
                  class: normalizeClass({ loss: data.value.manual.failed })
                }, toDisplayString(data.value.manual.total_seconds ? number(data.value.manual.failed) : "—"), 3)
              ])
            ]),
            data.value.manual.total_seconds ? (openBlock(), createElementBlock("progress", {
              key: 0,
              value: data.value.manual.done_seconds,
              max: data.value.manual.total_seconds,
              "aria-label": "手动补采首轮进度"
            }, null, 8, _hoisted_42$1)) : createCommentVNode("", true),
            !data.value.manual.total_seconds ? (openBlock(), createElementBlock("p", _hoisted_43$1, [..._cache[53] || (_cache[53] = [
              createBaseVNode("small", null, "可从完整性核验中选取缺测通道，或在设置中指定时段。", -1)
            ])])) : createCommentVNode("", true),
            data.value.manual.current ? (openBlock(), createElementBlock("p", _hoisted_44$1, "正在补采 " + toDisplayString(data.value.manual.current), 1)) : createCommentVNode("", true)
          ])
        ])) : !error.value ? (openBlock(), createElementBlock("p", _hoisted_45$1, "正在读取运行状态…")) : createCommentVNode("", true)
      ])) : __props.view === "stations" ? (openBlock(), createElementBlock("article", _hoisted_46$1, [
        createBaseVNode("div", _hoisted_47$1, [
          createBaseVNode("h2", null, [
            _cache[55] || (_cache[55] = createTextVNode("JOPENS 台站列表 ", -1)),
            config.value && !error.value ? (openBlock(), createElementBlock("span", _hoisted_48$1, "在线 " + toDisplayString(onlineStationCount.value) + " 台", 1)) : createCommentVNode("", true)
          ]),
          createBaseVNode("span", null, toDisplayString(stationCountAll.value) + " 台 · " + toDisplayString(rows.value.length) + " 个通道", 1),
          createBaseVNode("small", null, "实时状态每 " + toDisplayString(__props.realtimeRefreshSeconds) + " 秒刷新", 1)
        ]),
        (openBlock(), createBlock(resolveDynamicComponent(__props.stationFilters), {
          search: search.value,
          "onUpdate:search": _cache[1] || (_cache[1] = ($event) => search.value = $event),
          filter: filter.value,
          "onUpdate:filter": _cache[2] || (_cache[2] = ($event) => filter.value = $event),
          label: "搜索 JOPENS 台站"
        }, null, 40, ["search", "filter"])),
        error.value || menuError.value ? (openBlock(), createElementBlock("p", _hoisted_49$1, toDisplayString(error.value || menuError.value), 1)) : createCommentVNode("", true),
        !error.value ? (openBlock(), createElementBlock("div", _hoisted_50$1, [
          createBaseVNode("table", _hoisted_51$1, [
            createBaseVNode("thead", null, [
              createBaseVNode("tr", null, [
                _cache[56] || (_cache[56] = createBaseVNode("th", null, "台网.台站", -1)),
                _cache[57] || (_cache[57] = createBaseVNode("th", null, "项目", -1)),
                createBaseVNode("th", {
                  title: "按最近 " + (config.value?.timeout ?? "—") + " 秒的实时收数判断"
                }, "状态", 8, _hoisted_52$1),
                _cache[58] || (_cache[58] = createBaseVNode("th", null, "位置码", -1)),
                _cache[59] || (_cache[59] = createBaseVNode("th", null, "分量", -1)),
                _cache[60] || (_cache[60] = createBaseVNode("th", null, "采样率", -1)),
                _cache[61] || (_cache[61] = createBaseVNode("th", null, "采集模式", -1)),
                _cache[62] || (_cache[62] = createBaseVNode("th", { title: "当前通道已封存且仍在索引中的 SAC 文件，包含已转存文件" }, "SAC 文件数", -1)),
                _cache[63] || (_cache[63] = createBaseVNode("th", null, "最新波形时间", -1)),
                _cache[64] || (_cache[64] = createBaseVNode("th", null, "最新数据时间", -1))
              ])
            ]),
            createBaseVNode("tbody", null, [
              (openBlock(true), createElementBlock(Fragment, null, renderList(shown.value, (r) => {
                return openBlock(), createElementBlock("tr", {
                  key: r.id,
                  class: "station-row"
                }, [
                  createBaseVNode("td", null, toDisplayString(r.station), 1),
                  createBaseVNode("td", _hoisted_53$1, toDisplayString(__props.projectsForStation(r.stationCode) || "—"), 1),
                  createBaseVNode("td", _hoisted_54$1, [
                    r.online || r.offline ? (openBlock(), createElementBlock("span", {
                      key: 0,
                      class: normalizeClass(["badge", r.online ? "good" : "offline"])
                    }, toDisplayString(r.online ? "在线" : "离线"), 3)) : (openBlock(), createElementBlock("span", _hoisted_55$1, "—"))
                  ]),
                  createBaseVNode("td", _hoisted_56$1, toDisplayString(r.location || "—"), 1),
                  createBaseVNode("td", _hoisted_57$1, toDisplayString(r.channel), 1),
                  createBaseVNode("td", _hoisted_58$1, toDisplayString(r.rate ? r.rate + " Hz" : "—"), 1),
                  createBaseVNode("td", _hoisted_59$1, [
                    createTextVNode(toDisplayString(r.mode), 1),
                    r.supplement ? (openBlock(), createElementBlock("span", _hoisted_60$1, toDisplayString(r.supplement), 1)) : createCommentVNode("", true)
                  ]),
                  createBaseVNode("td", _hoisted_61$1, toDisplayString(fileCounts.value ? number(fileCounts.value[r.id] ?? 0) : "—"), 1),
                  createBaseVNode("td", _hoisted_62$1, toDisplayString(stationTime(r.live?.written)), 1),
                  createBaseVNode("td", _hoisted_63$1, toDisplayString(stationTime(r.live?.latest)), 1)
                ]);
              }), 128)),
              !shown.value.length ? (openBlock(), createElementBlock("tr", _hoisted_64$1, [
                createBaseVNode("td", _hoisted_65$1, toDisplayString(loading.value || !config.value ? "正在获取通道…" : config.value.address ? "没有匹配的通道" : "请先在系统设置中保存 JOPENS 服务器地址"), 1)
              ])) : createCommentVNode("", true)
            ])
          ])
        ])) : createCommentVNode("", true),
        pages.value > 1 && !error.value ? (openBlock(), createElementBlock("footer", _hoisted_66$1, [
          createBaseVNode("span", null, "共 " + toDisplayString(filtered.value.length) + " 个通道 · 第 " + toDisplayString(page.value) + " / " + toDisplayString(pages.value) + " 页", 1),
          createVNode(unref(ElButton), {
            disabled: page.value === 1,
            onClick: _cache[3] || (_cache[3] = ($event) => page.value--)
          }, {
            default: withCtx(() => [..._cache[65] || (_cache[65] = [
              createTextVNode("上一页", -1)
            ])]),
            _: 1
          }, 8, ["disabled"]),
          createVNode(unref(ElButton), {
            disabled: page.value >= pages.value,
            onClick: _cache[4] || (_cache[4] = ($event) => page.value++)
          }, {
            default: withCtx(() => [..._cache[66] || (_cache[66] = [
              createTextVNode("下一页", -1)
            ])]),
            _: 1
          }, 8, ["disabled"])
        ])) : createCommentVNode("", true)
      ])) : (openBlock(), createElementBlock("div", _hoisted_67$1, [
        !config.value ? (openBlock(), createElementBlock("p", {
          key: 0,
          class: normalizeClass(error.value ? "failure" : "panel-empty")
        }, toDisplayString(error.value || "正在读取设置…"), 3)) : (openBlock(), createElementBlock(Fragment, { key: 1 }, [
          createBaseVNode("section", _hoisted_68$1, [
            createBaseVNode("header", null, [
              createVNode(unref(connection_default)),
              _cache[68] || (_cache[68] = createBaseVNode("h2", null, "JOPENS 连接设置", -1)),
              dirty.value ? (openBlock(), createElementBlock("small", _hoisted_69$1, "有未保存的更改")) : createCommentVNode("", true),
              createVNode(unref(ElButton), {
                class: "save-button",
                type: "primary",
                loading: busy.value === "save",
                disabled: !!busy.value || !dirty.value,
                onClick: _cache[5] || (_cache[5] = ($event) => action("save"))
              }, {
                default: withCtx(() => [..._cache[67] || (_cache[67] = [
                  createTextVNode("保存设置", -1)
                ])]),
                _: 1
              }, 8, ["loading", "disabled"])
            ]),
            createBaseVNode("fieldset", {
              class: "settings-edit-fields server-line",
              disabled: !!busy.value
            }, [
              createBaseVNode("label", null, [
                _cache[69] || (_cache[69] = createTextVNode("服务器地址 ", -1)),
                createVNode(unref(ElInput), {
                  id: "jo-address",
                  "model-value": config.value.address,
                  placeholder: "http://主机:8080/jopens-sss/",
                  "onUpdate:modelValue": addressChanged
                }, null, 8, ["model-value"])
              ]),
              createBaseVNode("label", null, [
                _cache[70] || (_cache[70] = createTextVNode("用户名 ", -1)),
                createVNode(unref(ElInput), {
                  modelValue: config.value.username,
                  "onUpdate:modelValue": _cache[6] || (_cache[6] = ($event) => config.value.username = $event),
                  placeholder: "请输入用户名",
                  autocomplete: "off"
                }, null, 8, ["modelValue"])
              ]),
              createBaseVNode("label", null, [
                _cache[71] || (_cache[71] = createTextVNode("密码 ", -1)),
                createVNode(unref(ElInput), {
                  modelValue: config.value.password,
                  "onUpdate:modelValue": _cache[7] || (_cache[7] = ($event) => config.value.password = $event),
                  type: "password",
                  "show-password": "",
                  autocomplete: "new-password",
                  placeholder: passwordStored.value ? "留空使用已保存的密码" : "请输入密码"
                }, null, 8, ["modelValue", "placeholder"])
              ]),
              createBaseVNode("div", _hoisted_71$1, [
                createVNode(unref(ElButton), {
                  loading: busy.value === "login",
                  disabled: !config.value.address || !config.value.username,
                  onClick: _cache[8] || (_cache[8] = ($event) => action("login"))
                }, {
                  default: withCtx(() => [..._cache[72] || (_cache[72] = [
                    createTextVNode("登录", -1)
                  ])]),
                  _: 1
                }, 8, ["loading", "disabled"]),
                createVNode(unref(ElButton), {
                  icon: unref(refresh_right_default),
                  loading: busy.value === "menu",
                  disabled: !config.value.address,
                  onClick: _cache[9] || (_cache[9] = ($event) => action("menu"))
                }, {
                  default: withCtx(() => [..._cache[73] || (_cache[73] = [
                    createTextVNode("同步通道", -1)
                  ])]),
                  _: 1
                }, 8, ["icon", "loading", "disabled"])
              ])
            ], 8, _hoisted_70$1),
            config.value.address !== saved.value.config.address ? (openBlock(), createElementBlock("p", _hoisted_72$1, "更换服务器后，请重新选择各采集方式的通道。")) : createCommentVNode("", true),
            error.value ? (openBlock(), createElementBlock("p", _hoisted_73$1, toDisplayString(error.value), 1)) : message.value ? (openBlock(), createElementBlock("p", _hoisted_74$1, toDisplayString(message.value), 1)) : (openBlock(), createElementBlock("p", _hoisted_75$1, [
              _cache[74] || (_cache[74] = createTextVNode("三种采集方式共用服务器，账号用于 SSS 登录。", -1)),
              config.value.address.startsWith("http://") ? (openBlock(), createElementBlock("span", _hoisted_76$1, "HTTP 明文传输凭据，请仅在可信网络中使用。")) : createCommentVNode("", true)
            ]))
          ]),
          createBaseVNode("section", _hoisted_77$1, [
            createBaseVNode("nav", _hoisted_78$1, [
              (openBlock(), createElementBlock(Fragment, null, renderList(modes, ([key, label, icon]) => {
                return createBaseVNode("button", {
                  key,
                  type: "button",
                  "aria-pressed": mode.value === key,
                  onClick: ($event) => changeMode(key)
                }, [
                  (openBlock(), createBlock(resolveDynamicComponent(icon))),
                  createTextVNode(toDisplayString(label), 1),
                  createBaseVNode("small", null, toDisplayString(tabState(key)), 1)
                ], 8, _hoisted_79$1);
              }), 64))
            ]),
            createBaseVNode("fieldset", {
              class: "settings-edit-fields",
              disabled: !!busy.value,
              onChange: _cache[39] || (_cache[39] = ($event) => message.value = "")
            }, [
              !isHistory.value ? (openBlock(), createElementBlock("section", _hoisted_81$1, [
                createBaseVNode("div", _hoisted_82$1, [
                  isLive.value ? (openBlock(), createElementBlock("label", _hoisted_83$1, [
                    withDirectives(createBaseVNode("input", {
                      type: "checkbox",
                      role: "switch",
                      "onUpdate:modelValue": _cache[10] || (_cache[10] = ($event) => config.value.realtime = $event)
                    }, null, 512), [
                      [vModelCheckbox, config.value.realtime]
                    ]),
                    _cache[75] || (_cache[75] = createTextVNode("启用 SSS 实时采集 ", -1))
                  ])) : (openBlock(), createElementBlock("label", _hoisted_84$1, [
                    withDirectives(createBaseVNode("input", {
                      type: "checkbox",
                      role: "switch",
                      "onUpdate:modelValue": _cache[11] || (_cache[11] = ($event) => config.value.enabled = $event)
                    }, null, 512), [
                      [vModelCheckbox, config.value.enabled]
                    ]),
                    _cache[76] || (_cache[76] = createTextVNode("启用 AWS 定时采集 ", -1))
                  ])),
                  isLive.value ? (openBlock(), createElementBlock("p", _hoisted_85$1, "主采集方式。持续接收 SSS 实时包，断线自动重连，仅写入已选通道。")) : (openBlock(), createElementBlock("p", _hoisted_86$1, "按设定周期从 AWS 获取数据，重新开启后从上次进度继续。"))
                ]),
                isLive.value ? (openBlock(), createElementBlock("div", _hoisted_87$1, [
                  createBaseVNode("label", _hoisted_88$1, [
                    withDirectives(createBaseVNode("input", {
                      type: "checkbox",
                      role: "switch",
                      "onUpdate:modelValue": _cache[12] || (_cache[12] = ($event) => config.value.repair.enabled = $event)
                    }, null, 512), [
                      [vModelCheckbox, config.value.repair.enabled]
                    ]),
                    _cache[77] || (_cache[77] = createTextVNode("自动修复缺测", -1))
                  ]),
                  createBaseVNode("p", _hoisted_89$1, toDisplayString(!config.value.realtime ? "需先开启实时采集。" : config.value.repair.enabled ? "AWS 只补缺点，写入后重新核查。" : "仅核查，后台修复暂停。"), 1)
                ])) : (openBlock(), createElementBlock("div", _hoisted_90$1, [
                  createBaseVNode("label", _hoisted_91$1, [
                    withDirectives(createBaseVNode("input", {
                      type: "checkbox",
                      role: "switch",
                      "onUpdate:modelValue": _cache[13] || (_cache[13] = ($event) => config.value.fetch_full = $event),
                      "true-value": false,
                      "false-value": true
                    }, null, 512), [
                      [vModelCheckbox, config.value.fetch_full]
                    ]),
                    _cache[78] || (_cache[78] = createTextVNode("跳过完整时段 ", -1))
                  ]),
                  _cache[79] || (_cache[79] = createBaseVNode("p", { class: "settings-note" }, "开启后只补缺失数据。关闭后，非实时通道按完整时段下载。", -1))
                ])),
                isLive.value ? (openBlock(), createElementBlock("details", _hoisted_92$1, [
                  createBaseVNode("summary", null, "核查与重连设置 · 每 " + toDisplayString(config.value.repair.period) + " 秒核查 · 等待迟到数据 " + toDisplayString(config.value.repair.grace) + " 秒", 1),
                  createBaseVNode("label", _hoisted_93$1, [
                    withDirectives(createBaseVNode("input", {
                      type: "checkbox",
                      "onUpdate:modelValue": _cache[14] || (_cache[14] = ($event) => config.value.compact_stations = $event)
                    }, null, 512), [
                      [vModelCheckbox, config.value.compact_stations]
                    ]),
                    _cache[80] || (_cache[80] = createTextVNode("长台站列表尝试正则订阅（实验性）", -1))
                  ]),
                  _cache[89] || (_cache[89] = createBaseVNode("p", { class: "settings-note" }, "仅在列表过长时使用。连接失败或断开后改用全站订阅。部分通道未返回时无法自动判断，请对照原有在线通道核查。", -1)),
                  createBaseVNode("div", _hoisted_94$1, [
                    createBaseVNode("label", null, [
                      _cache[81] || (_cache[81] = createTextVNode("重连间隔 ", -1)),
                      _cache[82] || (_cache[82] = createBaseVNode("span", null, "1–300 秒", -1)),
                      withDirectives(createBaseVNode("input", {
                        type: "number",
                        "onUpdate:modelValue": _cache[15] || (_cache[15] = ($event) => config.value.reconnect = $event),
                        min: "1",
                        max: "300"
                      }, null, 512), [
                        [
                          vModelText,
                          config.value.reconnect,
                          void 0,
                          { number: true }
                        ]
                      ])
                    ]),
                    createBaseVNode("label", null, [
                      _cache[83] || (_cache[83] = createTextVNode("收数超时 ", -1)),
                      _cache[84] || (_cache[84] = createBaseVNode("span", null, "5–600 秒", -1)),
                      withDirectives(createBaseVNode("input", {
                        type: "number",
                        "onUpdate:modelValue": _cache[16] || (_cache[16] = ($event) => config.value.timeout = $event),
                        min: "5",
                        max: "600"
                      }, null, 512), [
                        [
                          vModelText,
                          config.value.timeout,
                          void 0,
                          { number: true }
                        ]
                      ])
                    ])
                  ]),
                  createBaseVNode("div", _hoisted_95$1, [
                    createBaseVNode("label", null, [
                      _cache[85] || (_cache[85] = createTextVNode("核查周期（秒）", -1)),
                      withDirectives(createBaseVNode("select", {
                        "onUpdate:modelValue": _cache[17] || (_cache[17] = ($event) => config.value.repair.period = $event)
                      }, [
                        (openBlock(), createElementBlock(Fragment, null, renderList([10, 15, 30, 60, 150, 300], (n) => {
                          return createBaseVNode("option", {
                            key: n,
                            value: n
                          }, toDisplayString(n), 9, _hoisted_96$1);
                        }), 64))
                      ], 512), [
                        [
                          vModelSelect,
                          config.value.repair.period,
                          void 0,
                          { number: true }
                        ]
                      ])
                    ]),
                    (openBlock(), createElementBlock(Fragment, null, renderList(repairFields, ([key, title, min, max, unit]) => {
                      return createBaseVNode("label", { key }, [
                        createTextVNode(toDisplayString(title), 1),
                        createBaseVNode("span", null, toDisplayString(min) + "–" + toDisplayString(max) + " " + toDisplayString(unit), 1),
                        withDirectives(createBaseVNode("input", {
                          type: "number",
                          "onUpdate:modelValue": ($event) => config.value.repair[key] = $event,
                          min,
                          max
                        }, null, 8, _hoisted_97$1), [
                          [
                            vModelText,
                            config.value.repair[key],
                            void 0,
                            { number: true }
                          ]
                        ])
                      ]);
                    }), 64))
                  ]),
                  createBaseVNode("div", _hoisted_98$1, [
                    createBaseVNode("label", _hoisted_99$1, [
                      withDirectives(createBaseVNode("input", {
                        type: "checkbox",
                        "onUpdate:modelValue": _cache[18] || (_cache[18] = ($event) => config.value.repair.hourly = $event)
                      }, null, 512), [
                        [vModelCheckbox, config.value.repair.hourly]
                      ]),
                      _cache[86] || (_cache[86] = createTextVNode("整点复核", -1))
                    ]),
                    createBaseVNode("label", _hoisted_100$1, [
                      withDirectives(createBaseVNode("input", {
                        type: "checkbox",
                        "onUpdate:modelValue": _cache[19] || (_cache[19] = ($event) => config.value.repair.daily = $event)
                      }, null, 512), [
                        [vModelCheckbox, config.value.repair.daily]
                      ]),
                      _cache[87] || (_cache[87] = createTextVNode("每日复核", -1))
                    ]),
                    createBaseVNode("label", _hoisted_101$1, [
                      withDirectives(createBaseVNode("input", {
                        type: "checkbox",
                        "onUpdate:modelValue": _cache[20] || (_cache[20] = ($event) => config.value.repair.pre_archive = $event)
                      }, null, 512), [
                        [vModelCheckbox, config.value.repair.pre_archive]
                      ]),
                      _cache[88] || (_cache[88] = createTextVNode("归档前复核", -1))
                    ])
                  ]),
                  _cache[90] || (_cache[90] = createBaseVNode("p", { class: "settings-note" }, "追溯范围用于服务中断后的补查。整点、每日和归档前复核只处理本地未转存的缺测文件。", -1))
                ])) : createCommentVNode("", true),
                isLive.value ? (openBlock(), createElementBlock("dl", _hoisted_102$1, [
                  createBaseVNode("div", null, [
                    _cache[91] || (_cache[91] = createBaseVNode("dt", null, "订阅台站", -1)),
                    createBaseVNode("dd", null, toDisplayString(stationCount.value), 1)
                  ]),
                  createBaseVNode("div", null, [
                    _cache[92] || (_cache[92] = createBaseVNode("dt", null, "订阅通道", -1)),
                    createBaseVNode("dd", null, toDisplayString(selected.value.length), 1)
                  ]),
                  createBaseVNode("div", null, [
                    _cache[93] || (_cache[93] = createBaseVNode("dt", null, "分量", -1)),
                    createBaseVNode("dd", _hoisted_103$1, toDisplayString(components.value.join(" · ") || "—"), 1)
                  ])
                ])) : (openBlock(), createElementBlock("div", _hoisted_104$1, [
                  createBaseVNode("label", null, [
                    _cache[94] || (_cache[94] = createTextVNode("采集周期 ", -1)),
                    _cache[95] || (_cache[95] = createBaseVNode("span", null, "10–300 秒", -1)),
                    withDirectives(createBaseVNode("input", {
                      type: "number",
                      "onUpdate:modelValue": _cache[21] || (_cache[21] = ($event) => config.value.interval = $event),
                      min: "10",
                      max: "300"
                    }, null, 512), [
                      [
                        vModelText,
                        config.value.interval,
                        void 0,
                        { number: true }
                      ]
                    ])
                  ]),
                  createBaseVNode("label", null, [
                    _cache[96] || (_cache[96] = createTextVNode("采集延迟 ", -1)),
                    _cache[97] || (_cache[97] = createBaseVNode("span", null, "0–3600 秒", -1)),
                    withDirectives(createBaseVNode("input", {
                      type: "number",
                      "onUpdate:modelValue": _cache[22] || (_cache[22] = ($event) => config.value.delay = $event),
                      min: "0",
                      max: "3600"
                    }, null, 512), [
                      [
                        vModelText,
                        config.value.delay,
                        void 0,
                        { number: true }
                      ]
                    ])
                  ])
                ])),
                !isLive.value && sharedCount.value ? (openBlock(), createElementBlock("p", _hoisted_105$1, [
                  createBaseVNode("strong", null, toDisplayString(sharedCount.value) + " 个通道同时选择了实时采集", 1),
                  createTextVNode("。这些通道始终跳过完整时段，最近 " + toDisplayString(Math.max(config.value.delay, config.value.repair.grace)) + " 秒优先接收实时数据。 ", 1)
                ])) : createCommentVNode("", true)
              ])) : (openBlock(), createElementBlock("div", _hoisted_106$1, [
                createBaseVNode("section", _hoisted_107$1, [
                  createBaseVNode("header", null, [
                    createBaseVNode("h2", null, toDisplayString(history2.value.running ? "新任务时间" : "补采时间"), 1),
                    withDirectives(createBaseVNode("select", {
                      "onUpdate:modelValue": _cache[23] || (_cache[23] = ($event) => untilNow.value = $event),
                      "aria-label": "快捷范围截止时间",
                      onChange: _cache[24] || (_cache[24] = ($event) => chooseRange(quickRange.value))
                    }, [..._cache[98] || (_cache[98] = [
                      createBaseVNode("option", { value: false }, "截至今日零点", -1),
                      createBaseVNode("option", { value: true }, "截至现在", -1)
                    ])], 544), [
                      [vModelSelect, untilNow.value]
                    ])
                  ]),
                  createBaseVNode("div", _hoisted_108$1, [
                    _cache[100] || (_cache[100] = createBaseVNode("span", null, "上小时", -1)),
                    createVNode(unref(ElButton), {
                      size: "small",
                      loading: busy.value === "partial",
                      disabled: !!busy.value || dirty.value,
                      onClick: _cache[25] || (_cache[25] = ($event) => action("partial"))
                    }, {
                      default: withCtx(() => [..._cache[99] || (_cache[99] = [
                        createTextVNode("选取缺测通道", -1)
                      ])]),
                      _: 1
                    }, 8, ["loading", "disabled"])
                  ]),
                  createBaseVNode("div", _hoisted_109$1, [
                    (openBlock(), createElementBlock(Fragment, null, renderList(quickRanges, ([range, label]) => {
                      return createBaseVNode("button", {
                        key: range,
                        type: "button",
                        "aria-pressed": quickRange.value === range,
                        onClick: ($event) => chooseRange(range)
                      }, toDisplayString(label), 9, _hoisted_110$1);
                    }), 64))
                  ]),
                  createBaseVNode("div", _hoisted_111$1, [
                    createBaseVNode("label", null, [
                      _cache[101] || (_cache[101] = createTextVNode("开始时间", -1)),
                      withDirectives(createBaseVNode("input", {
                        type: "datetime-local",
                        step: "1",
                        "onUpdate:modelValue": _cache[26] || (_cache[26] = ($event) => begin.value = $event),
                        onInput: _cache[27] || (_cache[27] = ($event) => quickRange.value = null)
                      }, null, 544), [
                        [vModelText, begin.value]
                      ])
                    ]),
                    createBaseVNode("label", null, [
                      _cache[102] || (_cache[102] = createTextVNode("结束时间", -1)),
                      withDirectives(createBaseVNode("input", {
                        type: "datetime-local",
                        step: "1",
                        "onUpdate:modelValue": _cache[28] || (_cache[28] = ($event) => end.value = $event),
                        onInput: _cache[29] || (_cache[29] = ($event) => quickRange.value = null)
                      }, null, 544), [
                        [vModelText, end.value]
                      ])
                    ])
                  ]),
                  createBaseVNode("p", _hoisted_112$1, "北京时间，不含结束时刻。与实时采集重叠时会等待迟到数据。" + toDisplayString(history2.value.running ? "调整选项不影响当前任务。" : "自动跳过完整时段，优先补缺。"), 1)
                ]),
                createBaseVNode("section", _hoisted_113$1, [
                  createBaseVNode("header", null, [
                    _cache[107] || (_cache[107] = createBaseVNode("h2", null, "补采任务", -1)),
                    createBaseVNode("span", {
                      class: normalizeClass(["badge", { good: history2.value.running }])
                    }, toDisplayString(taskLabel.value), 3),
                    history2.value.running ? (openBlock(), createBlock(unref(ElButton), {
                      key: 0,
                      size: "small",
                      type: "danger",
                      plain: "",
                      loading: busy.value === "stop",
                      onClick: _cache[30] || (_cache[30] = ($event) => action("stop"))
                    }, {
                      default: withCtx(() => [..._cache[103] || (_cache[103] = [
                        createTextVNode("暂停补采", -1)
                      ])]),
                      _: 1
                    }, 8, ["loading"])) : history2.value.resumable ? (openBlock(), createElementBlock(Fragment, { key: 1 }, [
                      createVNode(unref(ElButton), {
                        disabled: !!busy.value,
                        onClick: _cache[31] || (_cache[31] = ($event) => action("resume"))
                      }, {
                        default: withCtx(() => [..._cache[104] || (_cache[104] = [
                          createTextVNode("继续补采", -1)
                        ])]),
                        _: 1
                      }, 8, ["disabled"]),
                      createVNode(unref(ElButton), {
                        loading: busy.value === "discard",
                        disabled: !!busy.value,
                        onClick: _cache[32] || (_cache[32] = ($event) => action("discard"))
                      }, {
                        default: withCtx(() => [..._cache[105] || (_cache[105] = [
                          createTextVNode("清除断点", -1)
                        ])]),
                        _: 1
                      }, 8, ["loading", "disabled"])
                    ], 64)) : (openBlock(), createBlock(unref(ElButton), {
                      key: 2,
                      type: "primary",
                      loading: busy.value === "start",
                      disabled: !begin.value || !end.value || !selected.value.length,
                      onClick: _cache[33] || (_cache[33] = ($event) => action("start"))
                    }, {
                      default: withCtx(() => [..._cache[106] || (_cache[106] = [
                        createTextVNode("开始补采", -1)
                      ])]),
                      _: 1
                    }, 8, ["loading", "disabled"]))
                  ]),
                  history2.value.total_seconds ? (openBlock(), createElementBlock("div", _hoisted_114$1, [
                    createTextVNode(" 首轮进度 " + toDisplayString(percent(history2.value.done_seconds, history2.value.total_seconds)) + " ", 1),
                    createBaseVNode("progress", {
                      value: history2.value.done_seconds,
                      max: history2.value.total_seconds
                    }, null, 8, _hoisted_115$1),
                    createTextVNode(" 已核查时段完整率（补采前 → 首轮补采后） " + toDisplayString(percent(history2.value.before, history2.value.expected)) + " → " + toDisplayString(percent(history2.value.after, history2.value.expected)), 1)
                  ])) : createCommentVNode("", true),
                  createBaseVNode("dl", null, [
                    createBaseVNode("div", null, [
                      _cache[108] || (_cache[108] = createBaseVNode("dt", null, "接收样本", -1)),
                      createBaseVNode("dd", null, toDisplayString(history2.value.samples.toLocaleString()), 1)
                    ]),
                    createBaseVNode("div", null, [
                      _cache[109] || (_cache[109] = createBaseVNode("dt", null, "新增 / 重复", -1)),
                      createBaseVNode("dd", null, toDisplayString(history2.value.added) + " / " + toDisplayString(history2.value.duplicates), 1)
                    ]),
                    createBaseVNode("div", null, [
                      _cache[110] || (_cache[110] = createBaseVNode("dt", null, "跳过完整时段", -1)),
                      createBaseVNode("dd", null, toDisplayString(history2.value.skipped), 1)
                    ]),
                    createBaseVNode("div", null, [
                      _cache[111] || (_cache[111] = createBaseVNode("dt", null, "失败或缺测次数", -1)),
                      createBaseVNode("dd", {
                        class: normalizeClass({ warn: history2.value.failed })
                      }, toDisplayString(history2.value.failed.toLocaleString()), 3)
                    ])
                  ]),
                  taskDetail.value.id ? (openBlock(), createElementBlock("div", _hoisted_116$1, [
                    createBaseVNode("p", null, [
                      createTextVNode(toDisplayString(history2.value.current ? "正在采集" : "最近处理") + " ", 1),
                      createBaseVNode("strong", null, toDisplayString(taskDetail.value.id), 1)
                    ]),
                    createBaseVNode("p", null, toDisplayString(taskDetail.value.time), 1)
                  ])) : (openBlock(), createElementBlock("p", _hoisted_117$1, toDisplayString(history2.value.resumable ? "继续补采将使用断点保存的服务器、通道和时段。" : history2.value.running ? "正在准备补采…" : "启动后将在这里显示通道和写入进度。"), 1)),
                  history2.value.error && taskLabel.value !== "已停止" ? (openBlock(), createElementBlock("details", _hoisted_118$1, [
                    _cache[112] || (_cache[112] = createBaseVNode("summary", null, "最近异常", -1)),
                    createBaseVNode("p", null, toDisplayString(history2.value.error), 1)
                  ])) : createCommentVNode("", true)
                ])
              ])),
              createBaseVNode("div", _hoisted_119$1, [
                createBaseVNode("h2", null, toDisplayString(isHistory.value ? "补采通道" : isLive.value ? "实时通道" : "定时通道"), 1),
                createBaseVNode("span", null, [
                  _cache[113] || (_cache[113] = createTextVNode("已选 ", -1)),
                  createBaseVNode("b", null, toDisplayString(selected.value.length), 1),
                  createTextVNode(" / " + toDisplayString(channels.value.length), 1)
                ]),
                !isLive.value ? (openBlock(), createElementBlock("span", _hoisted_120$1, toDisplayString(stationCount.value) + " 个台站", 1)) : createCommentVNode("", true)
              ]),
              createBaseVNode("div", _hoisted_121$1, [
                createVNode(unref(ElInput), {
                  modelValue: search.value,
                  "onUpdate:modelValue": _cache[34] || (_cache[34] = ($event) => search.value = $event),
                  class: "grow",
                  "prefix-icon": unref(search_default),
                  placeholder: "搜索台站或分量",
                  clearable: ""
                }, null, 8, ["modelValue", "prefix-icon"]),
                createBaseVNode("label", _hoisted_122$1, [
                  withDirectives(createBaseVNode("input", {
                    type: "checkbox",
                    "onUpdate:modelValue": _cache[35] || (_cache[35] = ($event) => onlySelected.value = $event)
                  }, null, 512), [
                    [vModelCheckbox, onlySelected.value]
                  ]),
                  _cache[114] || (_cache[114] = createTextVNode("仅看已选", -1))
                ]),
                createVNode(unref(ElButton), {
                  disabled: !visible.value.length,
                  onClick: _cache[36] || (_cache[36] = ($event) => selected.value = [.../* @__PURE__ */ new Set([...selected.value, ...visible.value])])
                }, {
                  default: withCtx(() => [..._cache[115] || (_cache[115] = [
                    createTextVNode("全选筛选结果", -1)
                  ])]),
                  _: 1
                }, 8, ["disabled"]),
                createVNode(unref(ElButton), {
                  disabled: !selected.value.length,
                  onClick: _cache[37] || (_cache[37] = ($event) => selected.value = [])
                }, {
                  default: withCtx(() => [..._cache[116] || (_cache[116] = [
                    createTextVNode("清空", -1)
                  ])]),
                  _: 1
                }, 8, ["disabled"])
              ]),
              channels.value.length ? (openBlock(), createElementBlock("div", _hoisted_123$1, [
                (openBlock(true), createElementBlock(Fragment, null, renderList(visible.value, (id) => {
                  return openBlock(), createElementBlock("label", {
                    key: mode.value + id
                  }, [
                    withDirectives(createBaseVNode("input", {
                      type: "checkbox",
                      value: id,
                      "onUpdate:modelValue": _cache[38] || (_cache[38] = ($event) => selected.value = $event)
                    }, null, 8, _hoisted_124$1), [
                      [vModelCheckbox, selected.value]
                    ]),
                    createTextVNode(toDisplayString(id), 1)
                  ]);
                }), 128)),
                !visible.value.length ? (openBlock(), createElementBlock("span", _hoisted_125$1, "没有匹配的通道")) : createCommentVNode("", true)
              ])) : (openBlock(), createElementBlock("p", _hoisted_126$1, "填写服务器地址并同步通道后，在这里选择台站和分量。"))
            ], 40, _hoisted_80$1)
          ])
        ], 64))
      ]));
    };
  }
};
const Jopens = /* @__PURE__ */ _export_sfc(_sfc_main$i, [["__scopeId", "data-v-8d701151"]]);
const POPPER_INJECTION_KEY = /* @__PURE__ */ Symbol("popper");
const POPPER_CONTENT_INJECTION_KEY = /* @__PURE__ */ Symbol("popperContent");
const roleTypes = [
  "dialog",
  "grid",
  "group",
  "listbox",
  "menu",
  "navigation",
  "tooltip",
  "tree"
];
const popperProps = buildProps({
  role: {
    type: String,
    values: roleTypes,
    default: "tooltip"
  }
});
const __default__$8 = /* @__PURE__ */ defineComponent({
  name: "ElPopper",
  inheritAttrs: false
});
const _sfc_main$h = /* @__PURE__ */ defineComponent({
  ...__default__$8,
  props: popperProps,
  setup(__props, { expose }) {
    const props = __props;
    const triggerRef = /* @__PURE__ */ ref();
    const popperInstanceRef = /* @__PURE__ */ ref();
    const contentRef = /* @__PURE__ */ ref();
    const referenceRef = /* @__PURE__ */ ref();
    const role = computed(() => props.role);
    const popperProvides = {
      triggerRef,
      popperInstanceRef,
      contentRef,
      referenceRef,
      role
    };
    expose(popperProvides);
    provide(POPPER_INJECTION_KEY, popperProvides);
    return (_ctx, _cache) => {
      return renderSlot(_ctx.$slots, "default");
    };
  }
});
var Popper = /* @__PURE__ */ _export_sfc$1(_sfc_main$h, [["__file", "popper.vue"]]);
const __default__$7 = /* @__PURE__ */ defineComponent({
  name: "ElPopperArrow",
  inheritAttrs: false
});
const _sfc_main$g = /* @__PURE__ */ defineComponent({
  ...__default__$7,
  setup(__props, { expose }) {
    const ns = useNamespace("popper");
    const { arrowRef, arrowStyle } = inject(POPPER_CONTENT_INJECTION_KEY, void 0);
    onBeforeUnmount(() => {
      arrowRef.value = void 0;
    });
    expose({
      arrowRef
    });
    return (_ctx, _cache) => {
      return openBlock(), createElementBlock("span", {
        ref_key: "arrowRef",
        ref: arrowRef,
        class: normalizeClass(unref(ns).e("arrow")),
        style: normalizeStyle(unref(arrowStyle)),
        "data-popper-arrow": ""
      }, null, 6);
    };
  }
});
var ElPopperArrow = /* @__PURE__ */ _export_sfc$1(_sfc_main$g, [["__file", "arrow.vue"]]);
const popperTriggerProps = buildProps({
  virtualRef: {
    type: definePropType(Object)
  },
  virtualTriggering: Boolean,
  onMouseenter: {
    type: definePropType(Function)
  },
  onMouseleave: {
    type: definePropType(Function)
  },
  onClick: {
    type: definePropType(Function)
  },
  onKeydown: {
    type: definePropType(Function)
  },
  onFocus: {
    type: definePropType(Function)
  },
  onBlur: {
    type: definePropType(Function)
  },
  onContextmenu: {
    type: definePropType(Function)
  },
  id: String,
  open: Boolean
});
const FORWARD_REF_INJECTION_KEY = /* @__PURE__ */ Symbol("elForwardRef");
const useForwardRef = (forwardRef) => {
  const setForwardRef = (el) => {
    forwardRef.value = el;
  };
  provide(FORWARD_REF_INJECTION_KEY, {
    setForwardRef
  });
};
const useForwardRefDirective = (setForwardRef) => {
  return {
    mounted(el) {
      setForwardRef(el);
    },
    updated(el) {
      setForwardRef(el);
    },
    unmounted() {
      setForwardRef(null);
    }
  };
};
const NAME = "ElOnlyChild";
const OnlyChild = /* @__PURE__ */ defineComponent({
  name: NAME,
  setup(_, {
    slots,
    attrs
  }) {
    var _a2;
    const forwardRefInjection = inject(FORWARD_REF_INJECTION_KEY);
    const forwardRefDirective = useForwardRefDirective((_a2 = forwardRefInjection == null ? void 0 : forwardRefInjection.setForwardRef) != null ? _a2 : NOOP);
    return () => {
      var _a22;
      const defaultSlot = (_a22 = slots.default) == null ? void 0 : _a22.call(slots, attrs);
      if (!defaultSlot)
        return null;
      const [firstLegitNode, length] = findFirstLegitChild(defaultSlot);
      if (!firstLegitNode) {
        return null;
      }
      return withDirectives(cloneVNode(firstLegitNode, attrs), [[forwardRefDirective]]);
    };
  }
});
function findFirstLegitChild(node) {
  if (!node)
    return [null, 0];
  const children = node;
  const len = children.filter((c) => c.type !== Comment).length;
  for (const child of children) {
    if (isObject$1(child)) {
      switch (child.type) {
        case Comment:
          continue;
        case Text:
        case "svg":
          return [wrapTextContent(child), len];
        case Fragment:
          return findFirstLegitChild(child.children);
        default:
          return [child, len];
      }
    }
    return [wrapTextContent(child), len];
  }
  return [null, 0];
}
function wrapTextContent(s) {
  const ns = useNamespace("only-child");
  return createVNode("span", {
    "class": ns.e("content")
  }, [s]);
}
const __default__$6 = /* @__PURE__ */ defineComponent({
  name: "ElPopperTrigger",
  inheritAttrs: false
});
const _sfc_main$f = /* @__PURE__ */ defineComponent({
  ...__default__$6,
  props: popperTriggerProps,
  setup(__props, { expose }) {
    const props = __props;
    const { role, triggerRef } = inject(POPPER_INJECTION_KEY, void 0);
    useForwardRef(triggerRef);
    const ariaControls = computed(() => {
      return ariaHaspopup.value ? props.id : void 0;
    });
    const ariaDescribedby = computed(() => {
      if (role && role.value === "tooltip") {
        return props.open && props.id ? props.id : void 0;
      }
      return void 0;
    });
    const ariaHaspopup = computed(() => {
      if (role && role.value !== "tooltip") {
        return role.value;
      }
      return void 0;
    });
    const ariaExpanded = computed(() => {
      return ariaHaspopup.value ? `${props.open}` : void 0;
    });
    let virtualTriggerAriaStopWatch = void 0;
    const TRIGGER_ELE_EVENTS = [
      "onMouseenter",
      "onMouseleave",
      "onClick",
      "onKeydown",
      "onFocus",
      "onBlur",
      "onContextmenu"
    ];
    onMounted(() => {
      watch(() => props.virtualRef, (virtualEl) => {
        if (virtualEl) {
          triggerRef.value = unrefElement(virtualEl);
        }
      }, {
        immediate: true
      });
      watch(triggerRef, (el, prevEl) => {
        virtualTriggerAriaStopWatch == null ? void 0 : virtualTriggerAriaStopWatch();
        virtualTriggerAriaStopWatch = void 0;
        if (isElement(prevEl)) {
          TRIGGER_ELE_EVENTS.forEach((eventName) => {
            const handler = props[eventName];
            if (handler) {
              prevEl.removeEventListener(eventName.slice(2).toLowerCase(), handler, ["onFocus", "onBlur"].includes(eventName));
            }
          });
        }
        if (isElement(el)) {
          TRIGGER_ELE_EVENTS.forEach((eventName) => {
            const handler = props[eventName];
            if (handler) {
              el.addEventListener(eventName.slice(2).toLowerCase(), handler, ["onFocus", "onBlur"].includes(eventName));
            }
          });
          if (isFocusable(el)) {
            virtualTriggerAriaStopWatch = watch([ariaControls, ariaDescribedby, ariaHaspopup, ariaExpanded], (watches) => {
              [
                "aria-controls",
                "aria-describedby",
                "aria-haspopup",
                "aria-expanded"
              ].forEach((key, idx) => {
                isNil(watches[idx]) ? el.removeAttribute(key) : el.setAttribute(key, watches[idx]);
              });
            }, { immediate: true });
          }
        }
        if (isElement(prevEl) && isFocusable(prevEl)) {
          [
            "aria-controls",
            "aria-describedby",
            "aria-haspopup",
            "aria-expanded"
          ].forEach((key) => prevEl.removeAttribute(key));
        }
      }, {
        immediate: true
      });
    });
    onBeforeUnmount(() => {
      virtualTriggerAriaStopWatch == null ? void 0 : virtualTriggerAriaStopWatch();
      virtualTriggerAriaStopWatch = void 0;
      if (triggerRef.value && isElement(triggerRef.value)) {
        const el = triggerRef.value;
        TRIGGER_ELE_EVENTS.forEach((eventName) => {
          const handler = props[eventName];
          if (handler) {
            el.removeEventListener(eventName.slice(2).toLowerCase(), handler, ["onFocus", "onBlur"].includes(eventName));
          }
        });
        triggerRef.value = void 0;
      }
    });
    expose({
      triggerRef
    });
    return (_ctx, _cache) => {
      return !_ctx.virtualTriggering ? (openBlock(), createBlock(unref(OnlyChild), mergeProps({ key: 0 }, _ctx.$attrs, {
        "aria-controls": unref(ariaControls),
        "aria-describedby": unref(ariaDescribedby),
        "aria-expanded": unref(ariaExpanded),
        "aria-haspopup": unref(ariaHaspopup)
      }), {
        default: withCtx(() => [
          renderSlot(_ctx.$slots, "default")
        ]),
        _: 3
      }, 16, ["aria-controls", "aria-describedby", "aria-expanded", "aria-haspopup"])) : createCommentVNode("v-if", true);
    };
  }
});
var ElPopperTrigger = /* @__PURE__ */ _export_sfc$1(_sfc_main$f, [["__file", "trigger.vue"]]);
const FOCUS_AFTER_TRAPPED = "focus-trap.focus-after-trapped";
const FOCUS_AFTER_RELEASED = "focus-trap.focus-after-released";
const FOCUSOUT_PREVENTED = "focus-trap.focusout-prevented";
const FOCUS_AFTER_TRAPPED_OPTS = {
  cancelable: true,
  bubbles: false
};
const FOCUSOUT_PREVENTED_OPTS = {
  cancelable: true,
  bubbles: false
};
const ON_TRAP_FOCUS_EVT = "focusAfterTrapped";
const ON_RELEASE_FOCUS_EVT = "focusAfterReleased";
const FOCUS_TRAP_INJECTION_KEY = /* @__PURE__ */ Symbol("elFocusTrap");
const focusReason = /* @__PURE__ */ ref();
const lastUserFocusTimestamp = /* @__PURE__ */ ref(0);
const lastAutomatedFocusTimestamp = /* @__PURE__ */ ref(0);
let focusReasonUserCount = 0;
const obtainAllFocusableElements = (element) => {
  const nodes = [];
  const walker = document.createTreeWalker(element, NodeFilter.SHOW_ELEMENT, {
    acceptNode: (node) => {
      const isHiddenInput = node.tagName === "INPUT" && node.type === "hidden";
      if (node.disabled || node.hidden || isHiddenInput)
        return NodeFilter.FILTER_SKIP;
      return node.tabIndex >= 0 || node === document.activeElement ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_SKIP;
    }
  });
  while (walker.nextNode())
    nodes.push(walker.currentNode);
  return nodes;
};
const getVisibleElement = (elements, container) => {
  for (const element of elements) {
    if (!isHidden(element, container))
      return element;
  }
};
const isHidden = (element, container) => {
  if (getComputedStyle(element).visibility === "hidden")
    return true;
  while (element) {
    if (container && element === container)
      return false;
    if (getComputedStyle(element).display === "none")
      return true;
    element = element.parentElement;
  }
  return false;
};
const getEdges = (container) => {
  const focusable = obtainAllFocusableElements(container);
  const first = getVisibleElement(focusable, container);
  const last = getVisibleElement(focusable.reverse(), container);
  return [first, last];
};
const isSelectable = (element) => {
  return element instanceof HTMLInputElement && "select" in element;
};
const tryFocus = (element, shouldSelect) => {
  if (element) {
    const prevFocusedElement = document.activeElement;
    focusElement(element, { preventScroll: true });
    lastAutomatedFocusTimestamp.value = window.performance.now();
    if (element !== prevFocusedElement && isSelectable(element) && shouldSelect) {
      element.select();
    }
  }
};
function removeFromStack(list, item) {
  const copy = [...list];
  const idx = list.indexOf(item);
  if (idx !== -1) {
    copy.splice(idx, 1);
  }
  return copy;
}
const createFocusableStack = () => {
  let stack2 = [];
  const push = (layer) => {
    const currentLayer = stack2[0];
    if (currentLayer && layer !== currentLayer) {
      currentLayer.pause();
    }
    stack2 = removeFromStack(stack2, layer);
    stack2.unshift(layer);
  };
  const remove2 = (layer) => {
    var _a2, _b;
    stack2 = removeFromStack(stack2, layer);
    (_b = (_a2 = stack2[0]) == null ? void 0 : _a2.resume) == null ? void 0 : _b.call(_a2);
  };
  return {
    push,
    remove: remove2
  };
};
const focusFirstDescendant = (elements, shouldSelect = false) => {
  const prevFocusedElement = document.activeElement;
  for (const element of elements) {
    tryFocus(element, shouldSelect);
    if (document.activeElement !== prevFocusedElement)
      return;
  }
};
const focusableStack = createFocusableStack();
const isFocusCausedByUserEvent = () => {
  return lastUserFocusTimestamp.value > lastAutomatedFocusTimestamp.value;
};
const notifyFocusReasonPointer = () => {
  focusReason.value = "pointer";
  lastUserFocusTimestamp.value = window.performance.now();
};
const notifyFocusReasonKeydown = () => {
  focusReason.value = "keyboard";
  lastUserFocusTimestamp.value = window.performance.now();
};
const useFocusReason = () => {
  onMounted(() => {
    if (focusReasonUserCount === 0) {
      document.addEventListener("mousedown", notifyFocusReasonPointer);
      document.addEventListener("touchstart", notifyFocusReasonPointer);
      document.addEventListener("keydown", notifyFocusReasonKeydown);
    }
    focusReasonUserCount++;
  });
  onBeforeUnmount(() => {
    focusReasonUserCount--;
    if (focusReasonUserCount <= 0) {
      document.removeEventListener("mousedown", notifyFocusReasonPointer);
      document.removeEventListener("touchstart", notifyFocusReasonPointer);
      document.removeEventListener("keydown", notifyFocusReasonKeydown);
    }
  });
  return {
    focusReason,
    lastUserFocusTimestamp,
    lastAutomatedFocusTimestamp
  };
};
const createFocusOutPreventedEvent = (detail) => {
  return new CustomEvent(FOCUSOUT_PREVENTED, {
    ...FOCUSOUT_PREVENTED_OPTS,
    detail
  });
};
const EVENT_CODE = {
  tab: "Tab",
  enter: "Enter",
  space: "Space",
  left: "ArrowLeft",
  up: "ArrowUp",
  right: "ArrowRight",
  down: "ArrowDown",
  esc: "Escape",
  delete: "Delete",
  backspace: "Backspace",
  numpadEnter: "NumpadEnter",
  pageUp: "PageUp",
  pageDown: "PageDown",
  home: "Home",
  end: "End"
};
const composeEventHandlers = (theirsHandler, oursHandler, { checkForDefaultPrevented = true } = {}) => {
  const handleEvent = (event) => {
    const shouldPrevent = theirsHandler == null ? void 0 : theirsHandler(event);
    if (checkForDefaultPrevented === false || !shouldPrevent) {
      return oursHandler == null ? void 0 : oursHandler(event);
    }
  };
  return handleEvent;
};
const getEventCode = (event) => {
  if (event.code && event.code !== "Unidentified")
    return event.code;
  const key = getEventKey(event);
  if (key) {
    if (Object.values(EVENT_CODE).includes(key))
      return key;
    switch (key) {
      case " ":
        return EVENT_CODE.space;
      default:
        return "";
    }
  }
  return "";
};
const getEventKey = (event) => {
  let key = event.key && event.key !== "Unidentified" ? event.key : "";
  if (!key && event.type === "keyup" && isAndroid()) {
    const target = event.target;
    key = target.value.charAt(target.selectionStart - 1);
  }
  return key;
};
let registeredEscapeHandlers = [];
const cachedHandler = (event) => {
  const code = getEventCode(event);
  if (code === EVENT_CODE.esc) {
    registeredEscapeHandlers.forEach((registeredHandler) => registeredHandler(event));
  }
};
const useEscapeKeydown = (handler) => {
  onMounted(() => {
    if (registeredEscapeHandlers.length === 0) {
      document.addEventListener("keydown", cachedHandler);
    }
    if (isClient)
      registeredEscapeHandlers.push(handler);
  });
  onBeforeUnmount(() => {
    registeredEscapeHandlers = registeredEscapeHandlers.filter((registeredHandler) => registeredHandler !== handler);
    if (registeredEscapeHandlers.length === 0) {
      if (isClient)
        document.removeEventListener("keydown", cachedHandler);
    }
  });
};
const _sfc_main$e = /* @__PURE__ */ defineComponent({
  name: "ElFocusTrap",
  inheritAttrs: false,
  props: {
    loop: Boolean,
    trapped: Boolean,
    focusTrapEl: Object,
    focusStartEl: {
      type: [Object, String],
      default: "first"
    }
  },
  emits: [
    ON_TRAP_FOCUS_EVT,
    ON_RELEASE_FOCUS_EVT,
    "focusin",
    "focusout",
    "focusout-prevented",
    "release-requested"
  ],
  setup(props, { emit: emit2 }) {
    const forwardRef = /* @__PURE__ */ ref();
    let lastFocusBeforeTrapped;
    let lastFocusAfterTrapped;
    const { focusReason: focusReason2 } = useFocusReason();
    useEscapeKeydown((event) => {
      if (props.trapped && !focusLayer.paused) {
        emit2("release-requested", event);
      }
    });
    const focusLayer = {
      paused: false,
      pause() {
        this.paused = true;
      },
      resume() {
        this.paused = false;
      }
    };
    const onKeydown = (e) => {
      if (!props.loop && !props.trapped)
        return;
      if (focusLayer.paused)
        return;
      const { altKey, ctrlKey, metaKey, currentTarget, shiftKey } = e;
      const { loop } = props;
      const code = getEventCode(e);
      const isTabbing = code === EVENT_CODE.tab && !altKey && !ctrlKey && !metaKey;
      const currentFocusingEl = document.activeElement;
      if (isTabbing && currentFocusingEl) {
        const container = currentTarget;
        const [first, last] = getEdges(container);
        const isTabbable = first && last;
        if (!isTabbable) {
          if (currentFocusingEl === container) {
            const focusoutPreventedEvent = createFocusOutPreventedEvent({
              focusReason: focusReason2.value
            });
            emit2("focusout-prevented", focusoutPreventedEvent);
            if (!focusoutPreventedEvent.defaultPrevented) {
              e.preventDefault();
            }
          }
        } else {
          if (!shiftKey && currentFocusingEl === last) {
            const focusoutPreventedEvent = createFocusOutPreventedEvent({
              focusReason: focusReason2.value
            });
            emit2("focusout-prevented", focusoutPreventedEvent);
            if (!focusoutPreventedEvent.defaultPrevented) {
              e.preventDefault();
              if (loop)
                tryFocus(first, true);
            }
          } else if (shiftKey && [first, container].includes(currentFocusingEl)) {
            const focusoutPreventedEvent = createFocusOutPreventedEvent({
              focusReason: focusReason2.value
            });
            emit2("focusout-prevented", focusoutPreventedEvent);
            if (!focusoutPreventedEvent.defaultPrevented) {
              e.preventDefault();
              if (loop)
                tryFocus(last, true);
            }
          }
        }
      }
    };
    provide(FOCUS_TRAP_INJECTION_KEY, {
      focusTrapRef: forwardRef,
      onKeydown
    });
    watch(() => props.focusTrapEl, (focusTrapEl) => {
      if (focusTrapEl) {
        forwardRef.value = focusTrapEl;
      }
    }, { immediate: true });
    watch([forwardRef], ([forwardRef2], [oldForwardRef]) => {
      if (forwardRef2) {
        forwardRef2.addEventListener("keydown", onKeydown);
        forwardRef2.addEventListener("focusin", onFocusIn);
        forwardRef2.addEventListener("focusout", onFocusOut);
      }
      if (oldForwardRef) {
        oldForwardRef.removeEventListener("keydown", onKeydown);
        oldForwardRef.removeEventListener("focusin", onFocusIn);
        oldForwardRef.removeEventListener("focusout", onFocusOut);
      }
    });
    const trapOnFocus = (e) => {
      emit2(ON_TRAP_FOCUS_EVT, e);
    };
    const releaseOnFocus = (e) => emit2(ON_RELEASE_FOCUS_EVT, e);
    const onFocusIn = (e) => {
      const trapContainer = unref(forwardRef);
      if (!trapContainer)
        return;
      const target = e.target;
      const relatedTarget = e.relatedTarget;
      const isFocusedInTrap = target && trapContainer.contains(target);
      if (!props.trapped) {
        const isPrevFocusedInTrap = relatedTarget && trapContainer.contains(relatedTarget);
        if (!isPrevFocusedInTrap) {
          lastFocusBeforeTrapped = relatedTarget;
        }
      }
      if (isFocusedInTrap)
        emit2("focusin", e);
      if (focusLayer.paused)
        return;
      if (props.trapped) {
        if (isFocusedInTrap) {
          lastFocusAfterTrapped = target;
        } else {
          tryFocus(lastFocusAfterTrapped, true);
        }
      }
    };
    const onFocusOut = (e) => {
      const trapContainer = unref(forwardRef);
      if (focusLayer.paused || !trapContainer)
        return;
      if (props.trapped) {
        const relatedTarget = e.relatedTarget;
        if (!isNil(relatedTarget) && !trapContainer.contains(relatedTarget)) {
          setTimeout(() => {
            if (!focusLayer.paused && props.trapped) {
              const focusoutPreventedEvent = createFocusOutPreventedEvent({
                focusReason: focusReason2.value
              });
              emit2("focusout-prevented", focusoutPreventedEvent);
              if (!focusoutPreventedEvent.defaultPrevented) {
                tryFocus(lastFocusAfterTrapped, true);
              }
            }
          }, 0);
        }
      } else {
        const target = e.target;
        const isFocusedInTrap = target && trapContainer.contains(target);
        if (!isFocusedInTrap)
          emit2("focusout", e);
      }
    };
    async function startTrap() {
      await nextTick();
      const trapContainer = unref(forwardRef);
      if (trapContainer) {
        focusableStack.push(focusLayer);
        const prevFocusedElement = trapContainer.contains(document.activeElement) ? lastFocusBeforeTrapped : document.activeElement;
        lastFocusBeforeTrapped = prevFocusedElement;
        const isPrevFocusContained = trapContainer.contains(prevFocusedElement);
        if (!isPrevFocusContained) {
          const focusEvent = new Event(FOCUS_AFTER_TRAPPED, FOCUS_AFTER_TRAPPED_OPTS);
          trapContainer.addEventListener(FOCUS_AFTER_TRAPPED, trapOnFocus);
          trapContainer.dispatchEvent(focusEvent);
          if (!focusEvent.defaultPrevented) {
            nextTick(() => {
              let focusStartEl = props.focusStartEl;
              if (!isString$1(focusStartEl)) {
                tryFocus(focusStartEl);
                if (document.activeElement !== focusStartEl) {
                  focusStartEl = "first";
                }
              }
              if (focusStartEl === "first") {
                focusFirstDescendant(obtainAllFocusableElements(trapContainer), true);
              }
              if (document.activeElement === prevFocusedElement || focusStartEl === "container") {
                tryFocus(trapContainer);
              }
            });
          }
        }
      }
    }
    function stopTrap() {
      const trapContainer = unref(forwardRef);
      if (trapContainer) {
        trapContainer.removeEventListener(FOCUS_AFTER_TRAPPED, trapOnFocus);
        const releasedEvent = new CustomEvent(FOCUS_AFTER_RELEASED, {
          ...FOCUS_AFTER_TRAPPED_OPTS,
          detail: {
            focusReason: focusReason2.value
          }
        });
        trapContainer.addEventListener(FOCUS_AFTER_RELEASED, releaseOnFocus);
        trapContainer.dispatchEvent(releasedEvent);
        if (!releasedEvent.defaultPrevented && (focusReason2.value == "keyboard" || !isFocusCausedByUserEvent() || trapContainer.contains(document.activeElement))) {
          tryFocus(lastFocusBeforeTrapped != null ? lastFocusBeforeTrapped : document.body);
        }
        trapContainer.removeEventListener(FOCUS_AFTER_RELEASED, releaseOnFocus);
        focusableStack.remove(focusLayer);
        lastFocusBeforeTrapped = null;
        lastFocusAfterTrapped = null;
      }
    }
    onMounted(() => {
      if (props.trapped) {
        startTrap();
      }
      watch(() => props.trapped, (trapped) => {
        if (trapped) {
          startTrap();
        } else {
          stopTrap();
        }
      });
    });
    onBeforeUnmount(() => {
      if (props.trapped) {
        stopTrap();
      }
      if (forwardRef.value) {
        forwardRef.value.removeEventListener("keydown", onKeydown);
        forwardRef.value.removeEventListener("focusin", onFocusIn);
        forwardRef.value.removeEventListener("focusout", onFocusOut);
        forwardRef.value = void 0;
      }
    });
    return {
      onKeydown
    };
  }
});
function _sfc_render$4(_ctx, _cache, $props, $setup, $data, $options) {
  return renderSlot(_ctx.$slots, "default", { handleKeydown: _ctx.onKeydown });
}
var ElFocusTrap = /* @__PURE__ */ _export_sfc$1(_sfc_main$e, [["render", _sfc_render$4], ["__file", "focus-trap.vue"]]);
var L = "top", W = "bottom", T = "right", P = "left", me = "auto", Q = [L, W, T, P], Y = "start", Z = "end", Ye = "clippingParents", je = "viewport", ee = "popper", Ge = "reference", De = Q.reduce(function(e, t) {
  return e.concat([t + "-" + Y, t + "-" + Z]);
}, []), Ee = [].concat(Q, [me]).reduce(function(e, t) {
  return e.concat([t, t + "-" + Y, t + "-" + Z]);
}, []), Je = "beforeRead", Ke = "read", Qe = "afterRead", Ze = "beforeMain", et = "main", tt = "afterMain", nt = "beforeWrite", rt = "write", ot = "afterWrite", it = [Je, Ke, Qe, Ze, et, tt, nt, rt, ot];
function V(e) {
  return e ? (e.nodeName || "").toLowerCase() : null;
}
function B(e) {
  if (e == null) return window;
  if (e.toString() !== "[object Window]") {
    var t = e.ownerDocument;
    return t && t.defaultView || window;
  }
  return e;
}
function G(e) {
  var t = B(e).Element;
  return e instanceof t || e instanceof Element;
}
function R(e) {
  var t = B(e).HTMLElement;
  return e instanceof t || e instanceof HTMLElement;
}
function Ae(e) {
  if (typeof ShadowRoot == "undefined") return false;
  var t = B(e).ShadowRoot;
  return e instanceof t || e instanceof ShadowRoot;
}
function Tt(e) {
  var t = e.state;
  Object.keys(t.elements).forEach(function(n) {
    var r = t.styles[n] || {}, o = t.attributes[n] || {}, a = t.elements[n];
    !R(a) || !V(a) || (Object.assign(a.style, r), Object.keys(o).forEach(function(c) {
      var s = o[c];
      s === false ? a.removeAttribute(c) : a.setAttribute(c, s === true ? "" : s);
    }));
  });
}
function Bt(e) {
  var t = e.state, n = { popper: { position: t.options.strategy, left: "0", top: "0", margin: "0" }, arrow: { position: "absolute" }, reference: {} };
  return Object.assign(t.elements.popper.style, n.popper), t.styles = n, t.elements.arrow && Object.assign(t.elements.arrow.style, n.arrow), function() {
    Object.keys(t.elements).forEach(function(r) {
      var o = t.elements[r], a = t.attributes[r] || {}, c = Object.keys(t.styles.hasOwnProperty(r) ? t.styles[r] : n[r]), s = c.reduce(function(i, f) {
        return i[f] = "", i;
      }, {});
      !R(o) || !V(o) || (Object.assign(o.style, s), Object.keys(a).forEach(function(i) {
        o.removeAttribute(i);
      }));
    });
  };
}
var ke = { name: "applyStyles", enabled: true, phase: "write", fn: Tt, effect: Bt, requires: ["computeStyles"] };
function C(e) {
  return e.split("-")[0];
}
var J = Math.max, ve = Math.min, te = Math.round;
function Le() {
  var e = navigator.userAgentData;
  return e != null && e.brands && Array.isArray(e.brands) ? e.brands.map(function(t) {
    return t.brand + "/" + t.version;
  }).join(" ") : navigator.userAgent;
}
function at() {
  return !/^((?!chrome|android).)*safari/i.test(Le());
}
function ne(e, t, n) {
  t === void 0 && (t = false), n === void 0 && (n = false);
  var r = e.getBoundingClientRect(), o = 1, a = 1;
  t && R(e) && (o = e.offsetWidth > 0 && te(r.width) / e.offsetWidth || 1, a = e.offsetHeight > 0 && te(r.height) / e.offsetHeight || 1);
  var c = G(e) ? B(e) : window, s = c.visualViewport, i = !at() && n, f = (r.left + (i && s ? s.offsetLeft : 0)) / o, u = (r.top + (i && s ? s.offsetTop : 0)) / a, m = r.width / o, h2 = r.height / a;
  return { width: m, height: h2, top: u, right: f + m, bottom: u + h2, left: f, x: f, y: u };
}
function Pe(e) {
  var t = ne(e), n = e.offsetWidth, r = e.offsetHeight;
  return Math.abs(t.width - n) <= 1 && (n = t.width), Math.abs(t.height - r) <= 1 && (r = t.height), { x: e.offsetLeft, y: e.offsetTop, width: n, height: r };
}
function st(e, t) {
  var n = t.getRootNode && t.getRootNode();
  if (e.contains(t)) return true;
  if (n && Ae(n)) {
    var r = t;
    do {
      if (r && e.isSameNode(r)) return true;
      r = r.parentNode || r.host;
    } while (r);
  }
  return false;
}
function I(e) {
  return B(e).getComputedStyle(e);
}
function Rt(e) {
  return ["table", "td", "th"].indexOf(V(e)) >= 0;
}
function N(e) {
  return ((G(e) ? e.ownerDocument : e.document) || window.document).documentElement;
}
function ye(e) {
  return V(e) === "html" ? e : e.assignedSlot || e.parentNode || (Ae(e) ? e.host : null) || N(e);
}
function ft(e) {
  return !R(e) || I(e).position === "fixed" ? null : e.offsetParent;
}
function Ht(e) {
  var t = /firefox/i.test(Le()), n = /Trident/i.test(Le());
  if (n && R(e)) {
    var r = I(e);
    if (r.position === "fixed") return null;
  }
  var o = ye(e);
  for (Ae(o) && (o = o.host); R(o) && ["html", "body"].indexOf(V(o)) < 0; ) {
    var a = I(o);
    if (a.transform !== "none" || a.perspective !== "none" || a.contain === "paint" || ["transform", "perspective"].indexOf(a.willChange) !== -1 || t && a.willChange === "filter" || t && a.filter && a.filter !== "none") return o;
    o = o.parentNode;
  }
  return null;
}
function se(e) {
  for (var t = B(e), n = ft(e); n && Rt(n) && I(n).position === "static"; ) n = ft(n);
  return n && (V(n) === "html" || V(n) === "body" && I(n).position === "static") ? t : n || Ht(e) || t;
}
function Me(e) {
  return ["top", "bottom"].indexOf(e) >= 0 ? "x" : "y";
}
function fe(e, t, n) {
  return J(e, ve(t, n));
}
function St(e, t, n) {
  var r = fe(e, t, n);
  return r > n ? n : r;
}
function ct() {
  return { top: 0, right: 0, bottom: 0, left: 0 };
}
function ut(e) {
  return Object.assign({}, ct(), e);
}
function pt(e, t) {
  return t.reduce(function(n, r) {
    return n[r] = e, n;
  }, {});
}
var Vt = function(e, t) {
  return e = typeof e == "function" ? e(Object.assign({}, t.rects, { placement: t.placement })) : e, ut(typeof e != "number" ? e : pt(e, Q));
};
function Ct(e) {
  var t, n = e.state, r = e.name, o = e.options, a = n.elements.arrow, c = n.modifiersData.popperOffsets, s = C(n.placement), i = Me(s), f = [P, T].indexOf(s) >= 0, u = f ? "height" : "width";
  if (!(!a || !c)) {
    var m = Vt(o.padding, n), h2 = Pe(a), l = i === "y" ? L : P, g = i === "y" ? W : T, p2 = n.rects.reference[u] + n.rects.reference[i] - c[i] - n.rects.popper[u], y = c[i] - n.rects.reference[i], b = se(a), x = b ? i === "y" ? b.clientHeight || 0 : b.clientWidth || 0 : 0, O = p2 / 2 - y / 2, d = m[l], v = x - h2[u] - m[g], w = x / 2 - h2[u] / 2 + O, $ = fe(d, w, v), j = i;
    n.modifiersData[r] = (t = {}, t[j] = $, t.centerOffset = $ - w, t);
  }
}
function qt(e) {
  var t = e.state, n = e.options, r = n.element, o = r === void 0 ? "[data-popper-arrow]" : r;
  o != null && (typeof o == "string" && (o = t.elements.popper.querySelector(o), !o) || st(t.elements.popper, o) && (t.elements.arrow = o));
}
var lt = { name: "arrow", enabled: true, phase: "main", fn: Ct, effect: qt, requires: ["popperOffsets"], requiresIfExists: ["preventOverflow"] };
function re(e) {
  return e.split("-")[1];
}
var It = { top: "auto", right: "auto", bottom: "auto", left: "auto" };
function Nt(e, t) {
  var n = e.x, r = e.y, o = t.devicePixelRatio || 1;
  return { x: te(n * o) / o || 0, y: te(r * o) / o || 0 };
}
function dt(e) {
  var t, n = e.popper, r = e.popperRect, o = e.placement, a = e.variation, c = e.offsets, s = e.position, i = e.gpuAcceleration, f = e.adaptive, u = e.roundOffsets, m = e.isFixed, h2 = c.x, l = h2 === void 0 ? 0 : h2, g = c.y, p2 = g === void 0 ? 0 : g, y = typeof u == "function" ? u({ x: l, y: p2 }) : { x: l, y: p2 };
  l = y.x, p2 = y.y;
  var b = c.hasOwnProperty("x"), x = c.hasOwnProperty("y"), O = P, d = L, v = window;
  if (f) {
    var w = se(n), $ = "clientHeight", j = "clientWidth";
    if (w === B(n) && (w = N(n), I(w).position !== "static" && s === "absolute" && ($ = "scrollHeight", j = "scrollWidth")), w = w, o === L || (o === P || o === T) && a === Z) {
      d = W;
      var D = m && w === v && v.visualViewport ? v.visualViewport.height : w[$];
      p2 -= D - r.height, p2 *= i ? 1 : -1;
    }
    if (o === P || (o === L || o === W) && a === Z) {
      O = T;
      var E = m && w === v && v.visualViewport ? v.visualViewport.width : w[j];
      l -= E - r.width, l *= i ? 1 : -1;
    }
  }
  var A = Object.assign({ position: s }, f && It), H = u === true ? Nt({ x: l, y: p2 }, B(n)) : { x: l, y: p2 };
  if (l = H.x, p2 = H.y, i) {
    var k;
    return Object.assign({}, A, (k = {}, k[d] = x ? "0" : "", k[O] = b ? "0" : "", k.transform = (v.devicePixelRatio || 1) <= 1 ? "translate(" + l + "px, " + p2 + "px)" : "translate3d(" + l + "px, " + p2 + "px, 0)", k));
  }
  return Object.assign({}, A, (t = {}, t[d] = x ? p2 + "px" : "", t[O] = b ? l + "px" : "", t.transform = "", t));
}
function Ft(e) {
  var t = e.state, n = e.options, r = n.gpuAcceleration, o = r === void 0 ? true : r, a = n.adaptive, c = a === void 0 ? true : a, s = n.roundOffsets, i = s === void 0 ? true : s, f = { placement: C(t.placement), variation: re(t.placement), popper: t.elements.popper, popperRect: t.rects.popper, gpuAcceleration: o, isFixed: t.options.strategy === "fixed" };
  t.modifiersData.popperOffsets != null && (t.styles.popper = Object.assign({}, t.styles.popper, dt(Object.assign({}, f, { offsets: t.modifiersData.popperOffsets, position: t.options.strategy, adaptive: c, roundOffsets: i })))), t.modifiersData.arrow != null && (t.styles.arrow = Object.assign({}, t.styles.arrow, dt(Object.assign({}, f, { offsets: t.modifiersData.arrow, position: "absolute", adaptive: false, roundOffsets: i })))), t.attributes.popper = Object.assign({}, t.attributes.popper, { "data-popper-placement": t.placement });
}
var We = { name: "computeStyles", enabled: true, phase: "beforeWrite", fn: Ft, data: {} }, ge = { passive: true };
function Ut(e) {
  var t = e.state, n = e.instance, r = e.options, o = r.scroll, a = o === void 0 ? true : o, c = r.resize, s = c === void 0 ? true : c, i = B(t.elements.popper), f = [].concat(t.scrollParents.reference, t.scrollParents.popper);
  return a && f.forEach(function(u) {
    u.addEventListener("scroll", n.update, ge);
  }), s && i.addEventListener("resize", n.update, ge), function() {
    a && f.forEach(function(u) {
      u.removeEventListener("scroll", n.update, ge);
    }), s && i.removeEventListener("resize", n.update, ge);
  };
}
var Te = { name: "eventListeners", enabled: true, phase: "write", fn: function() {
}, effect: Ut, data: {} }, _t = { left: "right", right: "left", bottom: "top", top: "bottom" };
function be(e) {
  return e.replace(/left|right|bottom|top/g, function(t) {
    return _t[t];
  });
}
var zt = { start: "end", end: "start" };
function ht(e) {
  return e.replace(/start|end/g, function(t) {
    return zt[t];
  });
}
function Be(e) {
  var t = B(e), n = t.pageXOffset, r = t.pageYOffset;
  return { scrollLeft: n, scrollTop: r };
}
function Re(e) {
  return ne(N(e)).left + Be(e).scrollLeft;
}
function Xt(e, t) {
  var n = B(e), r = N(e), o = n.visualViewport, a = r.clientWidth, c = r.clientHeight, s = 0, i = 0;
  if (o) {
    a = o.width, c = o.height;
    var f = at();
    (f || !f && t === "fixed") && (s = o.offsetLeft, i = o.offsetTop);
  }
  return { width: a, height: c, x: s + Re(e), y: i };
}
function Yt(e) {
  var t, n = N(e), r = Be(e), o = (t = e.ownerDocument) == null ? void 0 : t.body, a = J(n.scrollWidth, n.clientWidth, o ? o.scrollWidth : 0, o ? o.clientWidth : 0), c = J(n.scrollHeight, n.clientHeight, o ? o.scrollHeight : 0, o ? o.clientHeight : 0), s = -r.scrollLeft + Re(e), i = -r.scrollTop;
  return I(o || n).direction === "rtl" && (s += J(n.clientWidth, o ? o.clientWidth : 0) - a), { width: a, height: c, x: s, y: i };
}
function He(e) {
  var t = I(e), n = t.overflow, r = t.overflowX, o = t.overflowY;
  return /auto|scroll|overlay|hidden/.test(n + o + r);
}
function mt(e) {
  return ["html", "body", "#document"].indexOf(V(e)) >= 0 ? e.ownerDocument.body : R(e) && He(e) ? e : mt(ye(e));
}
function ce(e, t) {
  var n;
  t === void 0 && (t = []);
  var r = mt(e), o = r === ((n = e.ownerDocument) == null ? void 0 : n.body), a = B(r), c = o ? [a].concat(a.visualViewport || [], He(r) ? r : []) : r, s = t.concat(c);
  return o ? s : s.concat(ce(ye(c)));
}
function Se(e) {
  return Object.assign({}, e, { left: e.x, top: e.y, right: e.x + e.width, bottom: e.y + e.height });
}
function Gt(e, t) {
  var n = ne(e, false, t === "fixed");
  return n.top = n.top + e.clientTop, n.left = n.left + e.clientLeft, n.bottom = n.top + e.clientHeight, n.right = n.left + e.clientWidth, n.width = e.clientWidth, n.height = e.clientHeight, n.x = n.left, n.y = n.top, n;
}
function vt(e, t, n) {
  return t === je ? Se(Xt(e, n)) : G(t) ? Gt(t, n) : Se(Yt(N(e)));
}
function Jt(e) {
  var t = ce(ye(e)), n = ["absolute", "fixed"].indexOf(I(e).position) >= 0, r = n && R(e) ? se(e) : e;
  return G(r) ? t.filter(function(o) {
    return G(o) && st(o, r) && V(o) !== "body";
  }) : [];
}
function Kt(e, t, n, r) {
  var o = t === "clippingParents" ? Jt(e) : [].concat(t), a = [].concat(o, [n]), c = a[0], s = a.reduce(function(i, f) {
    var u = vt(e, f, r);
    return i.top = J(u.top, i.top), i.right = ve(u.right, i.right), i.bottom = ve(u.bottom, i.bottom), i.left = J(u.left, i.left), i;
  }, vt(e, c, r));
  return s.width = s.right - s.left, s.height = s.bottom - s.top, s.x = s.left, s.y = s.top, s;
}
function yt(e) {
  var t = e.reference, n = e.element, r = e.placement, o = r ? C(r) : null, a = r ? re(r) : null, c = t.x + t.width / 2 - n.width / 2, s = t.y + t.height / 2 - n.height / 2, i;
  switch (o) {
    case L:
      i = { x: c, y: t.y - n.height };
      break;
    case W:
      i = { x: c, y: t.y + t.height };
      break;
    case T:
      i = { x: t.x + t.width, y: s };
      break;
    case P:
      i = { x: t.x - n.width, y: s };
      break;
    default:
      i = { x: t.x, y: t.y };
  }
  var f = o ? Me(o) : null;
  if (f != null) {
    var u = f === "y" ? "height" : "width";
    switch (a) {
      case Y:
        i[f] = i[f] - (t[u] / 2 - n[u] / 2);
        break;
      case Z:
        i[f] = i[f] + (t[u] / 2 - n[u] / 2);
        break;
    }
  }
  return i;
}
function oe(e, t) {
  t === void 0 && (t = {});
  var n = t, r = n.placement, o = r === void 0 ? e.placement : r, a = n.strategy, c = a === void 0 ? e.strategy : a, s = n.boundary, i = s === void 0 ? Ye : s, f = n.rootBoundary, u = f === void 0 ? je : f, m = n.elementContext, h2 = m === void 0 ? ee : m, l = n.altBoundary, g = l === void 0 ? false : l, p2 = n.padding, y = p2 === void 0 ? 0 : p2, b = ut(typeof y != "number" ? y : pt(y, Q)), x = h2 === ee ? Ge : ee, O = e.rects.popper, d = e.elements[g ? x : h2], v = Kt(G(d) ? d : d.contextElement || N(e.elements.popper), i, u, c), w = ne(e.elements.reference), $ = yt({ reference: w, element: O, placement: o }), j = Se(Object.assign({}, O, $)), D = h2 === ee ? j : w, E = { top: v.top - D.top + b.top, bottom: D.bottom - v.bottom + b.bottom, left: v.left - D.left + b.left, right: D.right - v.right + b.right }, A = e.modifiersData.offset;
  if (h2 === ee && A) {
    var H = A[o];
    Object.keys(E).forEach(function(k) {
      var F = [T, W].indexOf(k) >= 0 ? 1 : -1, U = [L, W].indexOf(k) >= 0 ? "y" : "x";
      E[k] += H[U] * F;
    });
  }
  return E;
}
function Qt(e, t) {
  t === void 0 && (t = {});
  var n = t, r = n.placement, o = n.boundary, a = n.rootBoundary, c = n.padding, s = n.flipVariations, i = n.allowedAutoPlacements, f = i === void 0 ? Ee : i, u = re(r), m = u ? s ? De : De.filter(function(g) {
    return re(g) === u;
  }) : Q, h2 = m.filter(function(g) {
    return f.indexOf(g) >= 0;
  });
  h2.length === 0 && (h2 = m);
  var l = h2.reduce(function(g, p2) {
    return g[p2] = oe(e, { placement: p2, boundary: o, rootBoundary: a, padding: c })[C(p2)], g;
  }, {});
  return Object.keys(l).sort(function(g, p2) {
    return l[g] - l[p2];
  });
}
function Zt(e) {
  if (C(e) === me) return [];
  var t = be(e);
  return [ht(e), t, ht(t)];
}
function en(e) {
  var t = e.state, n = e.options, r = e.name;
  if (!t.modifiersData[r]._skip) {
    for (var o = n.mainAxis, a = o === void 0 ? true : o, c = n.altAxis, s = c === void 0 ? true : c, i = n.fallbackPlacements, f = n.padding, u = n.boundary, m = n.rootBoundary, h2 = n.altBoundary, l = n.flipVariations, g = l === void 0 ? true : l, p2 = n.allowedAutoPlacements, y = t.options.placement, b = C(y), x = b === y, O = i || (x || !g ? [be(y)] : Zt(y)), d = [y].concat(O).reduce(function(z, q) {
      return z.concat(C(q) === me ? Qt(t, { placement: q, boundary: u, rootBoundary: m, padding: f, flipVariations: g, allowedAutoPlacements: p2 }) : q);
    }, []), v = t.rects.reference, w = t.rects.popper, $ = /* @__PURE__ */ new Map(), j = true, D = d[0], E = 0; E < d.length; E++) {
      var A = d[E], H = C(A), k = re(A) === Y, F = [L, W].indexOf(H) >= 0, U = F ? "width" : "height", M = oe(t, { placement: A, boundary: u, rootBoundary: m, altBoundary: h2, padding: f }), S = F ? k ? T : P : k ? W : L;
      v[U] > w[U] && (S = be(S));
      var ue = be(S), _ = [];
      if (a && _.push(M[H] <= 0), s && _.push(M[S] <= 0, M[ue] <= 0), _.every(function(z) {
        return z;
      })) {
        D = A, j = false;
        break;
      }
      $.set(A, _);
    }
    if (j) for (var pe = g ? 3 : 1, xe = function(z) {
      var q = d.find(function(de) {
        var ae = $.get(de);
        if (ae) return ae.slice(0, z).every(function(K) {
          return K;
        });
      });
      if (q) return D = q, "break";
    }, ie = pe; ie > 0; ie--) {
      var le = xe(ie);
      if (le === "break") break;
    }
    t.placement !== D && (t.modifiersData[r]._skip = true, t.placement = D, t.reset = true);
  }
}
var gt = { name: "flip", enabled: true, phase: "main", fn: en, requiresIfExists: ["offset"], data: { _skip: false } };
function bt(e, t, n) {
  return n === void 0 && (n = { x: 0, y: 0 }), { top: e.top - t.height - n.y, right: e.right - t.width + n.x, bottom: e.bottom - t.height + n.y, left: e.left - t.width - n.x };
}
function wt(e) {
  return [L, T, W, P].some(function(t) {
    return e[t] >= 0;
  });
}
function tn(e) {
  var t = e.state, n = e.name, r = t.rects.reference, o = t.rects.popper, a = t.modifiersData.preventOverflow, c = oe(t, { elementContext: "reference" }), s = oe(t, { altBoundary: true }), i = bt(c, r), f = bt(s, o, a), u = wt(i), m = wt(f);
  t.modifiersData[n] = { referenceClippingOffsets: i, popperEscapeOffsets: f, isReferenceHidden: u, hasPopperEscaped: m }, t.attributes.popper = Object.assign({}, t.attributes.popper, { "data-popper-reference-hidden": u, "data-popper-escaped": m });
}
var xt = { name: "hide", enabled: true, phase: "main", requiresIfExists: ["preventOverflow"], fn: tn };
function nn(e, t, n) {
  var r = C(e), o = [P, L].indexOf(r) >= 0 ? -1 : 1, a = typeof n == "function" ? n(Object.assign({}, t, { placement: e })) : n, c = a[0], s = a[1];
  return c = c || 0, s = (s || 0) * o, [P, T].indexOf(r) >= 0 ? { x: s, y: c } : { x: c, y: s };
}
function rn(e) {
  var t = e.state, n = e.options, r = e.name, o = n.offset, a = o === void 0 ? [0, 0] : o, c = Ee.reduce(function(u, m) {
    return u[m] = nn(m, t.rects, a), u;
  }, {}), s = c[t.placement], i = s.x, f = s.y;
  t.modifiersData.popperOffsets != null && (t.modifiersData.popperOffsets.x += i, t.modifiersData.popperOffsets.y += f), t.modifiersData[r] = c;
}
var Ot = { name: "offset", enabled: true, phase: "main", requires: ["popperOffsets"], fn: rn };
function on(e) {
  var t = e.state, n = e.name;
  t.modifiersData[n] = yt({ reference: t.rects.reference, element: t.rects.popper, placement: t.placement });
}
var Ve = { name: "popperOffsets", enabled: true, phase: "read", fn: on, data: {} };
function an(e) {
  return e === "x" ? "y" : "x";
}
function sn(e) {
  var t = e.state, n = e.options, r = e.name, o = n.mainAxis, a = o === void 0 ? true : o, c = n.altAxis, s = c === void 0 ? false : c, i = n.boundary, f = n.rootBoundary, u = n.altBoundary, m = n.padding, h2 = n.tether, l = h2 === void 0 ? true : h2, g = n.tetherOffset, p2 = g === void 0 ? 0 : g, y = oe(t, { boundary: i, rootBoundary: f, padding: m, altBoundary: u }), b = C(t.placement), x = re(t.placement), O = !x, d = Me(b), v = an(d), w = t.modifiersData.popperOffsets, $ = t.rects.reference, j = t.rects.popper, D = typeof p2 == "function" ? p2(Object.assign({}, t.rects, { placement: t.placement })) : p2, E = typeof D == "number" ? { mainAxis: D, altAxis: D } : Object.assign({ mainAxis: 0, altAxis: 0 }, D), A = t.modifiersData.offset ? t.modifiersData.offset[t.placement] : null, H = { x: 0, y: 0 };
  if (w) {
    if (a) {
      var k, F = d === "y" ? L : P, U = d === "y" ? W : T, M = d === "y" ? "height" : "width", S = w[d], ue = S + y[F], _ = S - y[U], pe = l ? -j[M] / 2 : 0, xe = x === Y ? $[M] : j[M], ie = x === Y ? -j[M] : -$[M], le = t.elements.arrow, z = l && le ? Pe(le) : { width: 0, height: 0 }, q = t.modifiersData["arrow#persistent"] ? t.modifiersData["arrow#persistent"].padding : ct(), de = q[F], ae = q[U], K = fe(0, $[M], z[M]), Et = O ? $[M] / 2 - pe - K - de - E.mainAxis : xe - K - de - E.mainAxis, At = O ? -$[M] / 2 + pe + K + ae + E.mainAxis : ie + K + ae + E.mainAxis, Oe = t.elements.arrow && se(t.elements.arrow), kt = Oe ? d === "y" ? Oe.clientTop || 0 : Oe.clientLeft || 0 : 0, Ce = (k = A == null ? void 0 : A[d]) != null ? k : 0, Lt = S + Et - Ce - kt, Pt = S + At - Ce, qe = fe(l ? ve(ue, Lt) : ue, S, l ? J(_, Pt) : _);
      w[d] = qe, H[d] = qe - S;
    }
    if (s) {
      var Ie, Mt = d === "x" ? L : P, Wt = d === "x" ? W : T, X = w[v], he = v === "y" ? "height" : "width", Ne = X + y[Mt], Fe = X - y[Wt], $e = [L, P].indexOf(b) !== -1, Ue = (Ie = A == null ? void 0 : A[v]) != null ? Ie : 0, _e = $e ? Ne : X - $[he] - j[he] - Ue + E.altAxis, ze = $e ? X + $[he] + j[he] - Ue - E.altAxis : Fe, Xe = l && $e ? St(_e, X, ze) : fe(l ? _e : Ne, X, l ? ze : Fe);
      w[v] = Xe, H[v] = Xe - X;
    }
    t.modifiersData[r] = H;
  }
}
var $t = { name: "preventOverflow", enabled: true, phase: "main", fn: sn, requiresIfExists: ["offset"] };
function fn(e) {
  return { scrollLeft: e.scrollLeft, scrollTop: e.scrollTop };
}
function cn(e) {
  return e === B(e) || !R(e) ? Be(e) : fn(e);
}
function un(e) {
  var t = e.getBoundingClientRect(), n = te(t.width) / e.offsetWidth || 1, r = te(t.height) / e.offsetHeight || 1;
  return n !== 1 || r !== 1;
}
function pn(e, t, n) {
  n === void 0 && (n = false);
  var r = R(t), o = R(t) && un(t), a = N(t), c = ne(e, o, n), s = { scrollLeft: 0, scrollTop: 0 }, i = { x: 0, y: 0 };
  return (r || !r && !n) && ((V(t) !== "body" || He(a)) && (s = cn(t)), R(t) ? (i = ne(t, true), i.x += t.clientLeft, i.y += t.clientTop) : a && (i.x = Re(a))), { x: c.left + s.scrollLeft - i.x, y: c.top + s.scrollTop - i.y, width: c.width, height: c.height };
}
function ln(e) {
  var t = /* @__PURE__ */ new Map(), n = /* @__PURE__ */ new Set(), r = [];
  e.forEach(function(a) {
    t.set(a.name, a);
  });
  function o(a) {
    n.add(a.name);
    var c = [].concat(a.requires || [], a.requiresIfExists || []);
    c.forEach(function(s) {
      if (!n.has(s)) {
        var i = t.get(s);
        i && o(i);
      }
    }), r.push(a);
  }
  return e.forEach(function(a) {
    n.has(a.name) || o(a);
  }), r;
}
function dn(e) {
  var t = ln(e);
  return it.reduce(function(n, r) {
    return n.concat(t.filter(function(o) {
      return o.phase === r;
    }));
  }, []);
}
function hn(e) {
  var t;
  return function() {
    return t || (t = new Promise(function(n) {
      Promise.resolve().then(function() {
        t = void 0, n(e());
      });
    })), t;
  };
}
function mn(e) {
  var t = e.reduce(function(n, r) {
    var o = n[r.name];
    return n[r.name] = o ? Object.assign({}, o, r, { options: Object.assign({}, o.options, r.options), data: Object.assign({}, o.data, r.data) }) : r, n;
  }, {});
  return Object.keys(t).map(function(n) {
    return t[n];
  });
}
var jt = { placement: "bottom", modifiers: [], strategy: "absolute" };
function Dt() {
  for (var e = arguments.length, t = new Array(e), n = 0; n < e; n++) t[n] = arguments[n];
  return !t.some(function(r) {
    return !(r && typeof r.getBoundingClientRect == "function");
  });
}
function we(e) {
  e === void 0 && (e = {});
  var t = e, n = t.defaultModifiers, r = n === void 0 ? [] : n, o = t.defaultOptions, a = o === void 0 ? jt : o;
  return function(c, s, i) {
    i === void 0 && (i = a);
    var f = { placement: "bottom", orderedModifiers: [], options: Object.assign({}, jt, a), modifiersData: {}, elements: { reference: c, popper: s }, attributes: {}, styles: {} }, u = [], m = false, h2 = { state: f, setOptions: function(p2) {
      var y = typeof p2 == "function" ? p2(f.options) : p2;
      g(), f.options = Object.assign({}, a, f.options, y), f.scrollParents = { reference: G(c) ? ce(c) : c.contextElement ? ce(c.contextElement) : [], popper: ce(s) };
      var b = dn(mn([].concat(r, f.options.modifiers)));
      return f.orderedModifiers = b.filter(function(x) {
        return x.enabled;
      }), l(), h2.update();
    }, forceUpdate: function() {
      if (!m) {
        var p2 = f.elements, y = p2.reference, b = p2.popper;
        if (Dt(y, b)) {
          f.rects = { reference: pn(y, se(b), f.options.strategy === "fixed"), popper: Pe(b) }, f.reset = false, f.placement = f.options.placement, f.orderedModifiers.forEach(function(j) {
            return f.modifiersData[j.name] = Object.assign({}, j.data);
          });
          for (var x = 0; x < f.orderedModifiers.length; x++) {
            if (f.reset === true) {
              f.reset = false, x = -1;
              continue;
            }
            var O = f.orderedModifiers[x], d = O.fn, v = O.options, w = v === void 0 ? {} : v, $ = O.name;
            typeof d == "function" && (f = d({ state: f, options: w, name: $, instance: h2 }) || f);
          }
        }
      }
    }, update: hn(function() {
      return new Promise(function(p2) {
        h2.forceUpdate(), p2(f);
      });
    }), destroy: function() {
      g(), m = true;
    } };
    if (!Dt(c, s)) return h2;
    h2.setOptions(i).then(function(p2) {
      !m && i.onFirstUpdate && i.onFirstUpdate(p2);
    });
    function l() {
      f.orderedModifiers.forEach(function(p2) {
        var y = p2.name, b = p2.options, x = b === void 0 ? {} : b, O = p2.effect;
        if (typeof O == "function") {
          var d = O({ state: f, name: y, instance: h2, options: x }), v = function() {
          };
          u.push(d || v);
        }
      });
    }
    function g() {
      u.forEach(function(p2) {
        return p2();
      }), u = [];
    }
    return h2;
  };
}
we();
var yn = [Te, Ve, We, ke];
we({ defaultModifiers: yn });
var bn = [Te, Ve, We, ke, Ot, gt, $t, lt, xt], wn = we({ defaultModifiers: bn });
const popperArrowProps = buildProps({
  arrowOffset: {
    type: Number,
    default: 5
  }
});
const POSITIONING_STRATEGIES = ["fixed", "absolute"];
const popperCoreConfigProps = buildProps({
  boundariesPadding: {
    type: Number,
    default: 0
  },
  fallbackPlacements: {
    type: definePropType(Array),
    default: void 0
  },
  gpuAcceleration: {
    type: Boolean,
    default: true
  },
  offset: {
    type: Number,
    default: 12
  },
  placement: {
    type: String,
    values: Ee,
    default: "bottom"
  },
  popperOptions: {
    type: definePropType(Object),
    default: () => ({})
  },
  strategy: {
    type: String,
    values: POSITIONING_STRATEGIES,
    default: "absolute"
  }
});
const popperContentProps = buildProps({
  ...popperCoreConfigProps,
  ...popperArrowProps,
  id: String,
  style: {
    type: definePropType([String, Array, Object])
  },
  className: {
    type: definePropType([String, Array, Object])
  },
  effect: {
    type: definePropType(String),
    default: "dark"
  },
  visible: Boolean,
  enterable: {
    type: Boolean,
    default: true
  },
  pure: Boolean,
  focusOnShow: Boolean,
  trapping: Boolean,
  popperClass: {
    type: definePropType([String, Array, Object])
  },
  popperStyle: {
    type: definePropType([String, Array, Object])
  },
  referenceEl: {
    type: definePropType(Object)
  },
  triggerTargetEl: {
    type: definePropType(Object)
  },
  stopPopperMouseEvent: {
    type: Boolean,
    default: true
  },
  virtualTriggering: Boolean,
  zIndex: Number,
  ...useAriaProps(["ariaLabel"]),
  loop: Boolean
});
const popperContentEmits = {
  mouseenter: (evt) => evt instanceof MouseEvent,
  mouseleave: (evt) => evt instanceof MouseEvent,
  focus: () => true,
  blur: () => true,
  close: () => true
};
const usePopperContentFocusTrap = (props, emit2) => {
  const trapped = /* @__PURE__ */ ref(false);
  const focusStartRef = /* @__PURE__ */ ref();
  const onFocusAfterTrapped = () => {
    emit2("focus");
  };
  const onFocusAfterReleased = (event) => {
    var _a2;
    if (((_a2 = event.detail) == null ? void 0 : _a2.focusReason) !== "pointer") {
      focusStartRef.value = "first";
      emit2("blur");
    }
  };
  const onFocusInTrap = (event) => {
    if (props.visible && !trapped.value) {
      if (event.target) {
        focusStartRef.value = event.target;
      }
      trapped.value = true;
    }
  };
  const onFocusoutPrevented = (event) => {
    if (!props.trapping) {
      if (event.detail.focusReason === "pointer") {
        event.preventDefault();
      }
      trapped.value = false;
    }
  };
  const onReleaseRequested = () => {
    trapped.value = false;
    emit2("close");
  };
  return {
    focusStartRef,
    trapped,
    onFocusAfterReleased,
    onFocusAfterTrapped,
    onFocusInTrap,
    onFocusoutPrevented,
    onReleaseRequested
  };
};
const buildPopperOptions = (props, modifiers = []) => {
  const { placement, strategy, popperOptions } = props;
  const options = {
    placement,
    strategy,
    ...popperOptions,
    modifiers: [...genModifiers(props), ...modifiers]
  };
  deriveExtraModifiers(options, popperOptions == null ? void 0 : popperOptions.modifiers);
  return options;
};
const unwrapMeasurableEl = ($el) => {
  if (!isClient)
    return;
  return unrefElement($el);
};
function genModifiers(options) {
  const { offset, gpuAcceleration, fallbackPlacements } = options;
  return [
    {
      name: "offset",
      options: {
        offset: [0, offset != null ? offset : 12]
      }
    },
    {
      name: "preventOverflow",
      options: {
        padding: {
          top: 0,
          bottom: 0,
          left: 0,
          right: 0
        }
      }
    },
    {
      name: "flip",
      options: {
        padding: 5,
        fallbackPlacements
      }
    },
    {
      name: "computeStyles",
      options: {
        gpuAcceleration
      }
    }
  ];
}
function deriveExtraModifiers(options, modifiers) {
  if (modifiers) {
    options.modifiers = [...options.modifiers, ...modifiers != null ? modifiers : []];
  }
}
const usePopper = (referenceElementRef, popperElementRef, opts = {}) => {
  const stateUpdater = {
    name: "updateState",
    enabled: true,
    phase: "write",
    fn: ({ state }) => {
      const derivedState = deriveState(state);
      Object.assign(states.value, derivedState);
    },
    requires: ["computeStyles"]
  };
  const options = computed(() => {
    const { onFirstUpdate, placement, strategy, modifiers } = unref(opts);
    return {
      onFirstUpdate,
      placement: placement || "bottom",
      strategy: strategy || "absolute",
      modifiers: [
        ...modifiers || [],
        stateUpdater,
        { name: "applyStyles", enabled: false }
      ]
    };
  });
  const instanceRef = /* @__PURE__ */ shallowRef();
  const states = /* @__PURE__ */ ref({
    styles: {
      popper: {
        position: unref(options).strategy,
        left: "0",
        top: "0"
      },
      arrow: {
        position: "absolute"
      }
    },
    attributes: {}
  });
  const destroy = () => {
    if (!instanceRef.value)
      return;
    instanceRef.value.destroy();
    instanceRef.value = void 0;
  };
  watch(options, (newOptions) => {
    const instance = unref(instanceRef);
    if (instance) {
      instance.setOptions(newOptions);
    }
  }, {
    deep: true
  });
  watch([referenceElementRef, popperElementRef], ([referenceElement, popperElement]) => {
    destroy();
    if (!referenceElement || !popperElement)
      return;
    instanceRef.value = wn(referenceElement, popperElement, unref(options));
  });
  onBeforeUnmount(() => {
    destroy();
  });
  return {
    state: computed(() => {
      var _a2;
      return { ...((_a2 = unref(instanceRef)) == null ? void 0 : _a2.state) || {} };
    }),
    styles: computed(() => unref(states).styles),
    attributes: computed(() => unref(states).attributes),
    update: () => {
      var _a2;
      return (_a2 = unref(instanceRef)) == null ? void 0 : _a2.update();
    },
    forceUpdate: () => {
      var _a2;
      return (_a2 = unref(instanceRef)) == null ? void 0 : _a2.forceUpdate();
    },
    instanceRef: computed(() => unref(instanceRef))
  };
};
function deriveState(state) {
  const elements = Object.keys(state.elements);
  const styles = fromPairs(elements.map((element) => [element, state.styles[element] || {}]));
  const attributes = fromPairs(elements.map((element) => [element, state.attributes[element]]));
  return {
    styles,
    attributes
  };
}
const DEFAULT_ARROW_OFFSET = 0;
const usePopperContent = (props) => {
  const { popperInstanceRef, contentRef, triggerRef, role } = inject(POPPER_INJECTION_KEY, void 0);
  const arrowRef = /* @__PURE__ */ ref();
  const arrowOffset = computed(() => props.arrowOffset);
  const eventListenerModifier = computed(() => {
    return {
      name: "eventListeners",
      enabled: !!props.visible
    };
  });
  const arrowModifier = computed(() => {
    var _a2;
    const arrowEl = unref(arrowRef);
    const offset = (_a2 = unref(arrowOffset)) != null ? _a2 : DEFAULT_ARROW_OFFSET;
    return {
      name: "arrow",
      enabled: !isUndefined$1(arrowEl),
      options: {
        element: arrowEl,
        padding: offset
      }
    };
  });
  const options = computed(() => {
    return {
      onFirstUpdate: () => {
        update();
      },
      ...buildPopperOptions(props, [
        unref(arrowModifier),
        unref(eventListenerModifier)
      ])
    };
  });
  const computedReference = computed(() => unwrapMeasurableEl(props.referenceEl) || unref(triggerRef));
  const { attributes, state, styles, update, forceUpdate, instanceRef } = usePopper(computedReference, contentRef, options);
  watch(instanceRef, (instance) => popperInstanceRef.value = instance, {
    flush: "sync"
  });
  onMounted(() => {
    watch(() => {
      var _a2, _b;
      return (_b = (_a2 = unref(computedReference)) == null ? void 0 : _a2.getBoundingClientRect) == null ? void 0 : _b.call(_a2);
    }, () => {
      update();
    });
  });
  return {
    attributes,
    arrowRef,
    contentRef,
    instanceRef,
    state,
    styles,
    role,
    forceUpdate,
    update
  };
};
const usePopperContentDOM = (props, {
  attributes,
  styles,
  role
}) => {
  const { nextZIndex } = useZIndex();
  const ns = useNamespace("popper");
  const contentAttrs = computed(() => unref(attributes).popper);
  const contentZIndex = /* @__PURE__ */ ref(isNumber(props.zIndex) ? props.zIndex : nextZIndex());
  const contentClass = computed(() => [
    ns.b(),
    ns.is("pure", props.pure),
    ns.is(props.effect),
    props.popperClass
  ]);
  const contentStyle = computed(() => {
    return [
      { zIndex: unref(contentZIndex) },
      unref(styles).popper,
      props.popperStyle || {}
    ];
  });
  const ariaModal = computed(() => role.value === "dialog" ? "false" : void 0);
  const arrowStyle = computed(() => unref(styles).arrow || {});
  const updateZIndex = () => {
    contentZIndex.value = isNumber(props.zIndex) ? props.zIndex : nextZIndex();
  };
  return {
    ariaModal,
    arrowStyle,
    contentAttrs,
    contentClass,
    contentStyle,
    contentZIndex,
    updateZIndex
  };
};
const __default__$5 = /* @__PURE__ */ defineComponent({
  name: "ElPopperContent"
});
const _sfc_main$d = /* @__PURE__ */ defineComponent({
  ...__default__$5,
  props: popperContentProps,
  emits: popperContentEmits,
  setup(__props, { expose, emit: emit2 }) {
    const props = __props;
    const {
      focusStartRef,
      trapped,
      onFocusAfterReleased,
      onFocusAfterTrapped,
      onFocusInTrap,
      onFocusoutPrevented,
      onReleaseRequested
    } = usePopperContentFocusTrap(props, emit2);
    const { attributes, arrowRef, contentRef, styles, instanceRef, role, update } = usePopperContent(props);
    const {
      ariaModal,
      arrowStyle,
      contentAttrs,
      contentClass,
      contentStyle,
      updateZIndex
    } = usePopperContentDOM(props, {
      styles,
      attributes,
      role
    });
    const formItemContext = inject(formItemContextKey, void 0);
    provide(POPPER_CONTENT_INJECTION_KEY, {
      arrowStyle,
      arrowRef
    });
    if (formItemContext) {
      provide(formItemContextKey, {
        ...formItemContext,
        addInputId: NOOP,
        removeInputId: NOOP
      });
    }
    let triggerTargetAriaStopWatch = void 0;
    const updatePopper = (shouldUpdateZIndex = true) => {
      update();
      shouldUpdateZIndex && updateZIndex();
    };
    const togglePopperAlive = () => {
      updatePopper(false);
      if (props.visible && props.focusOnShow) {
        trapped.value = true;
      } else if (props.visible === false) {
        trapped.value = false;
      }
    };
    onMounted(() => {
      watch(() => props.triggerTargetEl, (triggerTargetEl, prevTriggerTargetEl) => {
        triggerTargetAriaStopWatch == null ? void 0 : triggerTargetAriaStopWatch();
        triggerTargetAriaStopWatch = void 0;
        const el = unref(triggerTargetEl || contentRef.value);
        const prevEl = unref(prevTriggerTargetEl || contentRef.value);
        if (isElement(el)) {
          triggerTargetAriaStopWatch = watch([role, () => props.ariaLabel, ariaModal, () => props.id], (watches) => {
            ["role", "aria-label", "aria-modal", "id"].forEach((key, idx) => {
              isNil(watches[idx]) ? el.removeAttribute(key) : el.setAttribute(key, watches[idx]);
            });
          }, { immediate: true });
        }
        if (prevEl !== el && isElement(prevEl)) {
          ["role", "aria-label", "aria-modal", "id"].forEach((key) => {
            prevEl.removeAttribute(key);
          });
        }
      }, { immediate: true });
      watch(() => props.visible, togglePopperAlive, { immediate: true });
    });
    onBeforeUnmount(() => {
      triggerTargetAriaStopWatch == null ? void 0 : triggerTargetAriaStopWatch();
      triggerTargetAriaStopWatch = void 0;
    });
    expose({
      popperContentRef: contentRef,
      popperInstanceRef: instanceRef,
      updatePopper,
      contentStyle
    });
    return (_ctx, _cache) => {
      return openBlock(), createElementBlock("div", mergeProps({
        ref_key: "contentRef",
        ref: contentRef
      }, unref(contentAttrs), {
        style: unref(contentStyle),
        class: unref(contentClass),
        tabindex: "-1",
        onMouseenter: (e) => _ctx.$emit("mouseenter", e),
        onMouseleave: (e) => _ctx.$emit("mouseleave", e)
      }), [
        createVNode(unref(ElFocusTrap), {
          loop: _ctx.loop,
          trapped: unref(trapped),
          "trap-on-focus-in": true,
          "focus-trap-el": unref(contentRef),
          "focus-start-el": unref(focusStartRef),
          onFocusAfterTrapped: unref(onFocusAfterTrapped),
          onFocusAfterReleased: unref(onFocusAfterReleased),
          onFocusin: unref(onFocusInTrap),
          onFocusoutPrevented: unref(onFocusoutPrevented),
          onReleaseRequested: unref(onReleaseRequested)
        }, {
          default: withCtx(() => [
            renderSlot(_ctx.$slots, "default")
          ]),
          _: 3
        }, 8, ["loop", "trapped", "focus-trap-el", "focus-start-el", "onFocusAfterTrapped", "onFocusAfterReleased", "onFocusin", "onFocusoutPrevented", "onReleaseRequested"])
      ], 16, ["onMouseenter", "onMouseleave"]);
    };
  }
});
var ElPopperContent = /* @__PURE__ */ _export_sfc$1(_sfc_main$d, [["__file", "content.vue"]]);
const ElPopper = withInstall(Popper);
const TOOLTIP_INJECTION_KEY = /* @__PURE__ */ Symbol("elTooltip");
function useTimeout() {
  let timeoutHandle;
  const registerTimeout = (fn2, delay) => {
    cancelTimeout();
    timeoutHandle = window.setTimeout(fn2, delay);
  };
  const cancelTimeout = () => window.clearTimeout(timeoutHandle);
  tryOnScopeDispose(() => cancelTimeout());
  return {
    registerTimeout,
    cancelTimeout
  };
}
const useDelayedToggleProps = buildProps({
  showAfter: {
    type: Number,
    default: 0
  },
  hideAfter: {
    type: Number,
    default: 200
  },
  autoClose: {
    type: Number,
    default: 0
  }
});
const useDelayedToggle = ({
  showAfter,
  hideAfter,
  autoClose,
  open,
  close
}) => {
  const { registerTimeout } = useTimeout();
  const {
    registerTimeout: registerTimeoutForAutoClose,
    cancelTimeout: cancelTimeoutForAutoClose
  } = useTimeout();
  const onOpen = (event, delay = unref(showAfter)) => {
    registerTimeout(() => {
      open(event);
      const _autoClose = unref(autoClose);
      if (isNumber(_autoClose) && _autoClose > 0) {
        registerTimeoutForAutoClose(() => {
          close(event);
        }, _autoClose);
      }
    }, delay);
  };
  const onClose = (event, delay = unref(hideAfter)) => {
    cancelTimeoutForAutoClose();
    registerTimeout(() => {
      close(event);
    }, delay);
  };
  return {
    onOpen,
    onClose
  };
};
const teleportProps = buildProps({
  to: {
    type: definePropType([String, Object]),
    required: true
  },
  disabled: Boolean
});
const useTooltipContentProps = buildProps({
  ...useDelayedToggleProps,
  ...popperContentProps,
  appendTo: {
    type: teleportProps.to.type
  },
  content: {
    type: String,
    default: ""
  },
  rawContent: Boolean,
  persistent: Boolean,
  visible: {
    type: definePropType(Boolean),
    default: null
  },
  transition: String,
  teleported: {
    type: Boolean,
    default: true
  },
  disabled: Boolean,
  ...useAriaProps(["ariaLabel"])
});
const useTooltipTriggerProps = buildProps({
  ...popperTriggerProps,
  disabled: Boolean,
  trigger: {
    type: definePropType([String, Array]),
    default: "hover"
  },
  triggerKeys: {
    type: definePropType(Array),
    default: () => [EVENT_CODE.enter, EVENT_CODE.numpadEnter, EVENT_CODE.space]
  },
  focusOnTarget: Boolean
});
const _prop = buildProp({
  type: definePropType(Boolean),
  default: null
});
const _event = buildProp({
  type: definePropType(Function)
});
const createModelToggleComposable = (name) => {
  const updateEventKey = `update:${name}`;
  const updateEventKeyRaw = `onUpdate:${name}`;
  const useModelToggleEmits2 = [updateEventKey];
  const useModelToggleProps2 = {
    [name]: _prop,
    [updateEventKeyRaw]: _event
  };
  const useModelToggle2 = ({
    indicator,
    toggleReason,
    shouldHideWhenRouteChanges,
    shouldProceed,
    onShow,
    onHide
  }) => {
    const instance = getCurrentInstance();
    const { emit: emit2 } = instance;
    const props = instance.props;
    const hasUpdateHandler = computed(() => isFunction$1(props[updateEventKeyRaw]));
    const isModelBindingAbsent = computed(() => props[name] === null);
    const doShow = (event) => {
      if (indicator.value === true) {
        return;
      }
      indicator.value = true;
      if (toggleReason) {
        toggleReason.value = event;
      }
      if (isFunction$1(onShow)) {
        onShow(event);
      }
    };
    const doHide = (event) => {
      if (indicator.value === false) {
        return;
      }
      indicator.value = false;
      if (toggleReason) {
        toggleReason.value = event;
      }
      if (isFunction$1(onHide)) {
        onHide(event);
      }
    };
    const show = (event) => {
      if (props.disabled === true || isFunction$1(shouldProceed) && !shouldProceed())
        return;
      const shouldEmit = hasUpdateHandler.value && isClient;
      if (shouldEmit) {
        emit2(updateEventKey, true);
      }
      if (isModelBindingAbsent.value || !shouldEmit) {
        doShow(event);
      }
    };
    const hide = (event) => {
      if (props.disabled === true || !isClient)
        return;
      const shouldEmit = hasUpdateHandler.value && isClient;
      if (shouldEmit) {
        emit2(updateEventKey, false);
      }
      if (isModelBindingAbsent.value || !shouldEmit) {
        doHide(event);
      }
    };
    const onChange = (val) => {
      if (!isBoolean(val))
        return;
      if (props.disabled && val) {
        if (hasUpdateHandler.value) {
          emit2(updateEventKey, false);
        }
      } else if (indicator.value !== val) {
        if (val) {
          doShow();
        } else {
          doHide();
        }
      }
    };
    const toggle = () => {
      if (indicator.value) {
        hide();
      } else {
        show();
      }
    };
    watch(() => props[name], onChange);
    if (shouldHideWhenRouteChanges && instance.appContext.config.globalProperties.$route !== void 0) {
      watch(() => ({
        ...instance.proxy.$route
      }), () => {
        if (shouldHideWhenRouteChanges.value && indicator.value) {
          hide();
        }
      });
    }
    onMounted(() => {
      onChange(props[name]);
    });
    return {
      hide,
      show,
      toggle,
      hasUpdateHandler
    };
  };
  return {
    useModelToggle: useModelToggle2,
    useModelToggleProps: useModelToggleProps2,
    useModelToggleEmits: useModelToggleEmits2
  };
};
const {
  useModelToggleProps: useTooltipModelToggleProps,
  useModelToggleEmits: useTooltipModelToggleEmits,
  useModelToggle: useTooltipModelToggle
} = createModelToggleComposable("visible");
const useTooltipProps = buildProps({
  ...popperProps,
  ...useTooltipModelToggleProps,
  ...useTooltipContentProps,
  ...useTooltipTriggerProps,
  ...popperArrowProps,
  showArrow: {
    type: Boolean,
    default: true
  }
});
const tooltipEmits = [
  ...useTooltipModelToggleEmits,
  "before-show",
  "before-hide",
  "show",
  "hide",
  "open",
  "close"
];
const isTriggerType = (trigger2, type) => {
  if (isArray$1(trigger2)) {
    return trigger2.includes(type);
  }
  return trigger2 === type;
};
const whenTrigger = (trigger2, type, handler) => {
  return (e) => {
    isTriggerType(unref(trigger2), type) && handler(e);
  };
};
const __default__$4 = /* @__PURE__ */ defineComponent({
  name: "ElTooltipTrigger"
});
const _sfc_main$c = /* @__PURE__ */ defineComponent({
  ...__default__$4,
  props: useTooltipTriggerProps,
  setup(__props, { expose }) {
    const props = __props;
    const ns = useNamespace("tooltip");
    const { controlled, id, open, onOpen, onClose, onToggle } = inject(TOOLTIP_INJECTION_KEY, void 0);
    const triggerRef = /* @__PURE__ */ ref(null);
    const stopWhenControlledOrDisabled = () => {
      if (unref(controlled) || props.disabled) {
        return true;
      }
    };
    const trigger2 = /* @__PURE__ */ toRef(props, "trigger");
    const onMouseenter = composeEventHandlers(stopWhenControlledOrDisabled, whenTrigger(trigger2, "hover", (e) => {
      onOpen(e);
      if (props.focusOnTarget && e.target) {
        nextTick(() => {
          focusElement(e.target, { preventScroll: true });
        });
      }
    }));
    const onMouseleave = composeEventHandlers(stopWhenControlledOrDisabled, whenTrigger(trigger2, "hover", onClose));
    const onClick = composeEventHandlers(stopWhenControlledOrDisabled, whenTrigger(trigger2, "click", (e) => {
      if (e.button === 0) {
        onToggle(e);
      }
    }));
    const onFocus = composeEventHandlers(stopWhenControlledOrDisabled, whenTrigger(trigger2, "focus", onOpen));
    const onBlur = composeEventHandlers(stopWhenControlledOrDisabled, whenTrigger(trigger2, "focus", onClose));
    const onContextMenu = composeEventHandlers(stopWhenControlledOrDisabled, whenTrigger(trigger2, "contextmenu", (e) => {
      e.preventDefault();
      onToggle(e);
    }));
    const onKeydown = composeEventHandlers(stopWhenControlledOrDisabled, (e) => {
      const code = getEventCode(e);
      if (props.triggerKeys.includes(code)) {
        e.preventDefault();
        onToggle(e);
      }
    });
    expose({
      triggerRef
    });
    return (_ctx, _cache) => {
      return openBlock(), createBlock(unref(ElPopperTrigger), {
        id: unref(id),
        "virtual-ref": _ctx.virtualRef,
        open: unref(open),
        "virtual-triggering": _ctx.virtualTriggering,
        class: normalizeClass(unref(ns).e("trigger")),
        onBlur: unref(onBlur),
        onClick: unref(onClick),
        onContextmenu: unref(onContextMenu),
        onFocus: unref(onFocus),
        onMouseenter: unref(onMouseenter),
        onMouseleave: unref(onMouseleave),
        onKeydown: unref(onKeydown)
      }, {
        default: withCtx(() => [
          renderSlot(_ctx.$slots, "default")
        ]),
        _: 3
      }, 8, ["id", "virtual-ref", "open", "virtual-triggering", "class", "onBlur", "onClick", "onContextmenu", "onFocus", "onMouseenter", "onMouseleave", "onKeydown"]);
    };
  }
});
var ElTooltipTrigger = /* @__PURE__ */ _export_sfc$1(_sfc_main$c, [["__file", "trigger.vue"]]);
const _sfc_main$b = /* @__PURE__ */ defineComponent({
  __name: "teleport",
  props: teleportProps,
  setup(__props) {
    return (_ctx, _cache) => {
      return _ctx.disabled ? renderSlot(_ctx.$slots, "default", { key: 0 }) : (openBlock(), createBlock(Teleport$1, {
        key: 1,
        to: _ctx.to
      }, [
        renderSlot(_ctx.$slots, "default")
      ], 8, ["to"]));
    };
  }
});
var Teleport = /* @__PURE__ */ _export_sfc$1(_sfc_main$b, [["__file", "teleport.vue"]]);
const ElTeleport = withInstall(Teleport);
const usePopperContainerId = () => {
  const namespace = useGetDerivedNamespace();
  const idInjection = useIdInjection();
  const id = computed(() => {
    return `${namespace.value}-popper-container-${idInjection.prefix}`;
  });
  const selector = computed(() => `#${id.value}`);
  return {
    id,
    selector
  };
};
const createContainer = (id) => {
  const container = document.createElement("div");
  container.id = id;
  document.body.appendChild(container);
  return container;
};
const usePopperContainer = () => {
  const { id, selector } = usePopperContainerId();
  onBeforeMount(() => {
    if (!isClient)
      return;
    if (!document.body.querySelector(selector.value)) {
      createContainer(id.value);
    }
  });
  return {
    id,
    selector
  };
};
const castArray = (arr) => {
  if (!arr && arr !== 0)
    return [];
  return isArray$1(arr) ? arr : [arr];
};
const __default__$3 = /* @__PURE__ */ defineComponent({
  name: "ElTooltipContent",
  inheritAttrs: false
});
const _sfc_main$a = /* @__PURE__ */ defineComponent({
  ...__default__$3,
  props: useTooltipContentProps,
  setup(__props, { expose }) {
    const props = __props;
    const { selector } = usePopperContainerId();
    const ns = useNamespace("tooltip");
    const contentRef = /* @__PURE__ */ ref();
    const popperContentRef = computedEager(() => {
      var _a2;
      return (_a2 = contentRef.value) == null ? void 0 : _a2.popperContentRef;
    });
    let stopHandle;
    const {
      controlled,
      id,
      open,
      trigger: trigger2,
      onClose,
      onOpen,
      onShow,
      onHide,
      onBeforeShow,
      onBeforeHide
    } = inject(TOOLTIP_INJECTION_KEY, void 0);
    const transitionClass = computed(() => {
      return props.transition || `${ns.namespace.value}-fade-in-linear`;
    });
    const persistentRef = computed(() => {
      return props.persistent;
    });
    onBeforeUnmount(() => {
      stopHandle == null ? void 0 : stopHandle();
    });
    const shouldRender = computed(() => {
      return unref(persistentRef) ? true : unref(open);
    });
    const shouldShow = computed(() => {
      return props.disabled ? false : unref(open);
    });
    const appendTo = computed(() => {
      return props.appendTo || selector.value;
    });
    const contentStyle = computed(() => {
      var _a2;
      return (_a2 = props.style) != null ? _a2 : {};
    });
    const ariaHidden = /* @__PURE__ */ ref(true);
    const onTransitionLeave = () => {
      onHide();
      isFocusInsideContent() && focusElement(document.body, { preventScroll: true });
      ariaHidden.value = true;
    };
    const stopWhenControlled = () => {
      if (unref(controlled))
        return true;
    };
    const onContentEnter = composeEventHandlers(stopWhenControlled, () => {
      if (props.enterable && isTriggerType(unref(trigger2), "hover")) {
        onOpen();
      }
    });
    const onContentLeave = composeEventHandlers(stopWhenControlled, () => {
      if (isTriggerType(unref(trigger2), "hover")) {
        onClose();
      }
    });
    const onBeforeEnter = () => {
      var _a2, _b;
      (_b = (_a2 = contentRef.value) == null ? void 0 : _a2.updatePopper) == null ? void 0 : _b.call(_a2);
      onBeforeShow == null ? void 0 : onBeforeShow();
    };
    const onBeforeLeave = () => {
      onBeforeHide == null ? void 0 : onBeforeHide();
    };
    const onAfterShow = () => {
      onShow();
    };
    const onBlur = () => {
      if (!props.virtualTriggering) {
        onClose();
      }
    };
    const isFocusInsideContent = (event) => {
      var _a2;
      const popperContent = (_a2 = contentRef.value) == null ? void 0 : _a2.popperContentRef;
      const activeElement = (event == null ? void 0 : event.relatedTarget) || document.activeElement;
      return popperContent == null ? void 0 : popperContent.contains(activeElement);
    };
    watch(() => unref(open), (val) => {
      if (!val) {
        stopHandle == null ? void 0 : stopHandle();
      } else {
        ariaHidden.value = false;
        stopHandle = onClickOutside(popperContentRef, () => {
          if (unref(controlled))
            return;
          const needClose = castArray(unref(trigger2)).every((item) => {
            return item !== "hover" && item !== "focus";
          });
          if (needClose) {
            onClose();
          }
        }, { detectIframe: true });
      }
    }, {
      flush: "post"
    });
    watch(() => props.content, () => {
      var _a2, _b;
      (_b = (_a2 = contentRef.value) == null ? void 0 : _a2.updatePopper) == null ? void 0 : _b.call(_a2);
    });
    expose({
      contentRef,
      isFocusInsideContent
    });
    return (_ctx, _cache) => {
      return openBlock(), createBlock(unref(ElTeleport), {
        disabled: !_ctx.teleported,
        to: unref(appendTo)
      }, {
        default: withCtx(() => [
          unref(shouldRender) || !ariaHidden.value ? (openBlock(), createBlock(Transition, {
            key: 0,
            name: unref(transitionClass),
            appear: !unref(persistentRef),
            onAfterLeave: onTransitionLeave,
            onBeforeEnter,
            onAfterEnter: onAfterShow,
            onBeforeLeave,
            persisted: ""
          }, {
            default: withCtx(() => [
              withDirectives(createVNode(unref(ElPopperContent), mergeProps({
                id: unref(id),
                ref_key: "contentRef",
                ref: contentRef
              }, _ctx.$attrs, {
                "aria-label": _ctx.ariaLabel,
                "aria-hidden": ariaHidden.value,
                "boundaries-padding": _ctx.boundariesPadding,
                "fallback-placements": _ctx.fallbackPlacements,
                "gpu-acceleration": _ctx.gpuAcceleration,
                offset: _ctx.offset,
                placement: _ctx.placement,
                "popper-options": _ctx.popperOptions,
                "arrow-offset": _ctx.arrowOffset,
                strategy: _ctx.strategy,
                effect: _ctx.effect,
                enterable: _ctx.enterable,
                pure: _ctx.pure,
                "popper-class": _ctx.popperClass,
                "popper-style": [_ctx.popperStyle, unref(contentStyle)],
                "reference-el": _ctx.referenceEl,
                "trigger-target-el": _ctx.triggerTargetEl,
                visible: unref(shouldShow),
                "z-index": _ctx.zIndex,
                loop: _ctx.loop,
                onMouseenter: unref(onContentEnter),
                onMouseleave: unref(onContentLeave),
                onBlur,
                onClose: unref(onClose)
              }), {
                default: withCtx(() => [
                  renderSlot(_ctx.$slots, "default")
                ]),
                _: 3
              }, 16, ["id", "aria-label", "aria-hidden", "boundaries-padding", "fallback-placements", "gpu-acceleration", "offset", "placement", "popper-options", "arrow-offset", "strategy", "effect", "enterable", "pure", "popper-class", "popper-style", "reference-el", "trigger-target-el", "visible", "z-index", "loop", "onMouseenter", "onMouseleave", "onClose"]), [
                [vShow, unref(shouldShow)]
              ])
            ]),
            _: 3
          }, 8, ["name", "appear"])) : createCommentVNode("v-if", true)
        ]),
        _: 3
      }, 8, ["disabled", "to"]);
    };
  }
});
var ElTooltipContent = /* @__PURE__ */ _export_sfc$1(_sfc_main$a, [["__file", "content.vue"]]);
const __default__$2 = /* @__PURE__ */ defineComponent({
  name: "ElTooltip"
});
const _sfc_main$9 = /* @__PURE__ */ defineComponent({
  ...__default__$2,
  props: useTooltipProps,
  emits: tooltipEmits,
  setup(__props, { expose, emit: emit2 }) {
    const props = __props;
    usePopperContainer();
    const ns = useNamespace("tooltip");
    const id = useId();
    const popperRef = /* @__PURE__ */ ref();
    const contentRef = /* @__PURE__ */ ref();
    const updatePopper = () => {
      var _a2;
      const popperComponent = unref(popperRef);
      if (popperComponent) {
        (_a2 = popperComponent.popperInstanceRef) == null ? void 0 : _a2.update();
      }
    };
    const open = /* @__PURE__ */ ref(false);
    const toggleReason = /* @__PURE__ */ ref();
    const { show, hide, hasUpdateHandler } = useTooltipModelToggle({
      indicator: open,
      toggleReason
    });
    const { onOpen, onClose } = useDelayedToggle({
      showAfter: /* @__PURE__ */ toRef(props, "showAfter"),
      hideAfter: /* @__PURE__ */ toRef(props, "hideAfter"),
      autoClose: /* @__PURE__ */ toRef(props, "autoClose"),
      open: show,
      close: hide
    });
    const controlled = computed(() => isBoolean(props.visible) && !hasUpdateHandler.value);
    const kls = computed(() => {
      return [ns.b(), props.popperClass];
    });
    provide(TOOLTIP_INJECTION_KEY, {
      controlled,
      id,
      open: /* @__PURE__ */ readonly(open),
      trigger: /* @__PURE__ */ toRef(props, "trigger"),
      onOpen,
      onClose,
      onToggle: (event) => {
        if (unref(open)) {
          onClose(event);
        } else {
          onOpen(event);
        }
      },
      onShow: () => {
        emit2("show", toggleReason.value);
      },
      onHide: () => {
        emit2("hide", toggleReason.value);
      },
      onBeforeShow: () => {
        emit2("before-show", toggleReason.value);
      },
      onBeforeHide: () => {
        emit2("before-hide", toggleReason.value);
      },
      updatePopper
    });
    watch(() => props.disabled, (disabled) => {
      if (disabled && open.value) {
        open.value = false;
      }
    });
    const isFocusInsideContent = (event) => {
      var _a2;
      return (_a2 = contentRef.value) == null ? void 0 : _a2.isFocusInsideContent(event);
    };
    onDeactivated(() => open.value && hide());
    expose({
      popperRef,
      contentRef,
      isFocusInsideContent,
      updatePopper,
      onOpen,
      onClose,
      hide
    });
    return (_ctx, _cache) => {
      return openBlock(), createBlock(unref(ElPopper), {
        ref_key: "popperRef",
        ref: popperRef,
        role: _ctx.role
      }, {
        default: withCtx(() => [
          createVNode(ElTooltipTrigger, {
            disabled: _ctx.disabled,
            trigger: _ctx.trigger,
            "trigger-keys": _ctx.triggerKeys,
            "virtual-ref": _ctx.virtualRef,
            "virtual-triggering": _ctx.virtualTriggering,
            "focus-on-target": _ctx.focusOnTarget
          }, {
            default: withCtx(() => [
              _ctx.$slots.default ? renderSlot(_ctx.$slots, "default", { key: 0 }) : createCommentVNode("v-if", true)
            ]),
            _: 3
          }, 8, ["disabled", "trigger", "trigger-keys", "virtual-ref", "virtual-triggering", "focus-on-target"]),
          createVNode(ElTooltipContent, {
            ref_key: "contentRef",
            ref: contentRef,
            "aria-label": _ctx.ariaLabel,
            "boundaries-padding": _ctx.boundariesPadding,
            content: _ctx.content,
            disabled: _ctx.disabled,
            effect: _ctx.effect,
            enterable: _ctx.enterable,
            "fallback-placements": _ctx.fallbackPlacements,
            "hide-after": _ctx.hideAfter,
            "gpu-acceleration": _ctx.gpuAcceleration,
            offset: _ctx.offset,
            persistent: _ctx.persistent,
            "popper-class": unref(kls),
            "popper-style": _ctx.popperStyle,
            placement: _ctx.placement,
            "popper-options": _ctx.popperOptions,
            "arrow-offset": _ctx.arrowOffset,
            pure: _ctx.pure,
            "raw-content": _ctx.rawContent,
            "reference-el": _ctx.referenceEl,
            "trigger-target-el": _ctx.triggerTargetEl,
            "show-after": _ctx.showAfter,
            strategy: _ctx.strategy,
            teleported: _ctx.teleported,
            transition: _ctx.transition,
            "virtual-triggering": _ctx.virtualTriggering,
            "z-index": _ctx.zIndex,
            "append-to": _ctx.appendTo,
            loop: _ctx.loop
          }, {
            default: withCtx(() => [
              renderSlot(_ctx.$slots, "content", {}, () => [
                _ctx.rawContent ? (openBlock(), createElementBlock("span", {
                  key: 0,
                  innerHTML: _ctx.content
                }, null, 8, ["innerHTML"])) : (openBlock(), createElementBlock("span", { key: 1 }, toDisplayString(_ctx.content), 1))
              ]),
              _ctx.showArrow ? (openBlock(), createBlock(unref(ElPopperArrow), { key: 0 })) : createCommentVNode("v-if", true)
            ]),
            _: 3
          }, 8, ["aria-label", "boundaries-padding", "content", "disabled", "effect", "enterable", "fallback-placements", "hide-after", "gpu-acceleration", "offset", "persistent", "popper-class", "popper-style", "placement", "popper-options", "arrow-offset", "pure", "raw-content", "reference-el", "trigger-target-el", "show-after", "strategy", "teleported", "transition", "virtual-triggering", "z-index", "append-to", "loop"])
        ]),
        _: 3
      }, 8, ["role"]);
    };
  }
});
var Tooltip = /* @__PURE__ */ _export_sfc$1(_sfc_main$9, [["__file", "tooltip.vue"]]);
const ElTooltip = withInstall(Tooltip);
const GAP = 4;
const BAR_MAP = {
  vertical: {
    offset: "offsetHeight",
    scroll: "scrollTop",
    scrollSize: "scrollHeight",
    size: "height",
    key: "vertical",
    axis: "Y",
    client: "clientY",
    direction: "top"
  },
  horizontal: {
    offset: "offsetWidth",
    scroll: "scrollLeft",
    scrollSize: "scrollWidth",
    size: "width",
    key: "horizontal",
    axis: "X",
    client: "clientX",
    direction: "left"
  }
};
const renderThumbStyle = ({
  move,
  size,
  bar
}) => ({
  [bar.size]: size,
  transform: `translate${bar.axis}(${move}%)`
});
const scrollbarContextKey = /* @__PURE__ */ Symbol("scrollbarContextKey");
const thumbProps = buildProps({
  vertical: Boolean,
  size: String,
  move: Number,
  ratio: {
    type: Number,
    required: true
  },
  always: Boolean
});
const COMPONENT_NAME$3 = "Thumb";
const _sfc_main$8 = /* @__PURE__ */ defineComponent({
  __name: "thumb",
  props: thumbProps,
  setup(__props) {
    const props = __props;
    const scrollbar = inject(scrollbarContextKey);
    const ns = useNamespace("scrollbar");
    if (!scrollbar)
      throwError(COMPONENT_NAME$3, "can not inject scrollbar context");
    const instance = /* @__PURE__ */ ref();
    const thumb = /* @__PURE__ */ ref();
    const thumbState = /* @__PURE__ */ ref({});
    const visible = /* @__PURE__ */ ref(false);
    let cursorDown = false;
    let cursorLeave = false;
    let baseScrollHeight = 0;
    let baseScrollWidth = 0;
    let originalOnSelectStart = isClient ? document.onselectstart : null;
    const bar = computed(() => BAR_MAP[props.vertical ? "vertical" : "horizontal"]);
    const thumbStyle = computed(() => renderThumbStyle({
      size: props.size,
      move: props.move,
      bar: bar.value
    }));
    const offsetRatio = computed(() => instance.value[bar.value.offset] ** 2 / scrollbar.wrapElement[bar.value.scrollSize] / props.ratio / thumb.value[bar.value.offset]);
    const clickThumbHandler = (e) => {
      var _a2;
      e.stopPropagation();
      if (e.ctrlKey || [1, 2].includes(e.button))
        return;
      (_a2 = window.getSelection()) == null ? void 0 : _a2.removeAllRanges();
      startDrag(e);
      const el = e.currentTarget;
      if (!el)
        return;
      thumbState.value[bar.value.axis] = el[bar.value.offset] - (e[bar.value.client] - el.getBoundingClientRect()[bar.value.direction]);
    };
    const clickTrackHandler = (e) => {
      if (!thumb.value || !instance.value || !scrollbar.wrapElement)
        return;
      const offset = Math.abs(e.target.getBoundingClientRect()[bar.value.direction] - e[bar.value.client]);
      const thumbHalf = thumb.value[bar.value.offset] / 2;
      const thumbPositionPercentage = (offset - thumbHalf) * 100 * offsetRatio.value / instance.value[bar.value.offset];
      scrollbar.wrapElement[bar.value.scroll] = thumbPositionPercentage * scrollbar.wrapElement[bar.value.scrollSize] / 100;
    };
    const startDrag = (e) => {
      e.stopImmediatePropagation();
      cursorDown = true;
      baseScrollHeight = scrollbar.wrapElement.scrollHeight;
      baseScrollWidth = scrollbar.wrapElement.scrollWidth;
      document.addEventListener("mousemove", mouseMoveDocumentHandler);
      document.addEventListener("mouseup", mouseUpDocumentHandler);
      originalOnSelectStart = document.onselectstart;
      document.onselectstart = () => false;
    };
    const mouseMoveDocumentHandler = (e) => {
      if (!instance.value || !thumb.value)
        return;
      if (cursorDown === false)
        return;
      const prevPage = thumbState.value[bar.value.axis];
      if (!prevPage)
        return;
      const offset = (instance.value.getBoundingClientRect()[bar.value.direction] - e[bar.value.client]) * -1;
      const thumbClickPosition = thumb.value[bar.value.offset] - prevPage;
      const thumbPositionPercentage = (offset - thumbClickPosition) * 100 * offsetRatio.value / instance.value[bar.value.offset];
      if (bar.value.scroll === "scrollLeft") {
        scrollbar.wrapElement[bar.value.scroll] = thumbPositionPercentage * baseScrollWidth / 100;
      } else {
        scrollbar.wrapElement[bar.value.scroll] = thumbPositionPercentage * baseScrollHeight / 100;
      }
    };
    const mouseUpDocumentHandler = () => {
      cursorDown = false;
      thumbState.value[bar.value.axis] = 0;
      document.removeEventListener("mousemove", mouseMoveDocumentHandler);
      document.removeEventListener("mouseup", mouseUpDocumentHandler);
      restoreOnselectstart();
      if (cursorLeave)
        visible.value = false;
    };
    const mouseMoveScrollbarHandler = () => {
      cursorLeave = false;
      visible.value = !!props.size;
    };
    const mouseLeaveScrollbarHandler = () => {
      cursorLeave = true;
      visible.value = cursorDown;
    };
    onBeforeUnmount(() => {
      restoreOnselectstart();
      document.removeEventListener("mouseup", mouseUpDocumentHandler);
    });
    const restoreOnselectstart = () => {
      if (document.onselectstart !== originalOnSelectStart)
        document.onselectstart = originalOnSelectStart;
    };
    useEventListener(/* @__PURE__ */ toRef(scrollbar, "scrollbarElement"), "mousemove", mouseMoveScrollbarHandler);
    useEventListener(/* @__PURE__ */ toRef(scrollbar, "scrollbarElement"), "mouseleave", mouseLeaveScrollbarHandler);
    return (_ctx, _cache) => {
      return openBlock(), createBlock(Transition, {
        name: unref(ns).b("fade"),
        persisted: ""
      }, {
        default: withCtx(() => [
          withDirectives(createBaseVNode("div", {
            ref_key: "instance",
            ref: instance,
            class: normalizeClass([unref(ns).e("bar"), unref(ns).is(unref(bar).key)]),
            onMousedown: clickTrackHandler,
            onClick: withModifiers(() => {
            }, ["stop"])
          }, [
            createBaseVNode("div", {
              ref_key: "thumb",
              ref: thumb,
              class: normalizeClass(unref(ns).e("thumb")),
              style: normalizeStyle(unref(thumbStyle)),
              onMousedown: clickThumbHandler
            }, null, 38)
          ], 42, ["onClick"]), [
            [vShow, _ctx.always || visible.value]
          ])
        ]),
        _: 1
      }, 8, ["name"]);
    };
  }
});
var Thumb = /* @__PURE__ */ _export_sfc$1(_sfc_main$8, [["__file", "thumb.vue"]]);
const barProps = buildProps({
  always: {
    type: Boolean,
    default: true
  },
  minSize: {
    type: Number,
    required: true
  }
});
const _sfc_main$7 = /* @__PURE__ */ defineComponent({
  __name: "bar",
  props: barProps,
  setup(__props, { expose }) {
    const props = __props;
    const scrollbar = inject(scrollbarContextKey);
    const moveX = /* @__PURE__ */ ref(0);
    const moveY = /* @__PURE__ */ ref(0);
    const sizeWidth = /* @__PURE__ */ ref("");
    const sizeHeight = /* @__PURE__ */ ref("");
    const ratioY = /* @__PURE__ */ ref(1);
    const ratioX = /* @__PURE__ */ ref(1);
    const handleScroll = (wrap) => {
      if (wrap) {
        const offsetHeight = wrap.offsetHeight - GAP;
        const offsetWidth = wrap.offsetWidth - GAP;
        moveY.value = wrap.scrollTop * 100 / offsetHeight * ratioY.value;
        moveX.value = wrap.scrollLeft * 100 / offsetWidth * ratioX.value;
      }
    };
    const update = () => {
      const wrap = scrollbar == null ? void 0 : scrollbar.wrapElement;
      if (!wrap)
        return;
      const offsetHeight = wrap.offsetHeight - GAP;
      const offsetWidth = wrap.offsetWidth - GAP;
      const originalHeight = offsetHeight ** 2 / wrap.scrollHeight;
      const originalWidth = offsetWidth ** 2 / wrap.scrollWidth;
      const height = Math.max(originalHeight, props.minSize);
      const width = Math.max(originalWidth, props.minSize);
      ratioY.value = originalHeight / (offsetHeight - originalHeight) / (height / (offsetHeight - height));
      ratioX.value = originalWidth / (offsetWidth - originalWidth) / (width / (offsetWidth - width));
      sizeHeight.value = height + GAP < offsetHeight ? `${height}px` : "";
      sizeWidth.value = width + GAP < offsetWidth ? `${width}px` : "";
    };
    expose({
      handleScroll,
      update
    });
    return (_ctx, _cache) => {
      return openBlock(), createElementBlock(Fragment, null, [
        createVNode(Thumb, {
          move: moveX.value,
          ratio: ratioX.value,
          size: sizeWidth.value,
          always: _ctx.always
        }, null, 8, ["move", "ratio", "size", "always"]),
        createVNode(Thumb, {
          move: moveY.value,
          ratio: ratioY.value,
          size: sizeHeight.value,
          vertical: "",
          always: _ctx.always
        }, null, 8, ["move", "ratio", "size", "always"])
      ], 64);
    };
  }
});
var Bar = /* @__PURE__ */ _export_sfc$1(_sfc_main$7, [["__file", "bar.vue"]]);
const scrollbarProps = buildProps({
  distance: {
    type: Number,
    default: 0
  },
  height: {
    type: [String, Number],
    default: ""
  },
  maxHeight: {
    type: [String, Number],
    default: ""
  },
  native: Boolean,
  wrapStyle: {
    type: definePropType([String, Object, Array]),
    default: ""
  },
  wrapClass: {
    type: [String, Array],
    default: ""
  },
  viewClass: {
    type: [String, Array],
    default: ""
  },
  viewStyle: {
    type: [String, Array, Object],
    default: ""
  },
  noresize: Boolean,
  tag: {
    type: String,
    default: "div"
  },
  always: Boolean,
  minSize: {
    type: Number,
    default: 20
  },
  tabindex: {
    type: [String, Number],
    default: void 0
  },
  id: String,
  role: String,
  ...useAriaProps(["ariaLabel", "ariaOrientation"])
});
const scrollbarEmits = {
  "end-reached": (direction) => ["left", "right", "top", "bottom"].includes(direction),
  scroll: ({
    scrollTop,
    scrollLeft
  }) => [scrollTop, scrollLeft].every(isNumber)
};
const COMPONENT_NAME$2 = "ElScrollbar";
const __default__$1 = /* @__PURE__ */ defineComponent({
  name: COMPONENT_NAME$2
});
const _sfc_main$6 = /* @__PURE__ */ defineComponent({
  ...__default__$1,
  props: scrollbarProps,
  emits: scrollbarEmits,
  setup(__props, { expose, emit: emit2 }) {
    const props = __props;
    const ns = useNamespace("scrollbar");
    let stopResizeObserver = void 0;
    let stopWrapResizeObserver = void 0;
    let stopResizeListener = void 0;
    let wrapScrollTop = 0;
    let wrapScrollLeft = 0;
    let direction = "";
    const distanceScrollState = {
      bottom: false,
      top: false,
      right: false,
      left: false
    };
    const scrollbarRef = /* @__PURE__ */ ref();
    const wrapRef = /* @__PURE__ */ ref();
    const resizeRef = /* @__PURE__ */ ref();
    const barRef = /* @__PURE__ */ ref();
    const wrapStyle = computed(() => {
      const style = {};
      const height = addUnit(props.height);
      const maxHeight = addUnit(props.maxHeight);
      if (height)
        style.height = height;
      if (maxHeight)
        style.maxHeight = maxHeight;
      return [props.wrapStyle, style];
    });
    const wrapKls = computed(() => {
      return [
        props.wrapClass,
        ns.e("wrap"),
        { [ns.em("wrap", "hidden-default")]: !props.native }
      ];
    });
    const resizeKls = computed(() => {
      return [ns.e("view"), props.viewClass];
    });
    const shouldSkipDirection = (direction2) => {
      var _a2;
      return (_a2 = distanceScrollState[direction2]) != null ? _a2 : false;
    };
    const DIRECTION_PAIRS = {
      top: "bottom",
      bottom: "top",
      left: "right",
      right: "left"
    };
    const updateTriggerStatus = (arrivedStates) => {
      const oppositeDirection = DIRECTION_PAIRS[direction];
      if (!oppositeDirection)
        return;
      const arrived = arrivedStates[direction];
      const oppositeArrived = arrivedStates[oppositeDirection];
      if (arrived && !distanceScrollState[direction]) {
        distanceScrollState[direction] = true;
      }
      if (!oppositeArrived && distanceScrollState[oppositeDirection]) {
        distanceScrollState[oppositeDirection] = false;
      }
    };
    const handleScroll = () => {
      var _a2;
      if (wrapRef.value) {
        (_a2 = barRef.value) == null ? void 0 : _a2.handleScroll(wrapRef.value);
        const prevTop = wrapScrollTop;
        const prevLeft = wrapScrollLeft;
        wrapScrollTop = wrapRef.value.scrollTop;
        wrapScrollLeft = wrapRef.value.scrollLeft;
        const arrivedStates = {
          bottom: wrapScrollTop + wrapRef.value.clientHeight >= wrapRef.value.scrollHeight - props.distance,
          top: wrapScrollTop <= props.distance && prevTop !== 0,
          right: wrapScrollLeft + wrapRef.value.clientWidth >= wrapRef.value.scrollWidth - props.distance && prevLeft !== wrapScrollLeft,
          left: wrapScrollLeft <= props.distance && prevLeft !== 0
        };
        emit2("scroll", {
          scrollTop: wrapScrollTop,
          scrollLeft: wrapScrollLeft
        });
        if (prevTop !== wrapScrollTop) {
          direction = wrapScrollTop > prevTop ? "bottom" : "top";
        }
        if (prevLeft !== wrapScrollLeft) {
          direction = wrapScrollLeft > prevLeft ? "right" : "left";
        }
        if (props.distance > 0) {
          if (shouldSkipDirection(direction)) {
            return;
          }
          updateTriggerStatus(arrivedStates);
        }
        if (arrivedStates[direction])
          emit2("end-reached", direction);
      }
    };
    function scrollTo(arg1, arg2) {
      if (isObject$1(arg1)) {
        wrapRef.value.scrollTo(arg1);
      } else if (isNumber(arg1) && isNumber(arg2)) {
        wrapRef.value.scrollTo(arg1, arg2);
      }
    }
    const setScrollTop = (value) => {
      if (!isNumber(value)) {
        return;
      }
      wrapRef.value.scrollTop = value;
    };
    const setScrollLeft = (value) => {
      if (!isNumber(value)) {
        return;
      }
      wrapRef.value.scrollLeft = value;
    };
    const update = () => {
      var _a2;
      (_a2 = barRef.value) == null ? void 0 : _a2.update();
      distanceScrollState[direction] = false;
    };
    watch(() => props.noresize, (noresize) => {
      if (noresize) {
        stopResizeObserver == null ? void 0 : stopResizeObserver();
        stopWrapResizeObserver == null ? void 0 : stopWrapResizeObserver();
        stopResizeListener == null ? void 0 : stopResizeListener();
      } else {
        ({ stop: stopResizeObserver } = useResizeObserver(resizeRef, update));
        ({ stop: stopWrapResizeObserver } = useResizeObserver(wrapRef, update));
        stopResizeListener = useEventListener("resize", update);
      }
    }, { immediate: true });
    watch(() => [props.maxHeight, props.height], () => {
      if (!props.native)
        nextTick(() => {
          var _a2;
          update();
          if (wrapRef.value) {
            (_a2 = barRef.value) == null ? void 0 : _a2.handleScroll(wrapRef.value);
          }
        });
    });
    provide(scrollbarContextKey, /* @__PURE__ */ reactive({
      scrollbarElement: scrollbarRef,
      wrapElement: wrapRef
    }));
    onActivated(() => {
      if (wrapRef.value) {
        wrapRef.value.scrollTop = wrapScrollTop;
        wrapRef.value.scrollLeft = wrapScrollLeft;
      }
    });
    onMounted(() => {
      if (!props.native)
        nextTick(() => {
          update();
        });
    });
    onUpdated(() => update());
    expose({
      wrapRef,
      update,
      scrollTo,
      setScrollTop,
      setScrollLeft,
      handleScroll
    });
    return (_ctx, _cache) => {
      return openBlock(), createElementBlock("div", {
        ref_key: "scrollbarRef",
        ref: scrollbarRef,
        class: normalizeClass(unref(ns).b())
      }, [
        createBaseVNode("div", {
          ref_key: "wrapRef",
          ref: wrapRef,
          class: normalizeClass(unref(wrapKls)),
          style: normalizeStyle(unref(wrapStyle)),
          tabindex: _ctx.tabindex,
          onScroll: handleScroll
        }, [
          (openBlock(), createBlock(resolveDynamicComponent(_ctx.tag), {
            id: _ctx.id,
            ref_key: "resizeRef",
            ref: resizeRef,
            class: normalizeClass(unref(resizeKls)),
            style: normalizeStyle(_ctx.viewStyle),
            role: _ctx.role,
            "aria-label": _ctx.ariaLabel,
            "aria-orientation": _ctx.ariaOrientation
          }, {
            default: withCtx(() => [
              renderSlot(_ctx.$slots, "default")
            ]),
            _: 3
          }, 8, ["id", "class", "style", "role", "aria-label", "aria-orientation"]))
        ], 46, ["tabindex"]),
        !_ctx.native ? (openBlock(), createBlock(Bar, {
          key: 0,
          ref_key: "barRef",
          ref: barRef,
          always: _ctx.always,
          "min-size": _ctx.minSize
        }, null, 8, ["always", "min-size"])) : createCommentVNode("v-if", true)
      ], 2);
    };
  }
});
var Scrollbar = /* @__PURE__ */ _export_sfc$1(_sfc_main$6, [["__file", "scrollbar.vue"]]);
const ElScrollbar = withInstall(Scrollbar);
const tagProps = buildProps({
  type: {
    type: String,
    values: ["primary", "success", "info", "warning", "danger"],
    default: "primary"
  },
  closable: Boolean,
  disableTransitions: Boolean,
  hit: Boolean,
  color: String,
  size: {
    type: String,
    values: componentSizes
  },
  effect: {
    type: String,
    values: ["dark", "light", "plain"],
    default: "light"
  },
  round: Boolean
});
const tagEmits = {
  close: (evt) => evt instanceof MouseEvent,
  click: (evt) => evt instanceof MouseEvent
};
const __default__ = /* @__PURE__ */ defineComponent({
  name: "ElTag"
});
const _sfc_main$5 = /* @__PURE__ */ defineComponent({
  ...__default__,
  props: tagProps,
  emits: tagEmits,
  setup(__props, { emit: emit2 }) {
    const props = __props;
    const tagSize = useFormSize();
    const ns = useNamespace("tag");
    const containerKls = computed(() => {
      const { type, hit, effect, closable, round } = props;
      return [
        ns.b(),
        ns.is("closable", closable),
        ns.m(type || "primary"),
        ns.m(tagSize.value),
        ns.m(effect),
        ns.is("hit", hit),
        ns.is("round", round)
      ];
    });
    const handleClose = (event) => {
      emit2("close", event);
    };
    const handleClick = (event) => {
      emit2("click", event);
    };
    const handleVNodeMounted = (vnode) => {
      var _a2, _b, _c;
      if ((_c = (_b = (_a2 = vnode == null ? void 0 : vnode.component) == null ? void 0 : _a2.subTree) == null ? void 0 : _b.component) == null ? void 0 : _c.bum) {
        vnode.component.subTree.component.bum = null;
      }
    };
    return (_ctx, _cache) => {
      return _ctx.disableTransitions ? (openBlock(), createElementBlock("span", {
        key: 0,
        class: normalizeClass(unref(containerKls)),
        style: normalizeStyle({ backgroundColor: _ctx.color }),
        onClick: handleClick
      }, [
        createBaseVNode("span", {
          class: normalizeClass(unref(ns).e("content"))
        }, [
          renderSlot(_ctx.$slots, "default")
        ], 2),
        _ctx.closable ? (openBlock(), createBlock(unref(ElIcon), {
          key: 0,
          class: normalizeClass(unref(ns).e("close")),
          onClick: withModifiers(handleClose, ["stop"])
        }, {
          default: withCtx(() => [
            createVNode(unref(close_default))
          ]),
          _: 1
        }, 8, ["class", "onClick"])) : createCommentVNode("v-if", true)
      ], 6)) : (openBlock(), createBlock(Transition, {
        key: 1,
        name: `${unref(ns).namespace.value}-zoom-in-center`,
        appear: "",
        onVnodeMounted: handleVNodeMounted
      }, {
        default: withCtx(() => [
          createBaseVNode("span", {
            class: normalizeClass(unref(containerKls)),
            style: normalizeStyle({ backgroundColor: _ctx.color }),
            onClick: handleClick
          }, [
            createBaseVNode("span", {
              class: normalizeClass(unref(ns).e("content"))
            }, [
              renderSlot(_ctx.$slots, "default")
            ], 2),
            _ctx.closable ? (openBlock(), createBlock(unref(ElIcon), {
              key: 0,
              class: normalizeClass(unref(ns).e("close")),
              onClick: withModifiers(handleClose, ["stop"])
            }, {
              default: withCtx(() => [
                createVNode(unref(close_default))
              ]),
              _: 1
            }, 8, ["class", "onClick"])) : createCommentVNode("v-if", true)
          ], 6)
        ]),
        _: 3
      }, 8, ["name"]));
    };
  }
});
var Tag = /* @__PURE__ */ _export_sfc$1(_sfc_main$5, [["__file", "tag.vue"]]);
const ElTag = withInstall(Tag);
const defaultProps = {
  label: "label",
  value: "value",
  disabled: "disabled",
  options: "options"
};
function useProps(props) {
  const aliasProps = /* @__PURE__ */ ref({ ...defaultProps, ...props.props });
  let cache = { ...props.props };
  watch(() => props.props, (val) => {
    if (!isEqual(val, cache)) {
      aliasProps.value = { ...defaultProps, ...val };
      cache = { ...val };
    }
  }, { deep: true });
  const getLabel = (option) => get(option, aliasProps.value.label);
  const getValue2 = (option) => get(option, aliasProps.value.value);
  const getDisabled = (option) => get(option, aliasProps.value.disabled);
  const getOptions = (option) => get(option, aliasProps.value.options);
  return {
    aliasProps,
    getLabel,
    getValue: getValue2,
    getDisabled,
    getOptions
  };
}
const selectGroupKey = /* @__PURE__ */ Symbol("ElSelectGroup");
const selectKey = /* @__PURE__ */ Symbol("ElSelect");
const COMPONENT_NAME$1 = "ElOption";
const optionProps = buildProps({
  value: {
    type: [String, Number, Boolean, Object],
    required: true
  },
  label: {
    type: [String, Number]
  },
  created: Boolean,
  disabled: Boolean
});
const escapeStringRegexp = (string = "") => string.replace(/[|\\{}()[\]^$+*?.]/g, "\\$&").replace(/-/g, "\\x2d");
function useOption(props, states) {
  const select = inject(selectKey);
  if (!select) {
    throwError(COMPONENT_NAME$1, "usage: <el-select><el-option /></el-select/>");
  }
  const selectGroup = inject(selectGroupKey, { disabled: false });
  const itemSelected = computed(() => {
    return contains(castArray$1(select.props.modelValue), props.value);
  });
  const limitReached = computed(() => {
    var _a2;
    if (select.props.multiple) {
      const modelValue = castArray$1((_a2 = select.props.modelValue) != null ? _a2 : []);
      return !itemSelected.value && modelValue.length >= select.props.multipleLimit && select.props.multipleLimit > 0;
    } else {
      return false;
    }
  });
  const currentLabel = computed(() => {
    var _a2;
    return (_a2 = props.label) != null ? _a2 : isObject$1(props.value) ? "" : props.value;
  });
  const currentValue = computed(() => {
    return props.value || props.label || "";
  });
  const isDisabled = computed(() => {
    return props.disabled || states.groupDisabled || limitReached.value;
  });
  const instance = getCurrentInstance();
  const contains = (arr = [], target) => {
    if (!isObject$1(props.value)) {
      return arr && arr.includes(target);
    } else {
      const valueKey = select.props.valueKey;
      return arr && arr.some((item) => {
        return /* @__PURE__ */ toRaw(get(item, valueKey)) === get(target, valueKey);
      });
    }
  };
  const hoverItem = () => {
    if (!isDisabled.value) {
      select.states.hoveringIndex = select.optionsArray.indexOf(instance.proxy);
    }
  };
  const updateOption = (query) => {
    const regexp = new RegExp(escapeStringRegexp(query), "i");
    states.visible = regexp.test(String(currentLabel.value)) || props.created;
  };
  watch(() => currentLabel.value, () => {
    if (!props.created && !select.props.remote)
      select.setSelected();
  });
  watch(() => props.value, (val, oldVal) => {
    const { remote, valueKey } = select.props;
    const shouldUpdate = remote ? val !== oldVal : !isEqual(val, oldVal);
    if (shouldUpdate) {
      select.onOptionDestroy(oldVal, instance.proxy);
      select.onOptionCreate(instance.proxy);
    }
    if (!props.created && !remote) {
      if (valueKey && isObject$1(val) && isObject$1(oldVal) && val[valueKey] === oldVal[valueKey]) {
        return;
      }
      select.setSelected();
    }
  });
  watch(() => selectGroup.disabled, () => {
    states.groupDisabled = selectGroup.disabled;
  }, { immediate: true });
  return {
    select,
    currentLabel,
    currentValue,
    itemSelected,
    isDisabled,
    hoverItem,
    updateOption
  };
}
const _sfc_main$4 = /* @__PURE__ */ defineComponent({
  name: COMPONENT_NAME$1,
  componentName: COMPONENT_NAME$1,
  props: optionProps,
  setup(props) {
    const ns = useNamespace("select");
    const id = useId();
    const containerKls = computed(() => [
      ns.be("dropdown", "item"),
      ns.is("disabled", unref(isDisabled)),
      ns.is("selected", unref(itemSelected)),
      ns.is("hovering", unref(hover))
    ]);
    const states = /* @__PURE__ */ reactive({
      index: -1,
      groupDisabled: false,
      visible: true,
      hover: false
    });
    const {
      currentLabel,
      itemSelected,
      isDisabled,
      select,
      hoverItem,
      updateOption
    } = useOption(props, states);
    const { visible, hover } = /* @__PURE__ */ toRefs(states);
    const vm = getCurrentInstance().proxy;
    select.onOptionCreate(vm);
    onBeforeUnmount(() => {
      const key = vm.value;
      nextTick(() => {
        const { selected: selectedOptions } = select.states;
        const doesSelected = selectedOptions.some((item) => {
          return item.value === vm.value;
        });
        if (select.states.cachedOptions.get(key) === vm && !doesSelected) {
          select.states.cachedOptions.delete(key);
        }
      });
      select.onOptionDestroy(key, vm);
    });
    function selectOptionClick() {
      if (!isDisabled.value) {
        select.handleOptionSelect(vm);
      }
    }
    return {
      ns,
      id,
      containerKls,
      currentLabel,
      itemSelected,
      isDisabled,
      select,
      visible,
      hover,
      states,
      hoverItem,
      updateOption,
      selectOptionClick
    };
  }
});
function _sfc_render$3(_ctx, _cache) {
  return withDirectives((openBlock(), createElementBlock("li", {
    id: _ctx.id,
    class: normalizeClass(_ctx.containerKls),
    role: "option",
    "aria-disabled": _ctx.isDisabled || void 0,
    "aria-selected": _ctx.itemSelected,
    onMousemove: _ctx.hoverItem,
    onClick: withModifiers(_ctx.selectOptionClick, ["stop"])
  }, [
    renderSlot(_ctx.$slots, "default", {}, () => [
      createBaseVNode("span", null, toDisplayString(_ctx.currentLabel), 1)
    ])
  ], 42, ["id", "aria-disabled", "aria-selected", "onMousemove", "onClick"])), [
    [vShow, _ctx.visible]
  ]);
}
var Option = /* @__PURE__ */ _export_sfc$1(_sfc_main$4, [["render", _sfc_render$3], ["__file", "option.vue"]]);
const MINIMUM_INPUT_WIDTH = 11;
const BORDER_HORIZONTAL_WIDTH = 2;
const _sfc_main$3 = /* @__PURE__ */ defineComponent({
  name: "ElSelectDropdown",
  componentName: "ElSelectDropdown",
  setup() {
    const select = inject(selectKey);
    const ns = useNamespace("select");
    const popperClass = computed(() => select.props.popperClass);
    const isMultiple = computed(() => select.props.multiple);
    const isFitInputWidth = computed(() => select.props.fitInputWidth);
    const minWidth = /* @__PURE__ */ ref("");
    function updateMinWidth() {
      var _a2;
      const offsetWidth = (_a2 = select.selectRef) == null ? void 0 : _a2.offsetWidth;
      if (offsetWidth) {
        minWidth.value = `${offsetWidth - BORDER_HORIZONTAL_WIDTH}px`;
      } else {
        minWidth.value = "";
      }
    }
    onMounted(() => {
      updateMinWidth();
      useResizeObserver(select.selectRef, updateMinWidth);
    });
    return {
      ns,
      minWidth,
      popperClass,
      isMultiple,
      isFitInputWidth
    };
  }
});
function _sfc_render$2(_ctx, _cache, $props, $setup, $data, $options) {
  return openBlock(), createElementBlock("div", {
    class: normalizeClass([_ctx.ns.b("dropdown"), _ctx.ns.is("multiple", _ctx.isMultiple), _ctx.popperClass]),
    style: normalizeStyle({ [_ctx.isFitInputWidth ? "width" : "minWidth"]: _ctx.minWidth })
  }, [
    _ctx.$slots.header ? (openBlock(), createElementBlock("div", {
      key: 0,
      class: normalizeClass(_ctx.ns.be("dropdown", "header"))
    }, [
      renderSlot(_ctx.$slots, "header")
    ], 2)) : createCommentVNode("v-if", true),
    renderSlot(_ctx.$slots, "default"),
    _ctx.$slots.footer ? (openBlock(), createElementBlock("div", {
      key: 1,
      class: normalizeClass(_ctx.ns.be("dropdown", "footer"))
    }, [
      renderSlot(_ctx.$slots, "footer")
    ], 2)) : createCommentVNode("v-if", true)
  ], 6);
}
var ElSelectMenu = /* @__PURE__ */ _export_sfc$1(_sfc_main$3, [["render", _sfc_render$2], ["__file", "select-dropdown.vue"]]);
let scrollBarWidth;
const getScrollBarWidth = (namespace) => {
  var _a2;
  if (!isClient)
    return 0;
  if (scrollBarWidth !== void 0)
    return scrollBarWidth;
  const outer = document.createElement("div");
  outer.className = `${namespace}-scrollbar__wrap`;
  outer.style.visibility = "hidden";
  outer.style.width = "100px";
  outer.style.position = "absolute";
  outer.style.top = "-9999px";
  document.body.appendChild(outer);
  const widthNoScroll = outer.offsetWidth;
  outer.style.overflow = "scroll";
  const inner = document.createElement("div");
  inner.style.width = "100%";
  outer.appendChild(inner);
  const widthWithScroll = inner.offsetWidth;
  (_a2 = outer.parentNode) == null ? void 0 : _a2.removeChild(outer);
  scrollBarWidth = widthNoScroll - widthWithScroll;
  return scrollBarWidth;
};
function scrollIntoView(container, selected) {
  if (!isClient)
    return;
  if (!selected) {
    container.scrollTop = 0;
    return;
  }
  const offsetParents = [];
  let pointer = selected.offsetParent;
  while (pointer !== null && container !== pointer && container.contains(pointer)) {
    offsetParents.push(pointer);
    pointer = pointer.offsetParent;
  }
  const top = selected.offsetTop + offsetParents.reduce((prev, curr) => prev + curr.offsetTop, 0);
  const bottom = top + selected.offsetHeight;
  const viewRectTop = container.scrollTop;
  const viewRectBottom = viewRectTop + container.clientHeight;
  if (top < viewRectTop) {
    container.scrollTop = top;
  } else if (bottom > viewRectBottom) {
    container.scrollTop = bottom - container.clientHeight;
  }
}
const useSelect = (props, emit2) => {
  const { t } = useLocale();
  const contentId = useId();
  const nsSelect = useNamespace("select");
  const nsInput = useNamespace("input");
  const states = /* @__PURE__ */ reactive({
    inputValue: "",
    options: /* @__PURE__ */ new Map(),
    cachedOptions: /* @__PURE__ */ new Map(),
    optionValues: [],
    selected: [],
    selectionWidth: 0,
    collapseItemWidth: 0,
    selectedLabel: "",
    hoveringIndex: -1,
    previousQuery: null,
    inputHovering: false,
    menuVisibleOnFocus: false,
    isBeforeHide: false
  });
  const selectRef = /* @__PURE__ */ ref();
  const selectionRef = /* @__PURE__ */ ref();
  const tooltipRef = /* @__PURE__ */ ref();
  const tagTooltipRef = /* @__PURE__ */ ref();
  const inputRef = /* @__PURE__ */ ref();
  const prefixRef = /* @__PURE__ */ ref();
  const suffixRef = /* @__PURE__ */ ref();
  const menuRef = /* @__PURE__ */ ref();
  const tagMenuRef = /* @__PURE__ */ ref();
  const collapseItemRef = /* @__PURE__ */ ref();
  const scrollbarRef = /* @__PURE__ */ ref();
  const expanded = /* @__PURE__ */ ref(false);
  const hoverOption = /* @__PURE__ */ ref();
  const debouncing = /* @__PURE__ */ ref(false);
  const { form, formItem } = useFormItem();
  const { inputId } = useFormItemInputId(props, {
    formItemContext: formItem
  });
  const { valueOnClear, isEmptyValue } = useEmptyValues(props);
  const {
    isComposing,
    handleCompositionStart,
    handleCompositionUpdate,
    handleCompositionEnd
  } = useComposition({
    afterComposition: (e) => onInput(e)
  });
  const selectDisabled = computed(() => props.disabled || !!(form == null ? void 0 : form.disabled));
  const { wrapperRef, isFocused, handleBlur } = useFocusController(inputRef, {
    disabled: selectDisabled,
    afterFocus() {
      if (props.automaticDropdown && !expanded.value) {
        expanded.value = true;
        states.menuVisibleOnFocus = true;
      }
    },
    beforeBlur(event) {
      var _a2, _b;
      return ((_a2 = tooltipRef.value) == null ? void 0 : _a2.isFocusInsideContent(event)) || ((_b = tagTooltipRef.value) == null ? void 0 : _b.isFocusInsideContent(event));
    },
    afterBlur() {
      var _a2;
      expanded.value = false;
      states.menuVisibleOnFocus = false;
      if (props.validateEvent) {
        (_a2 = formItem == null ? void 0 : formItem.validate) == null ? void 0 : _a2.call(formItem, "blur").catch((err) => debugWarn());
      }
    }
  });
  const hasModelValue = computed(() => {
    return isArray$1(props.modelValue) ? props.modelValue.length > 0 : !isEmptyValue(props.modelValue);
  });
  const needStatusIcon = computed(() => {
    var _a2;
    return (_a2 = form == null ? void 0 : form.statusIcon) != null ? _a2 : false;
  });
  const showClearBtn = computed(() => {
    return props.clearable && !selectDisabled.value && hasModelValue.value && (isFocused.value || states.inputHovering);
  });
  const iconComponent = computed(() => props.remote && props.filterable && !props.remoteShowSuffix ? "" : props.suffixIcon);
  const iconReverse = computed(() => nsSelect.is("reverse", !!(iconComponent.value && expanded.value)));
  const validateState = computed(() => (formItem == null ? void 0 : formItem.validateState) || "");
  const validateIcon = computed(() => validateState.value && ValidateComponentsMap[validateState.value]);
  const debounce = computed(() => props.remote ? props.debounce : 0);
  const isRemoteSearchEmpty = computed(() => props.remote && !states.inputValue && states.options.size === 0);
  const emptyText = computed(() => {
    if (props.loading) {
      return props.loadingText || t("el.select.loading");
    } else {
      if (props.filterable && states.inputValue && states.options.size > 0 && filteredOptionsCount.value === 0) {
        return props.noMatchText || t("el.select.noMatch");
      }
      if (states.options.size === 0) {
        return props.noDataText || t("el.select.noData");
      }
    }
    return null;
  });
  const filteredOptionsCount = computed(() => optionsArray.value.filter((option) => option.visible).length);
  const optionsArray = computed(() => {
    const list = Array.from(states.options.values());
    const newList = [];
    states.optionValues.forEach((item) => {
      const index = list.findIndex((i) => i.value === item);
      if (index > -1) {
        newList.push(list[index]);
      }
    });
    return newList.length >= list.length ? newList : list;
  });
  const cachedOptionsArray = computed(() => Array.from(states.cachedOptions.values()));
  const showNewOption = computed(() => {
    const hasExistingOption = optionsArray.value.filter((option) => {
      return !option.created;
    }).some((option) => {
      return option.currentLabel === states.inputValue;
    });
    return props.filterable && props.allowCreate && states.inputValue !== "" && !hasExistingOption;
  });
  const updateOptions = () => {
    if (props.filterable && isFunction$1(props.filterMethod))
      return;
    if (props.filterable && props.remote && isFunction$1(props.remoteMethod))
      return;
    optionsArray.value.forEach((option) => {
      var _a2;
      (_a2 = option.updateOption) == null ? void 0 : _a2.call(option, states.inputValue);
    });
  };
  const selectSize = useFormSize();
  const collapseTagSize = computed(() => ["small"].includes(selectSize.value) ? "small" : "default");
  const dropdownMenuVisible = computed({
    get() {
      return expanded.value && (props.loading || !isRemoteSearchEmpty.value) && (!debouncing.value || !isEmpty(states.previousQuery));
    },
    set(val) {
      expanded.value = val;
    }
  });
  const shouldShowPlaceholder = computed(() => {
    if (props.multiple && !isUndefined(props.modelValue)) {
      return castArray$1(props.modelValue).length === 0 && !states.inputValue;
    }
    const value = isArray$1(props.modelValue) ? props.modelValue[0] : props.modelValue;
    return props.filterable || isUndefined(value) ? !states.inputValue : true;
  });
  const currentPlaceholder = computed(() => {
    var _a2;
    const _placeholder = (_a2 = props.placeholder) != null ? _a2 : t("el.select.placeholder");
    return props.multiple || !hasModelValue.value ? _placeholder : states.selectedLabel;
  });
  const mouseEnterEventName = computed(() => isIOS ? null : "mouseenter");
  watch(() => props.modelValue, (val, oldVal) => {
    if (props.multiple) {
      if (props.filterable && !props.reserveKeyword) {
        states.inputValue = "";
        handleQueryChange("");
      }
    }
    setSelected2();
    if (!isEqual(val, oldVal) && props.validateEvent) {
      formItem == null ? void 0 : formItem.validate("change").catch((err) => debugWarn());
    }
  }, {
    flush: "post",
    deep: true
  });
  watch(() => expanded.value, (val) => {
    if (val) {
      handleQueryChange(states.inputValue);
    } else {
      states.inputValue = "";
      states.previousQuery = null;
      states.isBeforeHide = true;
    }
  });
  watch(() => states.options.entries(), () => {
    if (!isClient)
      return;
    setSelected2();
    if (props.defaultFirstOption && (props.filterable || props.remote) && filteredOptionsCount.value) {
      checkDefaultFirstOption();
    }
  }, {
    flush: "post"
  });
  watch([() => states.hoveringIndex, optionsArray], ([val]) => {
    if (isNumber(val) && val > -1) {
      hoverOption.value = optionsArray.value[val] || {};
    } else {
      hoverOption.value = {};
    }
    optionsArray.value.forEach((option) => {
      option.hover = hoverOption.value === option;
    });
  });
  watchEffect(() => {
    if (states.isBeforeHide)
      return;
    updateOptions();
  });
  const handleQueryChange = (val) => {
    if (states.previousQuery === val || isComposing.value) {
      return;
    }
    states.previousQuery = val;
    if (props.filterable && isFunction$1(props.filterMethod)) {
      props.filterMethod(val);
    } else if (props.filterable && props.remote && isFunction$1(props.remoteMethod)) {
      props.remoteMethod(val);
    }
    if (props.defaultFirstOption && (props.filterable || props.remote) && filteredOptionsCount.value) {
      nextTick(checkDefaultFirstOption);
    } else {
      nextTick(updateHoveringIndex);
    }
  };
  const checkDefaultFirstOption = () => {
    const optionsInDropdown = optionsArray.value.filter((n) => n.visible && !n.disabled && !n.states.groupDisabled);
    const userCreatedOption = optionsInDropdown.find((n) => n.created);
    const firstOriginOption = optionsInDropdown[0];
    const valueList = optionsArray.value.map((item) => item.value);
    states.hoveringIndex = getValueIndex(valueList, userCreatedOption || firstOriginOption);
  };
  const setSelected2 = () => {
    if (!props.multiple) {
      const value = isArray$1(props.modelValue) ? props.modelValue[0] : props.modelValue;
      const option = getOption(value);
      states.selectedLabel = option.currentLabel;
      states.selected = [option];
      return;
    } else {
      states.selectedLabel = "";
    }
    const result = [];
    if (!isUndefined(props.modelValue)) {
      castArray$1(props.modelValue).forEach((value) => {
        result.push(getOption(value));
      });
    }
    states.selected = result;
  };
  const getOption = (value) => {
    let option;
    const isObjectValue = isPlainObject(value);
    for (let i = states.cachedOptions.size - 1; i >= 0; i--) {
      const cachedOption = cachedOptionsArray.value[i];
      const isEqualValue = isObjectValue ? get(cachedOption.value, props.valueKey) === get(value, props.valueKey) : cachedOption.value === value;
      if (isEqualValue) {
        option = {
          index: optionsArray.value.filter((opt) => !opt.created).indexOf(cachedOption),
          value,
          currentLabel: cachedOption.currentLabel,
          get isDisabled() {
            return cachedOption.isDisabled;
          }
        };
        break;
      }
    }
    if (option)
      return option;
    const label = isObjectValue ? value.label : value != null ? value : "";
    const newOption = {
      index: -1,
      value,
      currentLabel: label
    };
    return newOption;
  };
  const updateHoveringIndex = () => {
    const length = states.selected.length;
    if (length > 0) {
      const lastOption = states.selected[length - 1];
      states.hoveringIndex = optionsArray.value.findIndex((item) => getValueKey(lastOption) === getValueKey(item));
    } else {
      states.hoveringIndex = -1;
    }
  };
  const resetSelectionWidth = () => {
    states.selectionWidth = Number.parseFloat(window.getComputedStyle(selectionRef.value).width);
  };
  const resetCollapseItemWidth = () => {
    states.collapseItemWidth = collapseItemRef.value.getBoundingClientRect().width;
  };
  const updateTooltip = () => {
    var _a2, _b;
    (_b = (_a2 = tooltipRef.value) == null ? void 0 : _a2.updatePopper) == null ? void 0 : _b.call(_a2);
  };
  const updateTagTooltip = () => {
    var _a2, _b;
    (_b = (_a2 = tagTooltipRef.value) == null ? void 0 : _a2.updatePopper) == null ? void 0 : _b.call(_a2);
  };
  const onInputChange = () => {
    if (states.inputValue.length > 0 && !expanded.value) {
      expanded.value = true;
    }
    handleQueryChange(states.inputValue);
  };
  const onInput = (event) => {
    states.inputValue = event.target.value;
    if (props.remote) {
      debouncing.value = true;
      debouncedOnInputChange();
    } else {
      return onInputChange();
    }
  };
  const debouncedOnInputChange = useDebounceFn(() => {
    onInputChange();
    debouncing.value = false;
  }, debounce);
  const emitChange = (val) => {
    if (!isEqual(props.modelValue, val)) {
      emit2(CHANGE_EVENT, val);
    }
  };
  const getLastNotDisabledIndex = (value) => findLastIndex(value, (it2) => {
    const option = states.cachedOptions.get(it2);
    return !(option == null ? void 0 : option.disabled) && !(option == null ? void 0 : option.states.groupDisabled);
  });
  const deletePrevTag = (e) => {
    const code = getEventCode(e);
    if (!props.multiple)
      return;
    if (code === EVENT_CODE.delete)
      return;
    if (e.target.value.length <= 0) {
      const value = castArray$1(props.modelValue).slice();
      const lastNotDisabledIndex = getLastNotDisabledIndex(value);
      if (lastNotDisabledIndex < 0)
        return;
      const removeTagValue = value[lastNotDisabledIndex];
      value.splice(lastNotDisabledIndex, 1);
      emit2(UPDATE_MODEL_EVENT, value);
      emitChange(value);
      emit2("remove-tag", removeTagValue);
    }
  };
  const deleteTag = (event, tag) => {
    const index = states.selected.indexOf(tag);
    if (index > -1 && !selectDisabled.value) {
      const value = castArray$1(props.modelValue).slice();
      value.splice(index, 1);
      emit2(UPDATE_MODEL_EVENT, value);
      emitChange(value);
      emit2("remove-tag", tag.value);
    }
    event.stopPropagation();
    focus();
  };
  const deleteSelected = (event) => {
    event.stopPropagation();
    const value = props.multiple ? [] : valueOnClear.value;
    if (props.multiple) {
      for (const item of states.selected) {
        if (item.isDisabled)
          value.push(item.value);
      }
    }
    emit2(UPDATE_MODEL_EVENT, value);
    emitChange(value);
    states.hoveringIndex = -1;
    expanded.value = false;
    emit2("clear");
    focus();
  };
  const handleOptionSelect = (option) => {
    var _a2;
    if (props.multiple) {
      const value = castArray$1((_a2 = props.modelValue) != null ? _a2 : []).slice();
      const optionIndex = getValueIndex(value, option);
      if (optionIndex > -1) {
        value.splice(optionIndex, 1);
      } else if (props.multipleLimit <= 0 || value.length < props.multipleLimit) {
        value.push(option.value);
      }
      emit2(UPDATE_MODEL_EVENT, value);
      emitChange(value);
      if (option.created) {
        handleQueryChange("");
      }
      if (props.filterable && !props.reserveKeyword) {
        states.inputValue = "";
      }
    } else {
      !isEqual(props.modelValue, option.value) && emit2(UPDATE_MODEL_EVENT, option.value);
      emitChange(option.value);
      expanded.value = false;
    }
    focus();
    if (expanded.value)
      return;
    nextTick(() => {
      scrollToOption(option);
    });
  };
  const getValueIndex = (arr, option) => {
    if (isUndefined(option))
      return -1;
    if (!isObject$1(option.value))
      return arr.indexOf(option.value);
    return arr.findIndex((item) => {
      return isEqual(get(item, props.valueKey), getValueKey(option));
    });
  };
  const scrollToOption = (option) => {
    var _a2, _b, _c, _d, _e;
    const targetOption = isArray$1(option) ? option[option.length - 1] : option;
    let target = null;
    if (!isNil(targetOption == null ? void 0 : targetOption.value)) {
      const options = optionsArray.value.filter((item) => item.value === targetOption.value);
      if (options.length > 0) {
        target = options[0].$el;
      }
    }
    if (tooltipRef.value && target) {
      const menu = (_d = (_c = (_b = (_a2 = tooltipRef.value) == null ? void 0 : _a2.popperRef) == null ? void 0 : _b.contentRef) == null ? void 0 : _c.querySelector) == null ? void 0 : _d.call(_c, `.${nsSelect.be("dropdown", "wrap")}`);
      if (menu) {
        scrollIntoView(menu, target);
      }
    }
    (_e = scrollbarRef.value) == null ? void 0 : _e.handleScroll();
  };
  const onOptionCreate = (vm) => {
    states.options.set(vm.value, vm);
    states.cachedOptions.set(vm.value, vm);
  };
  const onOptionDestroy = (key, vm) => {
    if (states.options.get(key) === vm) {
      states.options.delete(key);
    }
  };
  const popperRef = computed(() => {
    var _a2, _b;
    return (_b = (_a2 = tooltipRef.value) == null ? void 0 : _a2.popperRef) == null ? void 0 : _b.contentRef;
  });
  const handleMenuEnter = () => {
    states.isBeforeHide = false;
    nextTick(() => {
      var _a2;
      (_a2 = scrollbarRef.value) == null ? void 0 : _a2.update();
      scrollToOption(states.selected);
    });
  };
  const focus = () => {
    var _a2;
    (_a2 = inputRef.value) == null ? void 0 : _a2.focus();
  };
  const blur = () => {
    var _a2;
    if (expanded.value) {
      expanded.value = false;
      nextTick(() => {
        var _a22;
        return (_a22 = inputRef.value) == null ? void 0 : _a22.blur();
      });
      return;
    }
    (_a2 = inputRef.value) == null ? void 0 : _a2.blur();
  };
  const handleClearClick = (event) => {
    deleteSelected(event);
  };
  const handleClickOutside = (event) => {
    expanded.value = false;
    if (isFocused.value) {
      const _event2 = new FocusEvent("blur", event);
      nextTick(() => handleBlur(_event2));
    }
  };
  const handleEsc = () => {
    if (states.inputValue.length > 0) {
      states.inputValue = "";
    } else {
      expanded.value = false;
    }
  };
  const toggleMenu = () => {
    if (selectDisabled.value)
      return;
    if (isIOS)
      states.inputHovering = true;
    if (states.menuVisibleOnFocus) {
      states.menuVisibleOnFocus = false;
    } else {
      expanded.value = !expanded.value;
    }
  };
  const selectOption = () => {
    if (!expanded.value) {
      toggleMenu();
    } else {
      const option = optionsArray.value[states.hoveringIndex];
      if (option && !option.isDisabled) {
        handleOptionSelect(option);
      }
    }
  };
  const getValueKey = (item) => {
    return isObject$1(item.value) ? get(item.value, props.valueKey) : item.value;
  };
  const optionsAllDisabled = computed(() => optionsArray.value.filter((option) => option.visible).every((option) => option.isDisabled));
  const showTagList = computed(() => {
    if (!props.multiple) {
      return [];
    }
    return props.collapseTags ? states.selected.slice(0, props.maxCollapseTags) : states.selected;
  });
  const collapseTagList = computed(() => {
    if (!props.multiple) {
      return [];
    }
    return props.collapseTags ? states.selected.slice(props.maxCollapseTags) : [];
  });
  const navigateOptions = (direction) => {
    if (!expanded.value) {
      expanded.value = true;
      return;
    }
    if (states.options.size === 0 || filteredOptionsCount.value === 0 || isComposing.value)
      return;
    if (!optionsAllDisabled.value) {
      if (direction === "next") {
        states.hoveringIndex++;
        if (states.hoveringIndex === states.options.size) {
          states.hoveringIndex = 0;
        }
      } else if (direction === "prev") {
        states.hoveringIndex--;
        if (states.hoveringIndex < 0) {
          states.hoveringIndex = states.options.size - 1;
        }
      }
      const option = optionsArray.value[states.hoveringIndex];
      if (option.isDisabled || !option.visible) {
        navigateOptions(direction);
      }
      nextTick(() => scrollToOption(hoverOption.value));
    }
  };
  const findFocusableIndex = (arr, start, step, len) => {
    for (let i = start; i >= 0 && i < len; i += step) {
      const obj = arr[i];
      if (!(obj == null ? void 0 : obj.isDisabled) && (obj == null ? void 0 : obj.visible)) {
        return i;
      }
    }
    return null;
  };
  const focusOption = (targetIndex, mode) => {
    var _a2;
    const len = states.options.size;
    if (len === 0)
      return;
    const start = clamp(targetIndex, 0, len - 1);
    const options = optionsArray.value;
    const direction = mode === "up" ? -1 : 1;
    const newIndex = (_a2 = findFocusableIndex(options, start, direction, len)) != null ? _a2 : findFocusableIndex(options, start - direction, -direction, len);
    if (newIndex != null) {
      states.hoveringIndex = newIndex;
      nextTick(() => scrollToOption(hoverOption.value));
    }
  };
  const handleKeydown = (e) => {
    const code = getEventCode(e);
    let isPreventDefault = true;
    switch (code) {
      case EVENT_CODE.up:
        navigateOptions("prev");
        break;
      case EVENT_CODE.down:
        navigateOptions("next");
        break;
      case EVENT_CODE.enter:
      case EVENT_CODE.numpadEnter:
        if (!isComposing.value) {
          selectOption();
        }
        break;
      case EVENT_CODE.esc:
        handleEsc();
        break;
      case EVENT_CODE.backspace:
        isPreventDefault = false;
        deletePrevTag(e);
        return;
      case EVENT_CODE.home:
        if (!expanded.value)
          return;
        focusOption(0, "down");
        break;
      case EVENT_CODE.end:
        if (!expanded.value)
          return;
        focusOption(states.options.size - 1, "up");
        break;
      case EVENT_CODE.pageUp:
        if (!expanded.value)
          return;
        focusOption(states.hoveringIndex - 10, "up");
        break;
      case EVENT_CODE.pageDown:
        if (!expanded.value)
          return;
        focusOption(states.hoveringIndex + 10, "down");
        break;
      default:
        isPreventDefault = false;
        break;
    }
    if (isPreventDefault) {
      e.preventDefault();
      e.stopPropagation();
    }
  };
  const getGapWidth = () => {
    if (!selectionRef.value)
      return 0;
    const style = window.getComputedStyle(selectionRef.value);
    return Number.parseFloat(style.gap || "6px");
  };
  const tagStyle = computed(() => {
    const gapWidth = getGapWidth();
    const inputSlotWidth = props.filterable ? gapWidth + MINIMUM_INPUT_WIDTH : 0;
    const maxWidth = collapseItemRef.value && props.maxCollapseTags === 1 ? states.selectionWidth - states.collapseItemWidth - gapWidth - inputSlotWidth : states.selectionWidth - inputSlotWidth;
    return { maxWidth: `${maxWidth}px` };
  });
  const collapseTagStyle = computed(() => {
    return { maxWidth: `${states.selectionWidth}px` };
  });
  const popupScroll = (data) => {
    emit2("popup-scroll", data);
  };
  useResizeObserver(selectionRef, resetSelectionWidth);
  useResizeObserver(wrapperRef, updateTooltip);
  useResizeObserver(tagMenuRef, updateTagTooltip);
  useResizeObserver(collapseItemRef, resetCollapseItemWidth);
  let stop;
  watch(() => dropdownMenuVisible.value, (newVal) => {
    if (newVal) {
      stop = useResizeObserver(menuRef, updateTooltip).stop;
    } else {
      stop == null ? void 0 : stop();
      stop = void 0;
    }
    emit2("visible-change", newVal);
  });
  onMounted(() => {
    setSelected2();
  });
  return {
    inputId,
    contentId,
    nsSelect,
    nsInput,
    states,
    isFocused,
    expanded,
    optionsArray,
    hoverOption,
    selectSize,
    filteredOptionsCount,
    updateTooltip,
    updateTagTooltip,
    debouncedOnInputChange,
    onInput,
    deletePrevTag,
    deleteTag,
    deleteSelected,
    handleOptionSelect,
    scrollToOption,
    hasModelValue,
    shouldShowPlaceholder,
    currentPlaceholder,
    mouseEnterEventName,
    needStatusIcon,
    showClearBtn,
    iconComponent,
    iconReverse,
    validateState,
    validateIcon,
    showNewOption,
    updateOptions,
    collapseTagSize,
    setSelected: setSelected2,
    selectDisabled,
    emptyText,
    handleCompositionStart,
    handleCompositionUpdate,
    handleCompositionEnd,
    handleKeydown,
    onOptionCreate,
    onOptionDestroy,
    handleMenuEnter,
    focus,
    blur,
    handleClearClick,
    handleClickOutside,
    handleEsc,
    toggleMenu,
    selectOption,
    getValueKey,
    navigateOptions,
    dropdownMenuVisible,
    showTagList,
    collapseTagList,
    popupScroll,
    getOption,
    tagStyle,
    collapseTagStyle,
    popperRef,
    inputRef,
    tooltipRef,
    tagTooltipRef,
    prefixRef,
    suffixRef,
    selectRef,
    wrapperRef,
    selectionRef,
    scrollbarRef,
    menuRef,
    tagMenuRef,
    collapseItemRef
  };
};
var ElOptions = /* @__PURE__ */ defineComponent({
  name: "ElOptions",
  setup(_, { slots }) {
    const select = inject(selectKey);
    let cachedValueList = [];
    return () => {
      var _a2, _b;
      const children = (_a2 = slots.default) == null ? void 0 : _a2.call(slots);
      const valueList = [];
      function filterOptions(children2) {
        if (!isArray$1(children2))
          return;
        children2.forEach((item) => {
          var _a22, _b2, _c, _d;
          const name = (_a22 = (item == null ? void 0 : item.type) || {}) == null ? void 0 : _a22.name;
          if (name === "ElOptionGroup") {
            filterOptions(!isString$1(item.children) && !isArray$1(item.children) && isFunction$1((_b2 = item.children) == null ? void 0 : _b2.default) ? (_c = item.children) == null ? void 0 : _c.default() : item.children);
          } else if (name === "ElOption") {
            valueList.push((_d = item.props) == null ? void 0 : _d.value);
          } else if (isArray$1(item.children)) {
            filterOptions(item.children);
          }
        });
      }
      if (children.length) {
        filterOptions((_b = children[0]) == null ? void 0 : _b.children);
      }
      if (!isEqual(valueList, cachedValueList)) {
        cachedValueList = valueList;
        if (select) {
          select.states.optionValues = valueList;
        }
      }
      return children;
    };
  }
});
const selectProps = buildProps({
  name: String,
  id: String,
  modelValue: {
    type: definePropType([
      Array,
      String,
      Number,
      Boolean,
      Object
    ]),
    default: void 0
  },
  autocomplete: {
    type: String,
    default: "off"
  },
  automaticDropdown: Boolean,
  size: useSizeProp,
  effect: {
    type: definePropType(String),
    default: "light"
  },
  disabled: Boolean,
  clearable: Boolean,
  filterable: Boolean,
  allowCreate: Boolean,
  loading: Boolean,
  popperClass: {
    type: String,
    default: ""
  },
  popperStyle: {
    type: definePropType([String, Object])
  },
  popperOptions: {
    type: definePropType(Object),
    default: () => ({})
  },
  remote: Boolean,
  debounce: {
    type: Number,
    default: 300
  },
  loadingText: String,
  noMatchText: String,
  noDataText: String,
  remoteMethod: {
    type: definePropType(Function)
  },
  filterMethod: {
    type: definePropType(Function)
  },
  multiple: Boolean,
  multipleLimit: {
    type: Number,
    default: 0
  },
  placeholder: {
    type: String
  },
  defaultFirstOption: Boolean,
  reserveKeyword: {
    type: Boolean,
    default: true
  },
  valueKey: {
    type: String,
    default: "value"
  },
  collapseTags: Boolean,
  collapseTagsTooltip: Boolean,
  maxCollapseTags: {
    type: Number,
    default: 1
  },
  teleported: useTooltipContentProps.teleported,
  persistent: {
    type: Boolean,
    default: true
  },
  clearIcon: {
    type: iconPropType,
    default: circle_close_default
  },
  fitInputWidth: Boolean,
  suffixIcon: {
    type: iconPropType,
    default: arrow_down_default
  },
  tagType: { ...tagProps.type, default: "info" },
  tagEffect: { ...tagProps.effect, default: "light" },
  validateEvent: {
    type: Boolean,
    default: true
  },
  remoteShowSuffix: Boolean,
  showArrow: {
    type: Boolean,
    default: true
  },
  offset: {
    type: Number,
    default: 12
  },
  placement: {
    type: definePropType(String),
    values: Ee,
    default: "bottom-start"
  },
  fallbackPlacements: {
    type: definePropType(Array),
    default: ["bottom-start", "top-start", "right", "left"]
  },
  tabindex: {
    type: [String, Number],
    default: 0
  },
  appendTo: useTooltipContentProps.appendTo,
  options: {
    type: definePropType(Array)
  },
  props: {
    type: definePropType(Object),
    default: () => defaultProps
  },
  ...useEmptyValuesProps,
  ...useAriaProps(["ariaLabel"])
});
({
  "popup-scroll": scrollbarEmits.scroll
});
const _sfc_main$2 = /* @__PURE__ */ defineComponent({
  name: "ElOptionGroup",
  componentName: "ElOptionGroup",
  props: {
    label: String,
    disabled: Boolean
  },
  setup(props) {
    const ns = useNamespace("select");
    const groupRef = /* @__PURE__ */ ref();
    const instance = getCurrentInstance();
    const children = /* @__PURE__ */ ref([]);
    provide(selectGroupKey, /* @__PURE__ */ reactive({
      .../* @__PURE__ */ toRefs(props)
    }));
    const visible = computed(() => children.value.some((option) => option.visible === true));
    const isOption = (node) => {
      var _a2;
      return node.type.name === "ElOption" && !!((_a2 = node.component) == null ? void 0 : _a2.proxy);
    };
    const flattedChildren2 = (node) => {
      const nodes = castArray$1(node);
      const children2 = [];
      nodes.forEach((child) => {
        var _a2;
        if (!isVNode(child))
          return;
        if (isOption(child)) {
          children2.push(child.component.proxy);
        } else if (isArray$1(child.children) && child.children.length) {
          children2.push(...flattedChildren2(child.children));
        } else if ((_a2 = child.component) == null ? void 0 : _a2.subTree) {
          children2.push(...flattedChildren2(child.component.subTree));
        }
      });
      return children2;
    };
    const updateChildren = () => {
      children.value = flattedChildren2(instance.subTree);
    };
    onMounted(() => {
      updateChildren();
    });
    useMutationObserver(groupRef, updateChildren, {
      attributes: true,
      subtree: true,
      childList: true
    });
    return {
      groupRef,
      visible,
      ns
    };
  }
});
function _sfc_render$1(_ctx, _cache, $props, $setup, $data, $options) {
  return withDirectives((openBlock(), createElementBlock("ul", {
    ref: "groupRef",
    class: normalizeClass(_ctx.ns.be("group", "wrap"))
  }, [
    createBaseVNode("li", {
      class: normalizeClass(_ctx.ns.be("group", "title"))
    }, toDisplayString(_ctx.label), 3),
    createBaseVNode("li", null, [
      createBaseVNode("ul", {
        class: normalizeClass(_ctx.ns.b("group"))
      }, [
        renderSlot(_ctx.$slots, "default")
      ], 2)
    ])
  ], 2)), [
    [vShow, _ctx.visible]
  ]);
}
var OptionGroup = /* @__PURE__ */ _export_sfc$1(_sfc_main$2, [["render", _sfc_render$1], ["__file", "option-group.vue"]]);
const nodeList = /* @__PURE__ */ new Map();
if (isClient) {
  let startClick;
  document.addEventListener("mousedown", (e) => startClick = e);
  document.addEventListener("mouseup", (e) => {
    if (startClick) {
      for (const handlers of nodeList.values()) {
        for (const { documentHandler } of handlers) {
          documentHandler(e, startClick);
        }
      }
      startClick = void 0;
    }
  });
}
function createDocumentHandler(el, binding) {
  let excludes = [];
  if (isArray$1(binding.arg)) {
    excludes = binding.arg;
  } else if (isElement(binding.arg)) {
    excludes.push(binding.arg);
  }
  return function(mouseup, mousedown) {
    const popperRef = binding.instance.popperRef;
    const mouseUpTarget = mouseup.target;
    const mouseDownTarget = mousedown == null ? void 0 : mousedown.target;
    const isBound = !binding || !binding.instance;
    const isTargetExists = !mouseUpTarget || !mouseDownTarget;
    const isContainedByEl = el.contains(mouseUpTarget) || el.contains(mouseDownTarget);
    const isSelf = el === mouseUpTarget;
    const isTargetExcluded = excludes.length && excludes.some((item) => item == null ? void 0 : item.contains(mouseUpTarget)) || excludes.length && excludes.includes(mouseDownTarget);
    const isContainedByPopper = popperRef && (popperRef.contains(mouseUpTarget) || popperRef.contains(mouseDownTarget));
    if (isBound || isTargetExists || isContainedByEl || isSelf || isTargetExcluded || isContainedByPopper) {
      return;
    }
    binding.value(mouseup, mousedown);
  };
}
const ClickOutside = {
  beforeMount(el, binding) {
    if (!nodeList.has(el)) {
      nodeList.set(el, []);
    }
    nodeList.get(el).push({
      documentHandler: createDocumentHandler(el, binding),
      bindingFn: binding.value
    });
  },
  updated(el, binding) {
    if (!nodeList.has(el)) {
      nodeList.set(el, []);
    }
    const handlers = nodeList.get(el);
    const oldHandlerIndex = handlers.findIndex((item) => item.bindingFn === binding.oldValue);
    const newHandler = {
      documentHandler: createDocumentHandler(el, binding),
      bindingFn: binding.value
    };
    if (oldHandlerIndex >= 0) {
      handlers.splice(oldHandlerIndex, 1, newHandler);
    } else {
      handlers.push(newHandler);
    }
  },
  unmounted(el) {
    nodeList.delete(el);
  }
};
function useCalcInputWidth() {
  const calculatorRef = /* @__PURE__ */ shallowRef();
  const calculatorWidth = /* @__PURE__ */ ref(0);
  const inputStyle = computed(() => ({
    minWidth: `${Math.max(calculatorWidth.value, MINIMUM_INPUT_WIDTH)}px`
  }));
  const resetCalculatorWidth = () => {
    var _a2, _b;
    calculatorWidth.value = (_b = (_a2 = calculatorRef.value) == null ? void 0 : _a2.getBoundingClientRect().width) != null ? _b : 0;
  };
  useResizeObserver(calculatorRef, resetCalculatorWidth);
  return {
    calculatorRef,
    calculatorWidth,
    inputStyle
  };
}
var PatchFlags = /* @__PURE__ */ ((PatchFlags2) => {
  PatchFlags2[PatchFlags2["TEXT"] = 1] = "TEXT";
  PatchFlags2[PatchFlags2["CLASS"] = 2] = "CLASS";
  PatchFlags2[PatchFlags2["STYLE"] = 4] = "STYLE";
  PatchFlags2[PatchFlags2["PROPS"] = 8] = "PROPS";
  PatchFlags2[PatchFlags2["FULL_PROPS"] = 16] = "FULL_PROPS";
  PatchFlags2[PatchFlags2["HYDRATE_EVENTS"] = 32] = "HYDRATE_EVENTS";
  PatchFlags2[PatchFlags2["STABLE_FRAGMENT"] = 64] = "STABLE_FRAGMENT";
  PatchFlags2[PatchFlags2["KEYED_FRAGMENT"] = 128] = "KEYED_FRAGMENT";
  PatchFlags2[PatchFlags2["UNKEYED_FRAGMENT"] = 256] = "UNKEYED_FRAGMENT";
  PatchFlags2[PatchFlags2["NEED_PATCH"] = 512] = "NEED_PATCH";
  PatchFlags2[PatchFlags2["DYNAMIC_SLOTS"] = 1024] = "DYNAMIC_SLOTS";
  PatchFlags2[PatchFlags2["HOISTED"] = -1] = "HOISTED";
  PatchFlags2[PatchFlags2["BAIL"] = -2] = "BAIL";
  return PatchFlags2;
})(PatchFlags || {});
const flattedChildren = (children) => {
  const vNodes = isArray$1(children) ? children : [children];
  const result = [];
  vNodes.forEach((child) => {
    var _a2;
    if (isArray$1(child)) {
      result.push(...flattedChildren(child));
    } else if (isVNode(child) && ((_a2 = child.component) == null ? void 0 : _a2.subTree)) {
      result.push(child, ...flattedChildren(child.component.subTree));
    } else if (isVNode(child) && isArray$1(child.children)) {
      result.push(...flattedChildren(child.children));
    } else if (isVNode(child) && child.shapeFlag === 2) {
      result.push(...flattedChildren(child.type()));
    } else {
      result.push(child);
    }
  });
  return result;
};
const COMPONENT_NAME = "ElSelect";
const warnHandlerMap = /* @__PURE__ */ new WeakMap();
const createSelectWarnHandler = (appContext) => {
  return (...args) => {
    var _a2, _b;
    const message = args[0];
    if (!message || message.includes('Slot "default" invoked outside of the render function') && ((_a2 = args[2]) == null ? void 0 : _a2.includes("ElTreeSelect")))
      return;
    const original = (_b = warnHandlerMap.get(appContext)) == null ? void 0 : _b.originalWarnHandler;
    if (original) {
      original(...args);
      return;
    }
    console.warn(...args);
  };
};
const getWarnHandlerRecord = (appContext) => {
  let record = warnHandlerMap.get(appContext);
  if (!record) {
    record = {
      originalWarnHandler: appContext.config.warnHandler,
      handler: createSelectWarnHandler(appContext),
      count: 0
    };
    warnHandlerMap.set(appContext, record);
  }
  return record;
};
const _sfc_main$1 = /* @__PURE__ */ defineComponent({
  name: COMPONENT_NAME,
  componentName: COMPONENT_NAME,
  components: {
    ElSelectMenu,
    ElOption: Option,
    ElOptions,
    ElOptionGroup: OptionGroup,
    ElTag,
    ElScrollbar,
    ElTooltip,
    ElIcon
  },
  directives: { ClickOutside },
  props: selectProps,
  emits: [
    UPDATE_MODEL_EVENT,
    CHANGE_EVENT,
    "remove-tag",
    "clear",
    "visible-change",
    "focus",
    "blur",
    "popup-scroll"
  ],
  setup(props, { emit: emit2, slots }) {
    const instance = getCurrentInstance();
    const warnRecord = getWarnHandlerRecord(instance.appContext);
    warnRecord.count += 1;
    instance.appContext.config.warnHandler = warnRecord.handler;
    const modelValue = computed(() => {
      const { modelValue: rawModelValue, multiple } = props;
      const fallback = multiple ? [] : void 0;
      if (isArray$1(rawModelValue)) {
        return multiple ? rawModelValue : fallback;
      }
      return multiple ? fallback : rawModelValue;
    });
    const _props = /* @__PURE__ */ reactive({
      .../* @__PURE__ */ toRefs(props),
      modelValue
    });
    const API = useSelect(_props, emit2);
    const { calculatorRef, inputStyle } = useCalcInputWidth();
    const { getLabel, getValue: getValue2, getOptions, getDisabled } = useProps(props);
    const getOptionProps = (option) => ({
      label: getLabel(option),
      value: getValue2(option),
      disabled: getDisabled(option)
    });
    const flatTreeSelectData = (data) => {
      return data.reduce((acc, item) => {
        acc.push(item);
        if (item.children && item.children.length > 0) {
          acc.push(...flatTreeSelectData(item.children));
        }
        return acc;
      }, []);
    };
    const manuallyRenderSlots = (vnodes) => {
      const children = flattedChildren(vnodes || []);
      children.forEach((item) => {
        var _a2;
        if (isObject$1(item) && (item.type.name === "ElOption" || item.type.name === "ElTree")) {
          const _name = item.type.name;
          if (_name === "ElTree") {
            const treeData = ((_a2 = item.props) == null ? void 0 : _a2.data) || [];
            const flatData = flatTreeSelectData(treeData);
            flatData.forEach((treeItem) => {
              treeItem.currentLabel = treeItem.label || (isObject$1(treeItem.value) ? "" : treeItem.value);
              API.onOptionCreate(treeItem);
            });
          } else if (_name === "ElOption") {
            const obj = { ...item.props };
            obj.currentLabel = obj.label || (isObject$1(obj.value) ? "" : obj.value);
            API.onOptionCreate(obj);
          }
        }
      });
    };
    watch(() => {
      var _a2;
      return [(_a2 = slots.default) == null ? void 0 : _a2.call(slots), modelValue.value];
    }, () => {
      var _a2;
      if (props.persistent || API.expanded.value) {
        return;
      }
      API.states.options.clear();
      manuallyRenderSlots((_a2 = slots.default) == null ? void 0 : _a2.call(slots));
    }, {
      immediate: true
    });
    provide(selectKey, /* @__PURE__ */ reactive({
      props: _props,
      states: API.states,
      selectRef: API.selectRef,
      optionsArray: API.optionsArray,
      setSelected: API.setSelected,
      handleOptionSelect: API.handleOptionSelect,
      onOptionCreate: API.onOptionCreate,
      onOptionDestroy: API.onOptionDestroy
    }));
    const selectedLabel = computed(() => {
      if (!props.multiple) {
        return API.states.selectedLabel;
      }
      return API.states.selected.map((i) => i.currentLabel);
    });
    onBeforeUnmount(() => {
      const record = warnHandlerMap.get(instance.appContext);
      if (!record)
        return;
      record.count -= 1;
      if (record.count <= 0) {
        instance.appContext.config.warnHandler = record.originalWarnHandler;
        warnHandlerMap.delete(instance.appContext);
      }
    });
    return {
      ...API,
      modelValue,
      selectedLabel,
      calculatorRef,
      inputStyle,
      getLabel,
      getValue: getValue2,
      getOptions,
      getDisabled,
      getOptionProps
    };
  }
});
function _sfc_render(_ctx, _cache) {
  const _component_el_tag = resolveComponent("el-tag");
  const _component_el_tooltip = resolveComponent("el-tooltip");
  const _component_el_icon = resolveComponent("el-icon");
  const _component_el_option = resolveComponent("el-option");
  const _component_el_option_group = resolveComponent("el-option-group");
  const _component_el_options = resolveComponent("el-options");
  const _component_el_scrollbar = resolveComponent("el-scrollbar");
  const _component_el_select_menu = resolveComponent("el-select-menu");
  const _directive_click_outside = resolveDirective("click-outside");
  return withDirectives((openBlock(), createElementBlock("div", {
    ref: "selectRef",
    class: normalizeClass([_ctx.nsSelect.b(), _ctx.nsSelect.m(_ctx.selectSize)]),
    [toHandlerKey(_ctx.mouseEnterEventName)]: ($event) => _ctx.states.inputHovering = true,
    onMouseleave: ($event) => _ctx.states.inputHovering = false
  }, [
    createVNode(_component_el_tooltip, {
      ref: "tooltipRef",
      visible: _ctx.dropdownMenuVisible,
      placement: _ctx.placement,
      teleported: _ctx.teleported,
      "popper-class": [_ctx.nsSelect.e("popper"), _ctx.popperClass],
      "popper-style": _ctx.popperStyle,
      "popper-options": _ctx.popperOptions,
      "fallback-placements": _ctx.fallbackPlacements,
      effect: _ctx.effect,
      pure: "",
      trigger: "click",
      transition: `${_ctx.nsSelect.namespace.value}-zoom-in-top`,
      "stop-popper-mouse-event": false,
      "gpu-acceleration": false,
      persistent: _ctx.persistent,
      "append-to": _ctx.appendTo,
      "show-arrow": _ctx.showArrow,
      offset: _ctx.offset,
      onBeforeShow: _ctx.handleMenuEnter,
      onHide: ($event) => _ctx.states.isBeforeHide = false
    }, {
      default: withCtx(() => {
        var _a2;
        return [
          createBaseVNode("div", {
            ref: "wrapperRef",
            class: normalizeClass([
              _ctx.nsSelect.e("wrapper"),
              _ctx.nsSelect.is("focused", _ctx.isFocused),
              _ctx.nsSelect.is("hovering", _ctx.states.inputHovering),
              _ctx.nsSelect.is("filterable", _ctx.filterable),
              _ctx.nsSelect.is("disabled", _ctx.selectDisabled)
            ]),
            onClick: withModifiers(_ctx.toggleMenu, ["prevent"])
          }, [
            _ctx.$slots.prefix ? (openBlock(), createElementBlock("div", {
              key: 0,
              ref: "prefixRef",
              class: normalizeClass(_ctx.nsSelect.e("prefix"))
            }, [
              renderSlot(_ctx.$slots, "prefix")
            ], 2)) : createCommentVNode("v-if", true),
            createBaseVNode("div", {
              ref: "selectionRef",
              class: normalizeClass([
                _ctx.nsSelect.e("selection"),
                _ctx.nsSelect.is("near", _ctx.multiple && !_ctx.$slots.prefix && !!_ctx.states.selected.length)
              ])
            }, [
              _ctx.multiple ? renderSlot(_ctx.$slots, "tag", {
                key: 0,
                data: _ctx.states.selected,
                deleteTag: _ctx.deleteTag,
                selectDisabled: _ctx.selectDisabled
              }, () => [
                (openBlock(true), createElementBlock(Fragment, null, renderList(_ctx.showTagList, (item) => {
                  return openBlock(), createElementBlock("div", {
                    key: _ctx.getValueKey(item),
                    class: normalizeClass(_ctx.nsSelect.e("selected-item"))
                  }, [
                    createVNode(_component_el_tag, {
                      closable: !_ctx.selectDisabled && !item.isDisabled,
                      size: _ctx.collapseTagSize,
                      type: _ctx.tagType,
                      effect: _ctx.tagEffect,
                      "disable-transitions": "",
                      style: normalizeStyle(_ctx.tagStyle),
                      onClose: ($event) => _ctx.deleteTag($event, item)
                    }, {
                      default: withCtx(() => [
                        createBaseVNode("span", {
                          class: normalizeClass(_ctx.nsSelect.e("tags-text"))
                        }, [
                          renderSlot(_ctx.$slots, "label", {
                            index: item.index,
                            label: item.currentLabel,
                            value: item.value
                          }, () => [
                            createTextVNode(toDisplayString(item.currentLabel), 1)
                          ])
                        ], 2)
                      ]),
                      _: 2
                    }, 1032, ["closable", "size", "type", "effect", "style", "onClose"])
                  ], 2);
                }), 128)),
                _ctx.collapseTags && _ctx.states.selected.length > _ctx.maxCollapseTags ? (openBlock(), createBlock(_component_el_tooltip, {
                  key: 0,
                  ref: "tagTooltipRef",
                  disabled: _ctx.dropdownMenuVisible || !_ctx.collapseTagsTooltip,
                  "fallback-placements": ["bottom", "top", "right", "left"],
                  effect: _ctx.effect,
                  placement: "bottom",
                  "popper-class": _ctx.popperClass,
                  "popper-style": _ctx.popperStyle,
                  teleported: _ctx.teleported
                }, {
                  default: withCtx(() => [
                    createBaseVNode("div", {
                      ref: "collapseItemRef",
                      class: normalizeClass(_ctx.nsSelect.e("selected-item"))
                    }, [
                      createVNode(_component_el_tag, {
                        closable: false,
                        size: _ctx.collapseTagSize,
                        type: _ctx.tagType,
                        effect: _ctx.tagEffect,
                        "disable-transitions": "",
                        style: normalizeStyle(_ctx.collapseTagStyle)
                      }, {
                        default: withCtx(() => [
                          createBaseVNode("span", {
                            class: normalizeClass(_ctx.nsSelect.e("tags-text"))
                          }, " + " + toDisplayString(_ctx.states.selected.length - _ctx.maxCollapseTags), 3)
                        ]),
                        _: 1
                      }, 8, ["size", "type", "effect", "style"])
                    ], 2)
                  ]),
                  content: withCtx(() => [
                    createBaseVNode("div", {
                      ref: "tagMenuRef",
                      class: normalizeClass(_ctx.nsSelect.e("selection"))
                    }, [
                      (openBlock(true), createElementBlock(Fragment, null, renderList(_ctx.collapseTagList, (item) => {
                        return openBlock(), createElementBlock("div", {
                          key: _ctx.getValueKey(item),
                          class: normalizeClass(_ctx.nsSelect.e("selected-item"))
                        }, [
                          createVNode(_component_el_tag, {
                            class: "in-tooltip",
                            closable: !_ctx.selectDisabled && !item.isDisabled,
                            size: _ctx.collapseTagSize,
                            type: _ctx.tagType,
                            effect: _ctx.tagEffect,
                            "disable-transitions": "",
                            onClose: ($event) => _ctx.deleteTag($event, item)
                          }, {
                            default: withCtx(() => [
                              createBaseVNode("span", {
                                class: normalizeClass(_ctx.nsSelect.e("tags-text"))
                              }, [
                                renderSlot(_ctx.$slots, "label", {
                                  index: item.index,
                                  label: item.currentLabel,
                                  value: item.value
                                }, () => [
                                  createTextVNode(toDisplayString(item.currentLabel), 1)
                                ])
                              ], 2)
                            ]),
                            _: 2
                          }, 1032, ["closable", "size", "type", "effect", "onClose"])
                        ], 2);
                      }), 128))
                    ], 2)
                  ]),
                  _: 3
                }, 8, ["disabled", "effect", "popper-class", "popper-style", "teleported"])) : createCommentVNode("v-if", true)
              ]) : createCommentVNode("v-if", true),
              createBaseVNode("div", {
                class: normalizeClass([
                  _ctx.nsSelect.e("selected-item"),
                  _ctx.nsSelect.e("input-wrapper"),
                  _ctx.nsSelect.is("hidden", !_ctx.filterable || _ctx.selectDisabled)
                ])
              }, [
                withDirectives(createBaseVNode("input", {
                  id: _ctx.inputId,
                  ref: "inputRef",
                  "onUpdate:modelValue": ($event) => _ctx.states.inputValue = $event,
                  type: "text",
                  name: _ctx.name,
                  class: normalizeClass([_ctx.nsSelect.e("input"), _ctx.nsSelect.is(_ctx.selectSize)]),
                  disabled: _ctx.selectDisabled,
                  autocomplete: _ctx.autocomplete,
                  style: normalizeStyle(_ctx.inputStyle),
                  tabindex: _ctx.tabindex,
                  role: "combobox",
                  readonly: !_ctx.filterable,
                  spellcheck: "false",
                  "aria-activedescendant": ((_a2 = _ctx.hoverOption) == null ? void 0 : _a2.id) || "",
                  "aria-controls": _ctx.contentId,
                  "aria-expanded": _ctx.dropdownMenuVisible,
                  "aria-label": _ctx.ariaLabel,
                  "aria-autocomplete": "none",
                  "aria-haspopup": "listbox",
                  onKeydown: _ctx.handleKeydown,
                  onCompositionstart: _ctx.handleCompositionStart,
                  onCompositionupdate: _ctx.handleCompositionUpdate,
                  onCompositionend: _ctx.handleCompositionEnd,
                  onInput: _ctx.onInput,
                  onClick: withModifiers(_ctx.toggleMenu, ["stop"])
                }, null, 46, ["id", "onUpdate:modelValue", "name", "disabled", "autocomplete", "tabindex", "readonly", "aria-activedescendant", "aria-controls", "aria-expanded", "aria-label", "onKeydown", "onCompositionstart", "onCompositionupdate", "onCompositionend", "onInput", "onClick"]), [
                  [vModelText, _ctx.states.inputValue]
                ]),
                _ctx.filterable ? (openBlock(), createElementBlock("span", {
                  key: 0,
                  ref: "calculatorRef",
                  "aria-hidden": "true",
                  class: normalizeClass(_ctx.nsSelect.e("input-calculator")),
                  textContent: toDisplayString(_ctx.states.inputValue)
                }, null, 10, ["textContent"])) : createCommentVNode("v-if", true)
              ], 2),
              _ctx.shouldShowPlaceholder ? (openBlock(), createElementBlock("div", {
                key: 1,
                class: normalizeClass([
                  _ctx.nsSelect.e("selected-item"),
                  _ctx.nsSelect.e("placeholder"),
                  _ctx.nsSelect.is("transparent", !_ctx.hasModelValue || _ctx.expanded && !_ctx.states.inputValue)
                ])
              }, [
                _ctx.hasModelValue ? renderSlot(_ctx.$slots, "label", {
                  key: 0,
                  index: _ctx.getOption(_ctx.modelValue).index,
                  label: _ctx.currentPlaceholder,
                  value: _ctx.modelValue
                }, () => [
                  createBaseVNode("span", null, toDisplayString(_ctx.currentPlaceholder), 1)
                ]) : (openBlock(), createElementBlock("span", { key: 1 }, toDisplayString(_ctx.currentPlaceholder), 1))
              ], 2)) : createCommentVNode("v-if", true)
            ], 2),
            createBaseVNode("div", {
              ref: "suffixRef",
              class: normalizeClass(_ctx.nsSelect.e("suffix"))
            }, [
              _ctx.iconComponent && !_ctx.showClearBtn ? (openBlock(), createBlock(_component_el_icon, {
                key: 0,
                class: normalizeClass([_ctx.nsSelect.e("caret"), _ctx.nsSelect.e("icon"), _ctx.iconReverse])
              }, {
                default: withCtx(() => [
                  (openBlock(), createBlock(resolveDynamicComponent(_ctx.iconComponent)))
                ]),
                _: 1
              }, 8, ["class"])) : createCommentVNode("v-if", true),
              _ctx.showClearBtn && _ctx.clearIcon ? (openBlock(), createBlock(_component_el_icon, {
                key: 1,
                class: normalizeClass([
                  _ctx.nsSelect.e("caret"),
                  _ctx.nsSelect.e("icon"),
                  _ctx.nsSelect.e("clear")
                ]),
                onClick: _ctx.handleClearClick
              }, {
                default: withCtx(() => [
                  (openBlock(), createBlock(resolveDynamicComponent(_ctx.clearIcon)))
                ]),
                _: 1
              }, 8, ["class", "onClick"])) : createCommentVNode("v-if", true),
              _ctx.validateState && _ctx.validateIcon && _ctx.needStatusIcon ? (openBlock(), createBlock(_component_el_icon, {
                key: 2,
                class: normalizeClass([
                  _ctx.nsInput.e("icon"),
                  _ctx.nsInput.e("validateIcon"),
                  _ctx.nsInput.is("loading", _ctx.validateState === "validating")
                ])
              }, {
                default: withCtx(() => [
                  (openBlock(), createBlock(resolveDynamicComponent(_ctx.validateIcon)))
                ]),
                _: 1
              }, 8, ["class"])) : createCommentVNode("v-if", true)
            ], 2)
          ], 10, ["onClick"])
        ];
      }),
      content: withCtx(() => [
        createVNode(_component_el_select_menu, { ref: "menuRef" }, {
          default: withCtx(() => [
            _ctx.$slots.header ? (openBlock(), createElementBlock("div", {
              key: 0,
              class: normalizeClass(_ctx.nsSelect.be("dropdown", "header")),
              onClick: withModifiers(() => {
              }, ["stop"])
            }, [
              renderSlot(_ctx.$slots, "header")
            ], 10, ["onClick"])) : createCommentVNode("v-if", true),
            withDirectives(createVNode(_component_el_scrollbar, {
              id: _ctx.contentId,
              ref: "scrollbarRef",
              tag: "ul",
              "wrap-class": _ctx.nsSelect.be("dropdown", "wrap"),
              "view-class": _ctx.nsSelect.be("dropdown", "list"),
              class: normalizeClass([_ctx.nsSelect.is("empty", _ctx.filteredOptionsCount === 0)]),
              role: "listbox",
              "aria-label": _ctx.ariaLabel,
              "aria-orientation": "vertical",
              onScroll: _ctx.popupScroll
            }, {
              default: withCtx(() => [
                _ctx.showNewOption ? (openBlock(), createBlock(_component_el_option, {
                  key: 0,
                  value: _ctx.states.inputValue,
                  created: true
                }, null, 8, ["value"])) : createCommentVNode("v-if", true),
                createVNode(_component_el_options, null, {
                  default: withCtx(() => [
                    renderSlot(_ctx.$slots, "default", {}, () => [
                      (openBlock(true), createElementBlock(Fragment, null, renderList(_ctx.options, (option, index) => {
                        var _a2;
                        return openBlock(), createElementBlock(Fragment, { key: index }, [
                          ((_a2 = _ctx.getOptions(option)) == null ? void 0 : _a2.length) ? (openBlock(), createBlock(_component_el_option_group, {
                            key: 0,
                            label: _ctx.getLabel(option),
                            disabled: _ctx.getDisabled(option)
                          }, {
                            default: withCtx(() => [
                              (openBlock(true), createElementBlock(Fragment, null, renderList(_ctx.getOptions(option), (item) => {
                                return openBlock(), createBlock(_component_el_option, mergeProps({
                                  key: _ctx.getValue(item)
                                }, _ctx.getOptionProps(item)), null, 16);
                              }), 128))
                            ]),
                            _: 2
                          }, 1032, ["label", "disabled"])) : (openBlock(), createBlock(_component_el_option, normalizeProps(mergeProps({ key: 1 }, _ctx.getOptionProps(option))), null, 16))
                        ], 64);
                      }), 128))
                    ])
                  ]),
                  _: 3
                })
              ]),
              _: 3
            }, 8, ["id", "wrap-class", "view-class", "class", "aria-label", "onScroll"]), [
              [vShow, _ctx.states.options.size > 0 && !_ctx.loading]
            ]),
            _ctx.$slots.loading && _ctx.loading ? (openBlock(), createElementBlock("div", {
              key: 1,
              class: normalizeClass(_ctx.nsSelect.be("dropdown", "loading"))
            }, [
              renderSlot(_ctx.$slots, "loading")
            ], 2)) : _ctx.loading || _ctx.filteredOptionsCount === 0 ? (openBlock(), createElementBlock("div", {
              key: 2,
              class: normalizeClass(_ctx.nsSelect.be("dropdown", "empty"))
            }, [
              renderSlot(_ctx.$slots, "empty", {}, () => [
                createBaseVNode("span", null, toDisplayString(_ctx.emptyText), 1)
              ])
            ], 2)) : createCommentVNode("v-if", true),
            _ctx.$slots.footer ? (openBlock(), createElementBlock("div", {
              key: 3,
              class: normalizeClass(_ctx.nsSelect.be("dropdown", "footer")),
              onClick: withModifiers(() => {
              }, ["stop"])
            }, [
              renderSlot(_ctx.$slots, "footer")
            ], 10, ["onClick"])) : createCommentVNode("v-if", true)
          ]),
          _: 3
        }, 512)
      ]),
      _: 3
    }, 8, ["visible", "placement", "teleported", "popper-class", "popper-style", "popper-options", "fallback-placements", "effect", "transition", "persistent", "append-to", "show-arrow", "offset", "onBeforeShow", "onHide"])
  ], 16, ["onMouseleave"])), [
    [_directive_click_outside, _ctx.handleClickOutside, _ctx.popperRef]
  ]);
}
var Select = /* @__PURE__ */ _export_sfc$1(_sfc_main$1, [["render", _sfc_render], ["__file", "select.vue"]]);
const ElSelect = withInstall(Select, {
  Option,
  OptionGroup
});
const ElOption = withNoopInstall(Option);
withNoopInstall(OptionGroup);
const _hoisted_1 = {
  key: 0,
  class: "login"
};
const _hoisted_2 = { class: "login-fields" };
const _hoisted_3 = { class: "login-field" };
const _hoisted_4 = { class: "login-field" };
const _hoisted_5 = { class: "login-field" };
const _hoisted_6 = { class: "login-field" };
const _hoisted_7 = {
  key: 0,
  class: "failure",
  role: "alert"
};
const _hoisted_8 = {
  key: 1,
  class: "recovery-page"
};
const _hoisted_9 = {
  class: "recovery-panel",
  "aria-labelledby": "recovery-heading"
};
const _hoisted_10 = { role: "alert" };
const _hoisted_11 = {
  key: 0,
  role: "alert",
  class: "failure"
};
const _hoisted_12 = {
  key: 1,
  role: "status"
};
const _hoisted_13 = {
  key: 2,
  class: "shell"
};
const _hoisted_14 = { class: "sidebar" };
const _hoisted_15 = { "aria-label": "管理菜单" };
const _hoisted_16 = ["aria-current", "onClick"];
const _hoisted_17 = { class: "workspace" };
const _hoisted_18 = { class: "topbar" };
const _hoisted_19 = { class: "breadcrumb" };
const _hoisted_20 = ["disabled"];
const _hoisted_21 = { class: "page" };
const _hoisted_22 = { class: "page-title" };
const _hoisted_23 = {
  key: 0,
  class: "failure",
  role: "alert"
};
const _hoisted_24 = {
  key: 0,
  class: "failure ingest-banner",
  role: "alert"
};
const _hoisted_25 = { class: "cards overview-cards" };
const _hoisted_26 = { class: "online-card" };
const _hoisted_27 = { class: "metric-label" };
const _hoisted_28 = { class: "metric-value" };
const _hoisted_29 = { class: "metric-label" };
const _hoisted_30 = { key: 0 };
const _hoisted_31 = { class: "metric-label" };
const _hoisted_32 = { class: "metric-value" };
const _hoisted_33 = {
  key: 1,
  class: "failure",
  role: "status"
};
const _hoisted_34 = {
  class: "ingest-panel ingest-dashboard",
  "aria-labelledby": "ingest-health-title"
};
const _hoisted_35 = { class: "panel-heading status-heading" };
const _hoisted_36 = { id: "ingest-health-title" };
const _hoisted_37 = { class: "trend-heading" };
const _hoisted_38 = { key: 0 };
const _hoisted_39 = {
  class: "trend-period",
  role: "group",
  "aria-label": "提交量时间范围"
};
const _hoisted_40 = ["aria-pressed", "onClick"];
const _hoisted_41 = { class: "volume-plot" };
const _hoisted_42 = {
  class: "plot-lines",
  "aria-hidden": "true"
};
const _hoisted_43 = {
  key: 0,
  class: "no-volume"
};
const _hoisted_44 = {
  class: "ingest-chart",
  role: "img",
  "aria-label": "每分钟提交量，颜色对应采集状态"
};
const _hoisted_45 = ["title"];
const _hoisted_46 = {
  class: "trend-times",
  "aria-hidden": "true"
};
const _hoisted_47 = {
  class: "ingest-legend",
  "aria-label": "采集状态图例"
};
const _hoisted_48 = {
  key: 1,
  class: "panel-empty",
  role: "status"
};
const _hoisted_49 = {
  class: "panel cache-health",
  "aria-labelledby": "cache-health-title"
};
const _hoisted_50 = { class: "cache-health-heading" };
const _hoisted_51 = { id: "cache-health-title" };
const _hoisted_52 = {
  key: 0,
  class: "config-path"
};
const _hoisted_53 = { class: "cache-columns" };
const _hoisted_54 = { class: "cache-capacity" };
const _hoisted_55 = { class: "cache-heading" };
const _hoisted_56 = ["aria-valuenow"];
const _hoisted_57 = {
  viewBox: "0 0 60 60",
  fill: "none",
  "stroke-width": "5",
  "aria-hidden": "true"
};
const _hoisted_58 = ["stroke-dasharray"];
const _hoisted_59 = { class: "ring-label" };
const _hoisted_60 = { class: "cache-retention" };
const _hoisted_61 = { class: "cache-heading" };
const _hoisted_62 = { key: 0 };
const _hoisted_63 = { class: "cache-metrics" };
const _hoisted_64 = { key: 0 };
const _hoisted_65 = { key: 0 };
const _hoisted_66 = {
  key: 1,
  class: "cache-empty",
  role: "status"
};
const _hoisted_67 = { class: "panel ingest-details" };
const _hoisted_68 = { class: "metric-grid" };
const _hoisted_69 = {
  key: 0,
  class: "paired-readings"
};
const _hoisted_70 = {
  key: 0,
  class: "capacity-view"
};
const _hoisted_71 = ["value", "aria-label"];
const _hoisted_72 = { key: 2 };
const _hoisted_73 = {
  key: 0,
  class: "panel table-panel ingest-stations",
  "aria-labelledby": "ingest-stations-title"
};
const _hoisted_74 = { class: "table-scroll" };
const _hoisted_75 = ["title"];
const _hoisted_76 = { class: "panel table-panel" };
const _hoisted_77 = { class: "panel-heading station-heading status-heading" };
const _hoisted_78 = {
  key: 0,
  class: "badge good"
};
const _hoisted_79 = {
  key: 1,
  class: "config-path"
};
const _hoisted_80 = {
  key: 0,
  role: "alert",
  class: "failure"
};
const _hoisted_81 = { class: "table-scroll live-table" };
const _hoisted_82 = { key: 0 };
const _hoisted_83 = ["colspan"];
const _hoisted_84 = {
  key: 2,
  class: "panel archive-volume",
  "aria-labelledby": "archive-title"
};
const _hoisted_85 = { class: "panel-heading" };
const _hoisted_86 = { id: "archive-title" };
const _hoisted_87 = {
  class: "trend-period",
  role: "group",
  "aria-label": "数据采集量时间范围"
};
const _hoisted_88 = ["aria-pressed", "onClick"];
const _hoisted_89 = {
  key: 0,
  role: "status"
};
const _hoisted_90 = {
  class: "archive-summary",
  "aria-live": "polite"
};
const _hoisted_91 = { class: "archive-plot" };
const _hoisted_92 = {
  class: "archive-axis",
  "aria-hidden": "true"
};
const _hoisted_93 = {
  key: 0,
  class: "no-volume"
};
const _hoisted_94 = ["aria-label"];
const _hoisted_95 = ["datetime"];
const _hoisted_96 = {
  class: "archive-tip",
  "aria-hidden": "true"
};
const _hoisted_97 = { class: "online-window" };
const _hoisted_98 = {
  key: 2,
  class: "panel-empty",
  role: "status"
};
const _hoisted_99 = {
  class: "settings-navigation",
  "aria-label": "系统设置分区"
};
const _hoisted_100 = ["aria-pressed", "onClick"];
const _hoisted_101 = {
  key: 0,
  class: "settings-unsaved",
  title: "有未保存的更改",
  "aria-label": "有未保存的更改"
};
const _hoisted_102 = {
  key: 0,
  class: "settings-content"
};
const _hoisted_103 = {
  class: "settings-metrics",
  "aria-label": "运行摘要"
};
const _hoisted_104 = { class: "panel settings-metric" };
const _hoisted_105 = { class: "settings-metric-value" };
const _hoisted_106 = { class: "config-path" };
const _hoisted_107 = {
  key: 0,
  class: "config-path"
};
const _hoisted_108 = {
  key: 1,
  class: "config-path"
};
const _hoisted_109 = {
  key: 2,
  class: "badge offline"
};
const _hoisted_110 = {
  key: 3,
  class: "badge warning"
};
const _hoisted_111 = { class: "panel settings-metric" };
const _hoisted_112 = { class: "settings-metric-value" };
const _hoisted_113 = { class: "config-path" };
const _hoisted_114 = { class: "config-path" };
const _hoisted_115 = {
  key: 0,
  class: "config-path"
};
const _hoisted_116 = { class: "panel settings-metric" };
const _hoisted_117 = { class: "settings-metric-value" };
const _hoisted_118 = {
  key: 0,
  class: "config-path"
};
const _hoisted_119 = {
  key: 1,
  class: "badge warning"
};
const _hoisted_120 = { class: "panel settings-metric" };
const _hoisted_121 = { class: "config-path" };
const _hoisted_122 = {
  class: "panel settings-archive-status",
  "aria-labelledby": "settings-target-status-title"
};
const _hoisted_123 = { class: "panel-heading settings-section-heading" };
const _hoisted_124 = {
  key: 0,
  class: "settings-switch-status",
  role: "status"
};
const _hoisted_125 = {
  key: 1,
  class: "settings-archive-cards"
};
const _hoisted_126 = { class: "config-path" };
const _hoisted_127 = {
  key: 0,
  class: "settings-archive-error"
};
const _hoisted_128 = { class: "config-path" };
const _hoisted_129 = { class: "settings-archive-metrics" };
const _hoisted_130 = {
  key: 0,
  class: "config-path"
};
const _hoisted_131 = {
  key: 0,
  class: "config-path"
};
const _hoisted_132 = {
  key: 0,
  class: "config-path"
};
const _hoisted_133 = {
  key: 2,
  class: "config-path"
};
const _hoisted_134 = { class: "settings-archive-details" };
const _hoisted_135 = {
  key: 2,
  class: "panel-empty"
};
const _hoisted_136 = { "aria-labelledby": "settings-buffer-title" };
const _hoisted_137 = { class: "panel-heading settings-section-heading" };
const _hoisted_138 = ["disabled"];
const _hoisted_139 = { "aria-labelledby": "settings-archive-title" };
const _hoisted_140 = { class: "panel-heading settings-section-heading" };
const _hoisted_141 = ["disabled"];
const _hoisted_142 = {
  key: 0,
  class: "settings-note"
};
const _hoisted_143 = {
  key: 1,
  class: "settings-note"
};
const _hoisted_144 = { class: "settings-actions" };
const _hoisted_145 = {
  key: 0,
  class: "failure",
  role: "alert"
};
const _hoisted_146 = {
  key: 1,
  class: "success-note",
  role: "status"
};
const _hoisted_147 = {
  key: 2,
  class: "settings-content"
};
const _hoisted_148 = ["disabled"];
const _hoisted_149 = { class: "settings-actions" };
const _hoisted_150 = {
  key: 0,
  class: "failure",
  role: "alert"
};
const _hoisted_151 = {
  key: 1,
  class: "failure",
  role: "alert"
};
const _hoisted_152 = ["disabled"];
const _hoisted_153 = { class: "settings-actions" };
const _hoisted_154 = {
  key: 0,
  class: "failure",
  role: "alert"
};
const _hoisted_155 = {
  key: 1,
  class: "success-note",
  role: "status"
};
const _hoisted_156 = {
  key: 3,
  class: "mqtt-layout"
};
const _hoisted_157 = { class: "panel-heading settings-section-heading" };
const _hoisted_158 = ["disabled"];
const _hoisted_159 = ["disabled"];
const _hoisted_160 = {
  key: 0,
  class: "settings-field-wide"
};
const _hoisted_161 = { key: 2 };
const _hoisted_162 = { class: "settings-field-wide" };
const _hoisted_163 = { class: "settings-note settings-field-wide" };
const _hoisted_164 = { class: "settings-actions" };
const _hoisted_165 = {
  key: 0,
  class: "failure",
  role: "alert"
};
const _hoisted_166 = {
  key: 1,
  class: "success-note",
  role: "status"
};
const _hoisted_167 = {
  key: 2,
  class: "failure",
  role: "alert"
};
const _hoisted_168 = {
  key: 3,
  class: "success-note",
  role: "status"
};
const _hoisted_169 = {
  key: 0,
  class: "panel mqtt-status-panel"
};
const _hoisted_170 = { class: "panel-heading" };
const _hoisted_171 = { class: "mqtt-state-line" };
const _hoisted_172 = {
  key: 0,
  class: "project-notice",
  role: "status"
};
const _hoisted_173 = { class: "panel project-layout" };
const _hoisted_174 = ["aria-busy"];
const _hoisted_175 = { class: "project-list-header" };
const _hoisted_176 = { class: "project-list-title" };
const _hoisted_177 = {
  key: 0,
  class: "project-count"
};
const _hoisted_178 = { key: 0 };
const _hoisted_179 = ["aria-pressed", "onClick"];
const _hoisted_180 = { class: "project-picker-icon" };
const _hoisted_181 = { class: "project-picker-label" };
const _hoisted_182 = {
  key: 1,
  class: "project-list-empty",
  role: "status"
};
const _hoisted_183 = {
  class: "project-summary",
  "aria-labelledby": "active-project-heading"
};
const _hoisted_184 = { class: "project-summary-header" };
const _hoisted_185 = { class: "project-identity" };
const _hoisted_186 = { class: "project-identity-icon" };
const _hoisted_187 = { id: "active-project-heading" };
const _hoisted_188 = { class: "project-identity-meta" };
const _hoisted_189 = {
  key: 0,
  class: "project-default"
};
const _hoisted_190 = { class: "project-buttons" };
const _hoisted_191 = { class: "project-summary-metrics" };
const _hoisted_192 = {
  class: "table-panel project-stations",
  "aria-labelledby": "project-stations-heading"
};
const _hoisted_193 = { class: "panel-heading project-station-tools" };
const _hoisted_194 = { class: "project-buttons" };
const _hoisted_195 = {
  key: 0,
  class: "failure",
  role: "alert"
};
const _hoisted_196 = { class: "project-buttons" };
const _hoisted_197 = {
  key: 1,
  class: "project-station-error"
};
const _hoisted_198 = { role: "alert" };
const _hoisted_199 = ["aria-busy"];
const _hoisted_200 = ["aria-label", "disabled", "onClick"];
const _hoisted_201 = { key: 0 };
const _hoisted_202 = {
  colspan: "3",
  class: "empty"
};
const _hoisted_203 = {
  key: 2,
  class: "pagination project-pagination"
};
const _hoisted_204 = {
  key: 0,
  class: "project-detail-footer"
};
const _hoisted_205 = {
  key: 1,
  class: "project-detail-empty"
};
const _hoisted_206 = {
  key: 0,
  class: "settings-navigation",
  "aria-label": "台站数据源"
};
const _hoisted_207 = ["aria-pressed"];
const _hoisted_208 = ["aria-pressed"];
const _hoisted_209 = { class: "panel-heading station-heading" };
const _hoisted_210 = {
  key: 0,
  class: "badge good"
};
const _hoisted_211 = {
  key: 0,
  class: "failure",
  role: "status"
};
const _hoisted_212 = ["value"];
const _hoisted_213 = { class: "file-batch-actions" };
const _hoisted_214 = { key: 0 };
const _hoisted_215 = {
  key: 2,
  class: "settings-note",
  role: "status"
};
const _hoisted_216 = {
  key: 3,
  class: "failure",
  role: "alert"
};
const _hoisted_217 = {
  key: 4,
  class: "project-file-filter"
};
const _hoisted_218 = { class: "badge" };
const _hoisted_219 = ["tabindex", "role", "aria-label"];
const _hoisted_220 = {
  key: 0,
  class: "file-actions-cell",
  scope: "col"
};
const _hoisted_221 = {
  key: 0,
  class: "file-actions-cell"
};
const _hoisted_222 = { class: "file-actions" };
const _hoisted_223 = {
  class: "file-action file-choice",
  "data-tooltip": "选择文件"
};
const _hoisted_224 = ["aria-label", "checked", "onChange"];
const _hoisted_225 = {
  class: "file-choice-mark",
  "aria-hidden": "true"
};
const _hoisted_226 = ["onClick"];
const _hoisted_227 = ["onClick"];
const _hoisted_228 = {
  key: 5,
  class: "empty",
  role: "status"
};
const _hoisted_229 = {
  key: 6,
  class: "pagination"
};
const _hoisted_230 = { class: "page-size" };
const _hoisted_231 = { key: 0 };
const _hoisted_232 = { key: 1 };
const _hoisted_233 = { class: "directory-tools" };
const _hoisted_234 = ["value"];
const _hoisted_235 = ["value"];
const _hoisted_236 = {
  class: "directory-path",
  "aria-label": "目录路径"
};
const _hoisted_237 = ["onClick"];
const _hoisted_238 = {
  key: 0,
  role: "status"
};
const _hoisted_239 = {
  key: 1,
  class: "failure",
  role: "alert"
};
const _hoisted_240 = {
  class: "directory-summary",
  role: "status"
};
const _hoisted_241 = { key: 0 };
const _hoisted_242 = { key: 0 };
const _hoisted_243 = ["onClick"];
const _hoisted_244 = { key: 1 };
const _hoisted_245 = {
  key: 0,
  class: "directory-tools"
};
const _hoisted_246 = { class: "wave-controls" };
const _hoisted_247 = { "aria-live": "polite" };
const _hoisted_248 = {
  key: 0,
  class: "wave-interval"
};
const _hoisted_249 = { class: "wave-controls" };
const _hoisted_250 = {
  class: "wave-control-group",
  role: "group",
  "aria-label": "归一化"
};
const _hoisted_251 = ["aria-pressed"];
const _hoisted_252 = ["aria-pressed"];
const _hoisted_253 = {
  class: "wave-control-group",
  role: "group",
  "aria-label": "幅值倍数"
};
const _hoisted_254 = ["disabled"];
const _hoisted_255 = { "aria-live": "polite" };
const _hoisted_256 = ["disabled"];
const _hoisted_257 = ["value"];
const _hoisted_258 = {
  key: 0,
  class: "wave-interval"
};
const _hoisted_259 = {
  key: 0,
  class: "wave-controls",
  role: "group",
  "aria-label": "波形分页"
};
const _hoisted_260 = ["disabled"];
const _hoisted_261 = { role: "status" };
const _hoisted_262 = ["disabled"];
const _hoisted_263 = {
  key: 1,
  class: "failure wave-file-errors",
  role: "alert"
};
const _hoisted_264 = ["aria-label", "disabled", "onClick"];
const _hoisted_265 = ["aria-busy"];
const _hoisted_266 = {
  key: 0,
  class: "wave-status",
  role: "status"
};
const _hoisted_267 = {
  key: 1,
  class: "wave-status",
  role: "alert"
};
const _hoisted_268 = {
  key: 1,
  class: "interactive-form"
};
const _hoisted_269 = {
  key: 0,
  class: "failure",
  role: "alert"
};
const _hoisted_270 = { class: "project-buttons" };
const _hoisted_271 = { key: 0 };
const _hoisted_272 = {
  key: 1,
  class: "failure",
  role: "alert"
};
const refreshSeconds = 20;
const statusTimeoutMs = 8e3;
const diskSampleKey = "sac-io-history-v1";
const realtimeRefreshSeconds = 3;
const blue = "var(--accent)";
const green = "#15a88f";
const projectStationPageSize = 25;
const wavePageSize = 8;
const directoryLimit = 100;
const _sfc_main = {
  __name: "App",
  setup(__props) {
    const ElDialog = /* @__PURE__ */ defineAsyncComponent(() => __vitePreload(() => import("./dialog.js"), true ? [] : void 0));
    const BeijingTime = /* @__PURE__ */ defineComponent({
      name: "BeijingTime",
      setup() {
        const format = new Intl.DateTimeFormat("zh-CN", {
          timeZone: "Asia/Shanghai",
          year: "numeric",
          month: "2-digit",
          day: "2-digit",
          hour: "2-digit",
          minute: "2-digit",
          second: "2-digit",
          hourCycle: "h23"
        });
        const now = /* @__PURE__ */ ref(format.format());
        const timer2 = setInterval(() => {
          now.value = format.format();
        }, 1e3);
        onBeforeUnmount(() => clearInterval(timer2));
        return () => h("span", { class: "beijing-time" }, [
          h(clock_default, { "aria-hidden": "true" }),
          `北京时间 ${now.value}`
        ]);
      }
    });
    const MetricTrend = /* @__PURE__ */ defineComponent({
      name: "MetricTrend",
      props: {
        rows: { type: Array, required: true },
        metric: { type: Object, required: true }
      },
      setup(props) {
        const cursor = /* @__PURE__ */ ref(null);
        watch(() => props.metric.id, () => {
          cursor.value = null;
        });
        const clock = new Intl.DateTimeFormat("zh-CN", {
          timeZone: "Asia/Shanghai",
          hour: "2-digit",
          minute: "2-digit",
          second: "2-digit",
          hourCycle: "h23"
        });
        function stamp(i) {
          const text = clock.format(props.rows[i].minute * 1e3);
          return props.metric.live ? text : text.slice(0, 5);
        }
        const values = computed(() => props.metric.lines.map(([key]) => props.rows.map((r) => r.sample?.[key])));
        const peak = computed(() => Math.max(-1, ...values.value.flat().filter(Number.isFinite)));
        const ceiling = computed(() => {
          const max = peak.value;
          if (max <= 2) return 2;
          const unit = 2 * 10 ** Math.max(0, Math.floor(Math.log10(max)) - 1);
          return Math.ceil(max / unit) * unit;
        });
        const x = (i) => 1e3 * i / Math.max(1, props.rows.length - 1);
        const y = (value) => 100 - 100 * value / ceiling.value;
        const curves = computed(() => values.value.map((points) => {
          const runs = [];
          points.forEach((value, i) => {
            if (!Number.isFinite(value)) return;
            if (!Number.isFinite(points[i - 1])) runs.push([]);
            runs.at(-1).push([x(i), y(value)]);
          });
          return runs.map((run) => ({
            line: run.join(" "),
            fill: run[0][0] + ",100 " + run.join(" ") + " " + run.at(-1)[0] + ",100",
            end: run.at(-1)
          }));
        }));
        function inspect(event) {
          const box = event.currentTarget.getBoundingClientRect();
          cursor.value = Math.round(Math.max(0, Math.min(1, (event.clientX - box.left) / box.width)) * (props.rows.length - 1));
        }
        function step(n) {
          cursor.value = Math.max(0, Math.min(props.rows.length - 1, (cursor.value ?? props.rows.length - 1) + n));
        }
        const current = computed(() => Math.min(cursor.value ?? props.rows.length - 1, props.rows.length - 1));
        const reading = computed(() => props.metric.lines.map(([, label], i) => {
          const v = values.value[i][current.value];
          return label + " " + (Number.isFinite(v) ? props.metric.format(v) : "—");
        }).join(" · "));
        function navigate2(event) {
          switch (event.key) {
            case "ArrowLeft":
              step(-1);
              break;
            case "ArrowRight":
              step(1);
              break;
            case "Home":
              cursor.value = 0;
              break;
            case "End":
              cursor.value = props.rows.length - 1;
              break;
            default:
              return;
          }
          event.preventDefault();
        }
        function clearCursor() {
          cursor.value = null;
        }
        function drawBars() {
          const width = 700 / props.rows.length;
          return values.value[0].map((v, i) => {
            if (!Number.isFinite(v)) return null;
            const height = Math.max(4, 100 - y(v));
            return h("rect", {
              x: x(i) - width / 2,
              y: 100 - height,
              width,
              height,
              rx: 2,
              fill: props.metric.lines[0][2],
              opacity: v ? 0.85 : 0.25
            });
          });
        }
        function drawSeries(runs, i) {
          return h("g", { style: { color: props.metric.lines[i][2] } }, runs.flatMap((run) => [
            h("polygon", { points: run.fill, fill: "currentColor", opacity: 0.09 }),
            h("polyline", {
              points: run.line,
              stroke: "currentColor",
              "stroke-width": 1.6,
              fill: "none",
              "stroke-linejoin": "round",
              "stroke-dasharray": i ? "6 3" : void 0
            })
          ]));
        }
        function drawEndpoints(runs, i) {
          return runs.map(({ end }) => h("i", {
            class: "dot",
            style: { left: end[0] / 10 + "%", top: end[1] + "%", background: props.metric.lines[i][2] }
          }));
        }
        function plot() {
          const label = stamp(current.value) + "　" + reading.value;
          return h("div", {
            class: "plot",
            role: "slider",
            tabindex: 0,
            "aria-label": props.metric.title + "，左右键查看数据",
            "aria-valuemin": 0,
            "aria-valuemax": props.rows.length - 1,
            "aria-valuenow": current.value,
            "aria-valuetext": label,
            onPointermove: inspect,
            onPointerdown: inspect,
            onPointerleave: clearCursor,
            onFocus: () => {
              cursor.value = current.value;
            },
            onBlur: clearCursor,
            onKeydown: navigate2
          }, [
            h("svg", { viewBox: "0 0 1000 100", preserveAspectRatio: "none", "aria-hidden": true }, [
              h("path", { d: "M0 100H1000", stroke: "#dbe3ef", "stroke-dasharray": "4 4" }),
              ...props.metric.bars ? drawBars() : curves.value.map(drawSeries)
            ]),
            ...props.metric.bars ? [] : curves.value.flatMap(drawEndpoints),
            cursor.value != null && h("div", { class: "guide", style: { left: x(current.value) / 10 + "%" } }),
            cursor.value != null && h("output", { class: { right: current.value > props.rows.length / 2 } }, label)
          ]);
        }
        return () => h("figure", { class: "metric-trend", "aria-label": props.metric.title + "历史" }, [
          peak.value < 0 ? h("div", { class: "trend-empty" }, props.metric.empty || "等待统计数据…") : h("div", { class: "trend-body" }, [plot()])
        ]);
      }
    });
    const StationFilters = /* @__PURE__ */ defineComponent({
      name: "StationFilters",
      props: { label: String, search: String, filter: String },
      emits: ["update:search", "update:filter"],
      setup(props, { emit: emit2 }) {
        const choices = [["all", "全部"], ["online", "在线"], ["offline", "离线"]];
        return () => h("div", { class: "filters station-filters" }, [
          h(ElInput, {
            modelValue: props.search,
            "onUpdate:modelValue": (value) => emit2("update:search", value),
            prefixIcon: search_default,
            placeholder: "搜索台网、台站或分量",
            "aria-label": props.label,
            clearable: true
          }),
          h(
            "div",
            { class: "choices", role: "group", "aria-label": "在线状态筛选" },
            choices.map(([key, label]) => h("button", {
              key,
              type: "button",
              "aria-pressed": props.filter === key,
              onClick: () => emit2("update:filter", key)
            }, label))
          )
        ]);
      }
    });
    const nav = [
      ["overview", "运行总览", grid_default],
      ["projects", "项目管理", folder_opened_default],
      ["stations", "台站状态", connection_default],
      ["files", "SAC 文件", document_default],
      ["storage", "系统设置", setting_default]
    ];
    const columns = {
      stations: [["station", "台站编号"], ["project_names", "项目"], ["status", "状态"], ["network", "网络"], ["station_group", "台站组"], ["channels", "分量"], ["sample_rates_hz", "采样率"], ["files", "SAC 文件数"], ["latest", "最新波形时间"], ["seen", "最新数据时间"]],
      live: [["station", "台站编号"], ["network", "网络"], ["station_group", "台站组"], ["channels", "分量"], ["sample_rates_hz", "采样率"], ["files", "SAC 文件数"], ["latest", "最新波形时间"], ["seen", "最新数据时间"]],
      files: [["name", "文件名"], ["project", "项目"], ["station", "台站编号"], ["channel", "分量"], ["sample_rate_hz", "采样率"], ["start", "波形开始时间"], ["points", "归档总点数"], ["recorded_points", "有效点数"], ["missing", "缺失点数"], ["size", "大小"]]
    };
    const archivePhases = { checking: "检测中", processing: "检查并转存", idle: "等待下次检查", retry: "待重试", stalled: "长时间未响应" };
    const chinaDate = (daysAgo = 0, now = Date.now()) => new Date(now + 8 * 36e5 - daysAgo * 864e5).toISOString().slice(0, 10);
    const live = /* @__PURE__ */ ref(null);
    const liveError = /* @__PURE__ */ ref("");
    const stationDetailsFailed = /* @__PURE__ */ ref(false);
    const stationDetailsUpdated = /* @__PURE__ */ ref(0);
    function updateStationDetails(stations) {
      state.stations = stations;
      stationDetailsUpdated.value = Date.now();
      stationDetailsFailed.value = false;
    }
    const liveLoading = /* @__PURE__ */ ref(false);
    const ingestHealth = /* @__PURE__ */ shallowRef(null);
    const diskIO = computed(() => ingestHealth.value?.disk_io);
    const diskSamples = /* @__PURE__ */ shallowRef([]);
    const healthUpdated = /* @__PURE__ */ ref(0);
    const diskRates = computed(() => diskSamples.value.at(-1)?.sample);
    const ingestHealthUnavailable = /* @__PURE__ */ ref(false);
    const mqtt = /* @__PURE__ */ shallowRef(null);
    const mqttUnavailable = /* @__PURE__ */ ref(false);
    const cards = computed(() => {
      const data = state.overview || {};
      return [
        ["接入台站", cacheCount(data.stations), "台", monitor_default],
        ["今日归档", data.today_bytes == null ? null : size(data.today_bytes), "", box_default],
        ["SAC 文件", cacheCount(data.files), "个", document_default]
      ];
    });
    const seenFormat = new Intl.DateTimeFormat("zh-CN", { timeZone: "Asia/Shanghai", dateStyle: "short", timeStyle: "medium" });
    const archiveDays = /* @__PURE__ */ ref(7);
    const archiveTrend = computed(() => {
      const overview = state.overview;
      if (!overview?.archive_updated) return null;
      const end = Date.parse(overview.archive_updated);
      const entries = new Map((overview.trend || []).map((row) => [row.day, Number(row.bytes)]));
      const days = Array.from({ length: archiveDays.value }, (_, i) => {
        const day = chinaDate(archiveDays.value - i - 1, end);
        return { day, bytes: entries.get(day) || 0 };
      });
      const total = days.reduce((sum, row) => sum + row.bytes, 0);
      const peak = Math.max(...days.map((row) => row.bytes));
      const scale = Math.max(4, Math.ceil(peak / 4) * 4);
      return { days, total, peak, scale };
    });
    const stationFilter = /* @__PURE__ */ ref("all");
    const stationSearch = /* @__PURE__ */ ref("");
    const stationSource = /* @__PURE__ */ ref("mqtt");
    const jopensStations = /* @__PURE__ */ ref(null);
    const stationPage = /* @__PURE__ */ ref(1);
    const pageSizes = [100, 200, 500, 1e3];
    const stationPageSize = /* @__PURE__ */ ref(200);
    const stationLive = computed(() => live.value?.preview === false ? live.value : null);
    const stationKey = ({ station, network, station_group }) => JSON.stringify([station, network, station_group]);
    const liveRows = computed(() => {
      const archived = new Map((state.stations || []).map((row) => [stationKey(row), row]));
      return (live.value?.items || []).map((row) => ({ ...archived.get(stationKey(row)), ...row }));
    });
    const stationProjectNames = computed(() => {
      const projects = /* @__PURE__ */ new Map();
      for (const { station, project_name } of state.stationProjects?.assignments || []) {
        if (!projects.has(station)) projects.set(station, []);
        projects.get(station).push(project_name);
      }
      return projects;
    });
    function projectsForStation(station) {
      return stationProjectNames.value.get(station)?.join("、") ?? state.stationProjects?.default_project_name;
    }
    const stationRows = computed(() => {
      const byStation = /* @__PURE__ */ new Map();
      for (const row of state.stations || []) {
        byStation.set(stationKey(row), { ...row, status: stationLive.value ? "offline" : null });
      }
      for (const row of stationLive.value?.items || []) {
        const key = stationKey(row);
        const archived = byStation.get(key);
        byStation.set(key, { ...archived, ...row, seen: Math.max(row.seen, archived?.seen ?? 0), status: "online" });
      }
      const search = stationSearch.value.trim().toUpperCase();
      return [...byStation.entries()].filter(([, row]) => stationFilter.value === "all" || row.status === stationFilter.value).filter(([, row]) => !search || [row.network, row.station, row.station_group, row.channels].join(".").toUpperCase().includes(search)).sort(([a], [b]) => a.localeCompare(b)).map(([, row]) => ({
        ...row,
        project_names: projectsForStation(row.station)
      }));
    });
    const stationPageCount = computed(() => Math.max(1, Math.ceil(stationRows.value.length / stationPageSize.value)));
    const shownStationRows = computed(() => {
      const start = (stationPage.value - 1) * stationPageSize.value;
      return stationRows.value.slice(start, start + stationPageSize.value);
    });
    const rows = computed(() => {
      if (page.value === "stations") return shownStationRows.value;
      return state.files?.items || [];
    });
    const ingestHistory = computed(() => ingestHealth.value?.history ?? []);
    const ingestLatest = computed(() => {
      const latest = ingestHealth.value?.latest;
      return latest && latest.minute === ingestHealth.value.window_end_minute ? latest : {};
    });
    const ingestMissing = computed(() => ingestHistory.value.length > 0 && ingestLatest.value.minute == null);
    const ingestAlert = computed(() => !ingestMissing.value && Boolean(ingestHealth.value?.alert));
    const ingestStall = computed(() => !ingestMissing.value && Boolean(ingestHealth.value?.stall));
    const ingestStations = computed(() => ingestHealth.value?.stations ?? []);
    const trendMinutes = /* @__PURE__ */ ref(60);
    const visibleMinutes = computed(() => ingestBars.value.slice(-trendMinutes.value));
    const ingestPeak = computed(() => Math.max(0, ...visibleMinutes.value.map((row) => Number(row.submitted) || 0)));
    const trendTicks = computed(() => {
      const rows2 = visibleMinutes.value;
      if (rows2.length <= 5) return rows2.map((row) => row.minute);
      return Array.from({ length: 5 }, (_, i) => rows2[Math.round(i * (rows2.length - 1) / 4)].minute);
    });
    const ingestBar = (row) => `${Math.max(["warning", "danger"].includes(row.color) ? 12 : 4, 100 * (Number(row.submitted) || 0) / Math.max(1, ingestPeak.value))}%`;
    const ingestLabels = { good: "正常", warning: "异常或偏高", danger: "丢弃报文", idle: "无提交", missing: "统计缺失" };
    const ingestTypicalVolume = computed(() => {
      const counts = ingestHistory.value.map((row) => Number(row.submitted)).filter((count) => count > 0).sort((a, b) => a - b);
      if (counts.length < 5) return 0;
      return (counts[Math.floor((counts.length - 1) / 2)] + counts[Math.floor(counts.length / 2)]) / 2;
    });
    function ingestStatus(row) {
      const submitted = Number(row.submitted) || 0;
      const typical = ingestTypicalVolume.value;
      const queueLimit = ingestHealth.value?.queue_warn_bytes ?? 64 * 1024 ** 2;
      const waitLimit = ingestHealth.value?.push_warn_ms ?? 500;
      if (row.dropped > 0 || row.layout_overflow > 0) return { color: "danger", label: "丢弃报文" };
      const warnings = [];
      if (row.empty_payload > 0) warnings.push("空报文");
      if (row.queue_bytes >= queueLimit) warnings.push("写入队列积压");
      if (row.push_max_ms >= waitLimit) warnings.push("入队等待偏高");
      if (row.invalid > 0) warnings.push("解码失败");
      if (submitted > 0 && row.stale >= submitted * 0.05) warnings.push("时间越界偏多");
      if (typical > 0 && submitted >= typical * 1.5) warnings.push("提交量偏高");
      if (warnings.length) return { color: "warning", label: warnings.join("、") };
      const color = submitted > 0 ? "good" : "idle";
      return { color, label: ingestLabels[color] };
    }
    function minuteTimeline(history2) {
      const end = ingestHealth.value?.window_end_minute;
      if (!history2.length || end == null) return [];
      const byMinute = new Map(history2.map((row) => [row.minute, row]));
      const count = ingestHealth.value?.window_minutes ?? 60;
      return Array.from({ length: count }, (_, i) => {
        const minute = end - (count - 1 - i) * 60;
        return { minute, sample: byMinute.get(minute) };
      });
    }
    const ingestTimeline = computed(() => minuteTimeline(ingestHistory.value));
    const ingestBars = computed(() => ingestTimeline.value.map(({ minute, sample }) => sample ? { ...sample, ...ingestStatus(sample) } : { minute, color: "missing", label: ingestLabels.missing }));
    const cacheCurrent = computed(() => ingestHealth.value?.frame_cache?.current);
    const cacheHistory = computed(() => ingestHealth.value?.frame_cache?.history ?? []);
    const cacheTimeline = computed(() => minuteTimeline(cacheHistory.value));
    const retentionMetric = {
      id: "retention",
      title: "缓存留存时长",
      format: cacheDuration,
      lines: [["span_seconds", "实际留存", "#0d9c89"]],
      empty: "等待留存记录…"
    };
    const cacheMinute = computed(() => {
      const row = cacheHistory.value[0];
      const minute = Math.floor((cacheCurrent.value?.updated_at ?? 0) / 60) * 60;
      return row && row.minute >= minute - 60 ? row : void 0;
    });
    const cacheUsage = computed(() => cacheCurrent.value?.capacity_bytes ? Math.min(100, 100 * cacheCurrent.value.bytes / cacheCurrent.value.capacity_bytes) : 0);
    const mqttIndicator = computed(() => {
      if (mqttUnavailable.value) return { text: "不可用", tone: "neutral" };
      if (!mqtt.value) return { text: "查询中…", tone: "neutral" };
      if (mqtt.value.enabled === false) return { text: "已暂停", tone: "neutral" };
      if (mqtt.value.subscribed) return { text: "已连接", detail: "订阅就绪", tone: "good" };
      if (mqtt.value.phase === "failed") return { text: "连接失败", tone: "offline" };
      return { text: "连接中", tone: "warning" };
    });
    function size(n) {
      if (n == null) return "—";
      const index = n > 0 ? Math.min(4, Math.floor(Math.log(n) / Math.log(1024))) : 0;
      return `${(n / 1024 ** index).toFixed(index ? 1 : 0)} ${["B", "KiB", "MiB", "GiB", "TiB"][index]}`;
    }
    const minuteFormat = new Intl.DateTimeFormat("zh-CN", { timeZone: "Asia/Shanghai", hour: "2-digit", minute: "2-digit" });
    const minuteLabel = (value) => minuteFormat.format(new Date(Number(value) * 1e3));
    const cacheUpdateFormat = new Intl.DateTimeFormat("zh-CN", { timeZone: "Asia/Shanghai", hour: "2-digit", minute: "2-digit", second: "2-digit" });
    const cacheCount = (value) => value == null ? "—" : value.toLocaleString("zh-CN");
    function cacheDuration(value) {
      if (value == null) return "—";
      const minutes = Math.floor(value / 60);
      const seconds = value % 60;
      if (minutes >= 100) return [Math.floor(minutes / 60), minutes % 60, seconds].map((n) => String(n).padStart(2, "0")).join(":");
      return minutes ? `${minutes} 分 ${seconds} 秒` : `${seconds} 秒`;
    }
    const rate = (n) => Number.isFinite(n) ? size(n) + "/s" : "—";
    const ingestCharts = computed(() => {
      const m = ingestLatest.value;
      const io = diskIO.value;
      const count = cacheCount;
      const usage = (used, limit) => Number.isFinite(used) && limit > 0 ? 100 * used / limit : null;
      const ratio = (used, limit) => used + " / " + limit;
      return [
        { id: "volume", title: "每分钟提交 / 写入", format: count, lines: [["submitted", "每分钟提交", blue], ["written", "每分钟写入", green]] },
        { id: "loss", warning: m.empty_payload > 0 || m.dropped > 0, title: "丢弃报文 / 空报文", format: count, lines: [["dropped", "丢弃报文", "#da5147"], ["empty_payload", "空报文", "#d58a19"]], danger: ingestAlert.value },
        { id: "wait", bars: true, title: "入队等待（最大）", format: (n) => n + " ms", lines: [["push_max_ms", "最大等待", blue]], danger: ingestStall.value },
        { id: "invalid", warning: m.invalid > 0 || m.stale > 0, title: "解码失败 / 时间越界", format: count, lines: [["invalid", "解码失败", "#d58a19"], ["stale", "时间越界", blue]] },
        {
          id: "queue",
          usage: usage(m.queue_bytes, ingestHealth.value?.queue_capacity),
          title: "写入队列积压",
          format: size,
          lines: [["queue_bytes", "队列积压", blue]],
          value: ratio(size(m.queue_bytes), size(ingestHealth.value?.queue_capacity)),
          note: "内存待写 " + ratio(size(ingestHealth.value?.pending_bytes), size(ingestHealth.value?.buffer_limit))
        },
        {
          id: "sync",
          bars: true,
          title: "SAC 文件保存",
          live: true,
          format: count,
          lines: [["syncs_last_minute", "近一分钟保存次数", green]],
          value: "近 1 分钟 " + count(io?.syncs_last_minute) + " 次",
          note: io && "繁忙时写入周期 " + io.delay_seconds + " 秒"
        },
        {
          id: "handles",
          usage: usage(io?.handles, io?.limit),
          title: "SAC 文件复用",
          live: true,
          format: count,
          lines: [["handles", "打开的文件数", blue]],
          value: ratio(count(io?.handles), count(io?.limit)),
          note: io && io.hits + io.misses ? "复用率 " + (100 * io.hits / (io.hits + io.misses)).toFixed(1) + "%" : ""
        },
        {
          id: "io",
          title: "进程磁盘读写",
          live: true,
          format: rate,
          lines: [["read", "磁盘读取", blue], ["write", "磁盘写入", green]],
          empty: io?.sample_ms ? "等待下一次采样…" : "当前系统暂无读写速率"
        }
      ].map((chart) => {
        const sample = chart.live ? diskRates.value : m;
        const values = chart.lines.map(([key]) => sample?.[key] == null ? "—" : chart.format(sample[key]));
        const flagged = chart.lines.map(([key]) => (chart.warning || chart.danger) && sample?.[key] > 0);
        return { ...chart, flagged, values: chart.value ? [chart.value] : values };
      });
    });
    function sampleDisk(after) {
      if (!after) {
        diskSamples.value = [];
        return;
      }
      const minute = Math.floor(Date.now() / (1e3 * realtimeRefreshSeconds)) * realtimeRefreshSeconds;
      let rows2 = diskSamples.value;
      if (!rows2.length) {
        try {
          const saved = JSON.parse(sessionStorage.getItem(diskSampleKey));
          if (Array.isArray(saved)) rows2 = saved.filter((r) => Number.isFinite(r?.minute) && r.sample);
        } catch {
        }
      }
      const recent = new Map(rows2.filter((r) => r.minute > minute - 300 && r.minute <= minute).map((r) => [r.minute, r.sample]));
      const before = Array.from(recent.values()).at(-1);
      const seconds = (after.sample_ms - before?.sample_ms) / 1e3;
      const valid = seconds > 0 && seconds <= realtimeRefreshSeconds * 2;
      const perSecond = (key) => valid && Number.isFinite(after[key]) && Number.isFinite(before[key]) && after[key] >= before[key] ? Math.round((after[key] - before[key]) / seconds) : null;
      const sample = { ...after, read: perSecond("read_bytes"), write: perSecond("write_bytes") };
      if (before && after.sample_ms && before.sample_ms === after.sample_ms) {
        sample.read = before.read;
        sample.write = before.write;
      }
      recent.set(minute, sample);
      diskSamples.value = Array.from({ length: 300 / realtimeRefreshSeconds }, (_, i) => {
        const t = minute - 300 + (i + 1) * realtimeRefreshSeconds;
        return { minute: t, sample: recent.get(t) };
      });
      try {
        sessionStorage.setItem(diskSampleKey, JSON.stringify(diskSamples.value.filter((r) => r.sample)));
      } catch {
      }
    }
    function show(value, key) {
      if (key === "missing") return value == null || value < 0 ? "—" : value;
      if (["bytes", "size"].includes(key)) return size(value);
      if (key === "seen" && !value) return "—";
      if (!value && value !== 0) return "—";
      if (["seen", "latest", "start"].includes(key)) {
        return seenFormat.format(new Date(typeof value === "number" ? value * 1e3 : value));
      }
      return value;
    }
    const stationClock = new Intl.DateTimeFormat("sv-SE", {
      timeZone: "Asia/Shanghai",
      dateStyle: "short",
      timeStyle: "medium"
    });
    function stationTime(value, ns) {
      if (typeof ns === "string" && /^\d{10,}$/.test(ns)) {
        return stationClock.format(Number(ns.slice(0, -9)) * 1e3) + "." + ns.slice(-9, -3);
      }
      if (!value) return "—";
      const time = new Date(typeof value === "number" ? value * 1e3 : value);
      const fraction = String(value).match(/\.(\d{1,6})/)?.[1] || "";
      return stationClock.format(time) + "." + fraction.padEnd(6, "0");
    }
    function showCell(row, key) {
      if (key === "latest") return stationTime(row.latest, row.last_sample_ns);
      if (key === "seen") return stationTime(row.seen, row.seen_ns);
      if (key === "project" && row.project_deleted) return `${row.project}（已删除）`;
      if (key === "sample_rates_hz" && row[key]) return `${row[key]} Hz`;
      if (key === "sample_rate_hz") {
        const rate2 = 1 / row.delta;
        return Number.isFinite(rate2) && rate2 > 0 ? `${Number(rate2.toPrecision(6))} Hz` : "—";
      }
      if (key === "recorded_points") {
        return row.missing != null && row.missing >= 0 && row.points >= row.missing ? row.points - row.missing : "—";
      }
      return show(row[key], key);
    }
    const form = /* @__PURE__ */ reactive({ id: "", originalId: "", name: "", numberEditable: false });
    const canSaveProject = computed(() => !!form.id.trim() && !!form.name.trim() && (form.id.trim() !== form.originalId || form.name.trim() !== form.originalName));
    const dialogTitle = computed(() => ({ wave: "SAC 波形（北京时间）", "project-delete": "删除项目" })[dialog.value] || (form.originalId ? "编辑项目" : "新增项目"));
    const projectFormError = /* @__PURE__ */ ref("");
    const savingProject = /* @__PURE__ */ ref(false);
    const selectedProjectId = /* @__PURE__ */ ref("");
    const projectSearch = /* @__PURE__ */ ref("");
    const projectNotice = /* @__PURE__ */ ref("");
    const filteredProjects = computed(() => {
      const term = projectSearch.value.trim().toLowerCase();
      return (state.projects ?? []).filter(({ id, name }) => id.toLowerCase().includes(term) || name.toLowerCase().includes(term));
    });
    const activeProject = computed(() => {
      const projects = state.projects || [];
      return projects.find((project) => project.id === selectedProjectId.value) ?? projects[0];
    });
    const activeProjectId = computed(() => page.value === "projects" && authorization.value ? activeProject.value?.id : void 0);
    const projectStations = /* @__PURE__ */ shallowRef(null);
    const projectStationsLoading = /* @__PURE__ */ ref(false);
    const projectStationSearch = /* @__PURE__ */ ref("");
    const projectStationError = /* @__PURE__ */ ref("");
    const savingProjectStation = /* @__PURE__ */ ref(false);
    const stationForm = /* @__PURE__ */ reactive({ mode: "", station: "", name: "", error: "" });
    const stationEditor = /* @__PURE__ */ ref(null);
    const projectStationPage = /* @__PURE__ */ ref(1);
    const filteredProjectStations = computed(() => {
      const search = projectStationSearch.value.trim().toUpperCase();
      return (projectStations.value ?? []).filter(({ station, name }) => station.toUpperCase().includes(search) || name.toUpperCase().includes(search));
    });
    const projectStationPageCount = computed(() => Math.max(1, Math.ceil(filteredProjectStations.value.length / projectStationPageSize)));
    const shownProjectStations = computed(() => {
      const start = (projectStationPage.value - 1) * projectStationPageSize;
      return filteredProjectStations.value.slice(start, start + projectStationPageSize);
    });
    const filter = /* @__PURE__ */ ref("");
    const fileFrom = /* @__PURE__ */ ref(chinaDate(6));
    const fileTo = /* @__PURE__ */ ref(chinaDate());
    const fileHour = /* @__PURE__ */ ref("");
    const fileHours = Array.from({ length: 24 }, (_, hour) => String(hour).padStart(2, "0"));
    const fileQuery = /* @__PURE__ */ ref({ q: "", from: fileFrom.value, to: fileTo.value, hour: fileHour.value });
    const fileCursors = /* @__PURE__ */ ref([""]);
    const filePageSize = /* @__PURE__ */ ref(200);
    const filePageCount = computed(() => state.files?.total == null ? null : Math.ceil(state.files.total / filePageSize.value));
    let fileTotalUpdatedAt = 0;
    const waveRows = /* @__PURE__ */ shallowRef([]);
    const waveChoices = /* @__PURE__ */ shallowRef([]);
    const downloadingFiles = /* @__PURE__ */ ref(false);
    let batchRequest;
    const batchIndex = /* @__PURE__ */ ref(0);
    const batchError = /* @__PURE__ */ ref("");
    const selectedBytes = computed(() => waveChoices.value.reduce((n, row) => n + row.size, 0));
    const batches = computed(() => {
      const groups = [];
      let bytes = 0;
      for (const row of waveChoices.value) {
        if (!groups.length || bytes + row.size > 512 * 1024 ** 2 || groups.at(-1).length >= 1e3) {
          groups.push([]);
          bytes = 0;
        }
        groups.at(-1).push(row);
        bytes += row.size;
      }
      return groups;
    });
    const waveChoiceIDs = computed(() => new Set(waveChoices.value.map((row) => row.id)));
    const canCompareWaves = computed(() => waveChoices.value.length > 1);
    const waveTraces = /* @__PURE__ */ shallowRef([]);
    const waveFailures = /* @__PURE__ */ shallowRef([]);
    const waveBox = /* @__PURE__ */ ref(null);
    const waveNormalization = /* @__PURE__ */ ref("station");
    const waveGain = /* @__PURE__ */ ref(1);
    const waveCalibration = /* @__PURE__ */ ref("");
    const countsPerMV = computed(() => {
      const value = Number(waveCalibration.value);
      return Number.isFinite(value) && value > 0 ? value : null;
    });
    const waveInterval = /* @__PURE__ */ ref(40);
    const waveSampling = /* @__PURE__ */ ref("decimate");
    const waveError = /* @__PURE__ */ ref("");
    const waveLoading = /* @__PURE__ */ ref(false);
    const wavePage = /* @__PURE__ */ ref(1);
    const wavePageCount = computed(() => Math.ceil(waveRows.value.length / wavePageSize));
    const effectiveIntervals = computed(() => [...new Set(waveTraces.value.map(({ trace }) => Number(trace.interval_ms.toFixed(2))))].sort((a, b) => a - b));
    const emptySettingsForm = () => ({
      storage: "",
      archive_targets: [],
      archivetime: "",
      mqtt_max_past: "",
      MemoryCache: "",
      io_profile: "standard",
      archive_mib_s: 0,
      mqtt_queue_mib: "",
      jopens_queue_packets: "",
      mqtt_broker: "",
      mqtt_username: "",
      mqtt_password: "",
      mqtt_client_id: "",
      mqtt_keep_alive_seconds: 30,
      mqtt_reconnect_seconds: 3,
      qos: 1,
      topics: ""
    });
    const settingsForm = /* @__PURE__ */ reactive(emptySettingsForm());
    const settingsSection = /* @__PURE__ */ ref("runtime");
    const hourReview = /* @__PURE__ */ ref(null);
    const settingsNavigation = [["runtime", "运行状态", monitor_default], ["storage", "存储设置", box_default], ["mqtt", "MQTT 设置", connection_default], ["jopens", "JOPENS", data_line_default], ["service", "服务与账号", setting_default]];
    const serviceFields = {
      id: "服务 ID",
      listen: "监听地址",
      database: "SQLite 数据库绝对路径",
      online: "在线判定时长",
      project: "采集项目",
      max_future: "允许超前时长"
    };
    const serviceForm = /* @__PURE__ */ reactive({});
    const mqttAdvanced = /* @__PURE__ */ ref(false);
    const endpoint = /* @__PURE__ */ reactive(parseEndpoint(""));
    function parseEndpoint(address) {
      if (!address) return { host: "", port: "1883", tls: false };
      const match = address.match(/^(?:(tcp|mqtt|ssl|tls|mqtts|mqtt\+ssl|tcps):\/\/)?(\[[^\]]+\]|[^:/?#@\s]*):(\d+)\/?$/i);
      if (!match) return null;
      return { host: match[2] || "127.0.0.1", port: match[3], tls: !!match[1] && !/^(tcp|mqtt)$/i.test(match[1]) };
    }
    const mqttAddress = computed(() => {
      if (mqttAdvanced.value) return settingsForm.mqtt_broker.trim();
      const host = endpoint.host.trim();
      if (!host) return "";
      const saved = parseEndpoint(settingsForm.mqtt_broker);
      if (saved && saved.host === host && saved.port === endpoint.port && saved.tls === endpoint.tls) return settingsForm.mqtt_broker;
      const name = host.includes(":") && !host.startsWith("[") ? "[" + host + "]" : host;
      return (endpoint.tls ? "tls://" : "tcp://") + name + ":" + endpoint.port;
    });
    function switchEndpointMode() {
      if (mqttAdvanced.value) {
        const parsed = parseEndpoint(mqttAddress.value);
        if (!parsed) {
          probe.error = "当前地址使用完整地址模式。请先改为 TCP / TLS 地址或清空地址。";
          return;
        }
        Object.assign(endpoint, parsed);
      } else settingsForm.mqtt_broker = mqttAddress.value;
      probe.error = "";
      mqttAdvanced.value = !mqttAdvanced.value;
    }
    function changeTLS() {
      if (endpoint.port === (endpoint.tls ? "1883" : "8883")) endpoint.port = endpoint.tls ? "8883" : "1883";
      markSettingsDirty("mqtt");
    }
    function mqttTransport(address) {
      if (!address) return "—";
      if (/^unix:/i.test(address)) return "Unix Socket";
      if (/^wss?:/i.test(address)) return /^wss:/i.test(address) ? "WebSocket + TLS" : "WebSocket";
      return /^(ssl|tls|mqtts|mqtt\+ssl|tcps):/i.test(address) ? "TCP + TLS" : "TCP";
    }
    const mqttTopics = computed(() => settingsForm.topics.split(/\r?\n/).map((t) => t.trim()).filter(Boolean));
    const defaultClientID = computed(() => "sac-direct-" + (state.settings?.id || "center"));
    const collectionStatus = computed(() => {
      if (mqttUnavailable.value || !mqtt.value) return "状态未知";
      if (!mqtt.value.enabled) return "已暂停";
      if (mqtt.value.subscribed) return "运行中";
      return mqtt.value.connected ? "等待订阅" : "等待连接";
    });
    const probe = /* @__PURE__ */ reactive({ busy: false, error: "", message: "" });
    const settingsStatus = /* @__PURE__ */ reactive({
      service: { dirty: false, saving: false, message: "", error: "" },
      jopens: { dirty: false },
      storage: { dirty: false, saving: false, message: "", error: "" },
      mqtt: { dirty: false, saving: false, message: "", error: "" }
    });
    const initial2 = location.hash.slice(1);
    const page = /* @__PURE__ */ ref(nav.some((n) => n[0] === initial2) ? initial2 : "overview");
    const title = computed(() => nav.find((n) => n[0] === page.value)[1]);
    const recovery = /* @__PURE__ */ ref(null);
    const recoverySaving = /* @__PURE__ */ ref(false);
    const recoveryError = /* @__PURE__ */ ref("");
    async function savePausedStorage() {
      if (recoverySaving.value || !recovery.value) return;
      recoverySaving.value = true;
      recoveryError.value = "";
      try {
        const { storage, revision } = recovery.value;
        const result = await (await api("settings", {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ storage, revision })
        })).json();
        if (result.resumed) window.location.reload();
        else recoveryError.value = "服务状态已变化，请刷新页面。";
      } catch (e) {
        recoveryError.value = e.message;
      } finally {
        recoverySaving.value = false;
      }
    }
    const authorization = /* @__PURE__ */ ref(sessionStorage.getItem("sac-auth") || "");
    const usernameInput = /* @__PURE__ */ ref("");
    const passwordInput = /* @__PURE__ */ ref("");
    const firstLogin = /* @__PURE__ */ ref(false);
    const newPassword = /* @__PURE__ */ ref("");
    const confirmPassword = /* @__PURE__ */ ref("");
    const account = /* @__PURE__ */ reactive({ username: "", password: "", confirm: "", error: "", saving: false });
    const error = /* @__PURE__ */ ref("");
    const refreshError = /* @__PURE__ */ ref("");
    const loginError = /* @__PURE__ */ ref("");
    const loginPending = /* @__PURE__ */ ref(false);
    const busy = /* @__PURE__ */ ref(false);
    const state = /* @__PURE__ */ reactive({});
    const dialog = /* @__PURE__ */ ref("");
    const dialogMounted = /* @__PURE__ */ ref(false);
    let waveChart, waveChartBox, chartModule, waveRequest, timer, fileTimer, liveRequest, pageRequest, mqttRequest, projectStationsRequest;
    let healthLoading = false;
    let session = new AbortController();
    let fileTracksToday = true;
    async function api(path, options = {}) {
      const signal = options.signal ? AbortSignal.any([session.signal, options.signal]) : session.signal;
      const response = await fetch(`/api/${path}`, { ...options, signal, headers: { Authorization: authorization.value, ...options.headers } });
      signal.throwIfAborted();
      if (!response.ok) {
        const data = await response.json().catch(() => ({}));
        signal.throwIfAborted();
        const message = response.status === 401 ? "登录已失效，请重新登录。" : data?.error || `请求失败 (${response.status})`;
        if (response.status === 503 && data.storage_paused && !recovery.value) {
          recovery.value = data;
          dialog.value = "";
        }
        if (response.status === 401) {
          logout();
          loginError.value = message;
        }
        throw new Error(message);
      }
      return response;
    }
    async function loadIngestHealth(parentSignal = session.signal) {
      if (healthLoading || parentSignal.aborted) return;
      healthLoading = true;
      const signal = AbortSignal.any([parentSignal, AbortSignal.timeout(statusTimeoutMs)]);
      try {
        const data = await (await api("ingest/health", { signal })).json();
        if (!parentSignal.aborted) {
          sampleDisk(data.disk_io);
          healthUpdated.value = Date.now();
          ingestHealth.value = data;
          ingestHealthUnavailable.value = false;
        }
      } catch {
        if (!parentSignal.aborted) {
          ingestHealthUnavailable.value = true;
        }
      } finally {
        healthLoading = false;
      }
    }
    async function load(refreshLive = true, background = false, cursors = fileCursors.value) {
      if (!authorization.value || recovery.value) return;
      const target = page.value;
      if (refreshLive && (target === "overview" || target === "stations")) loadLive();
      pageRequest?.abort();
      const request = new AbortController();
      pageRequest = request;
      const options = { signal: request.signal };
      if (!background) {
        busy.value = true;
        error.value = "";
        refreshError.value = "";
      }
      try {
        if (target === "overview") {
          const read = (path) => api(path, {
            signal: AbortSignal.any([request.signal, AbortSignal.timeout(statusTimeoutMs)])
          }).then((response) => response.json());
          const overview = read("overview").then((data) => {
            if (!request.signal.aborted) state.overview = data;
          }).finally(() => {
            if (pageRequest === request) busy.value = false;
          });
          const stations = read("stations").then((data) => {
            if (!request.signal.aborted) updateStationDetails(data);
          }, () => {
            if (!request.signal.aborted) stationDetailsFailed.value = true;
          });
          const health = loadIngestHealth(request.signal);
          const [result] = await Promise.allSettled([overview, stations, health]);
          if (result.status === "rejected") throw result.reason;
        } else if (target === "stations") {
          jopensStations.value?.refreshCounts();
          const [stations, stationProjects] = await Promise.all([
            api("stations", options).then((response) => response.json()),
            api("stations/projects", options).then((response) => response.json())
          ]);
          if (!request.signal.aborted) {
            updateStationDetails(stations);
            state.stationProjects = stationProjects;
          }
        } else if (target === "storage") {
          const [storage, settings] = await Promise.all([
            api("storage", options).then((response) => response.json()),
            api("settings", options).then((response) => response.json())
          ]);
          if (request.signal.aborted) return;
          state.storage = storage;
          state.settings = settings;
          if (!settingsStatus.service.dirty) {
            for (const key of Object.keys(serviceFields)) serviceForm[key] = settings[key];
            settingsStatus.service.baseline = JSON.stringify(settingsValues("service"));
          }
          if (!account.username) account.username = settings.admin_username;
          if (!settingsStatus.storage.dirty) {
            Object.assign(settingsForm, {
              storage: settings.storage,
              archive_targets: (settings.archive_targets ?? []).map((target2) => ({ ...target2 })),
              archivetime: settings.archivetime,
              mqtt_max_past: settings.mqtt_max_past,
              MemoryCache: settings.MemoryCache,
              io_profile: settings.io_profile || "standard",
              archive_mib_s: settings.archive_mib_s ?? 0,
              mqtt_queue_mib: settings.mqtt_queue_mib,
              jopens_queue_packets: settings.jopens_queue_packets
            });
            settingsStatus.storage.baseline = JSON.stringify(settingsValues("storage"));
          }
          if (!settingsStatus.mqtt.dirty) {
            const parsed = parseEndpoint(settings.mqtt_broker);
            if (settingsForm.mqtt_broker !== settings.mqtt_broker || !parsed) mqttAdvanced.value = !parsed;
            if (parsed) Object.assign(endpoint, parsed);
            Object.assign(settingsForm, {
              mqtt_broker: settings.mqtt_broker,
              mqtt_client_id: settings.mqtt_client_id,
              mqtt_keep_alive_seconds: settings.mqtt_keep_alive_seconds,
              mqtt_reconnect_seconds: settings.mqtt_reconnect_seconds,
              qos: settings.qos,
              mqtt_username: settings.mqtt_username,
              mqtt_password: "",
              topics: (settings.topics || []).join("\n")
            });
            settingsStatus.mqtt.baseline = JSON.stringify(settingsValues("mqtt"));
          }
        } else {
          const refreshFileTotal = target === "files" && (state.files?.total == null || Date.now() - fileTotalUpdatedAt >= 6e4);
          const query = target === "files" ? `?${new URLSearchParams({
            ...fileQuery.value,
            limit: filePageSize.value,
            cursor: cursors.at(-1),
            include_total: refreshFileTotal ? "1" : "0"
          })}` : "";
          const result = await (await api(target + query, options)).json();
          if (request.signal.aborted) return;
          if (target === "files") {
            if (result.total == null) result.total = state.files?.total;
            else fileTotalUpdatedAt = Date.now();
            fileCursors.value = cursors;
          }
          state[target] = result;
        }
        if (pageRequest === request) refreshError.value = "";
      } catch (err) {
        if (request.signal.aborted) return;
        if (background && state[target]) {
          refreshError.value = `自动刷新失败：${err.message}`;
          return;
        }
        refreshError.value = target === "overview" ? "归档统计暂时无法读取，请稍后刷新。" : err.message;
      } finally {
        if (pageRequest === request) {
          pageRequest = null;
          busy.value = false;
        }
      }
    }
    async function loadLive(background = false) {
      liveRequest?.abort();
      const request = new AbortController();
      liveRequest = request;
      liveLoading.value = !background;
      const preview2 = page.value === "overview";
      try {
        const signal = AbortSignal.any([request.signal, AbortSignal.timeout(statusTimeoutMs)]);
        const data = await (await api(preview2 ? "stations/live?preview=1" : "stations/live", { signal })).json();
        if (!request.signal.aborted) {
          live.value = { ...data, preview: preview2 };
          liveError.value = "";
        }
      } catch (err) {
        if (request.signal.aborted) return;
        live.value = null;
        liveError.value = err.name === "TimeoutError" ? "读取台站在线状态超时" : err.message;
      } finally {
        if (liveRequest === request) {
          liveRequest = null;
          liveLoading.value = false;
        }
      }
    }
    async function loadMQTT() {
      if (recovery.value || !authorization.value || mqttRequest) return;
      const request = new AbortController();
      mqttRequest = request;
      const timeout = setTimeout(() => {
        if (mqttRequest === request) mqttUnavailable.value = true;
        request.abort();
      }, 5e3);
      try {
        const data = await (await api("mqtt/status", { signal: request.signal })).json();
        if (!request.signal.aborted) {
          mqtt.value = data;
          mqttUnavailable.value = false;
        }
      } catch {
        if (!request.signal.aborted) mqttUnavailable.value = true;
      } finally {
        clearTimeout(timeout);
        if (mqttRequest === request) mqttRequest = null;
      }
    }
    function refreshPage() {
      loadMQTT();
      load();
      if (activeProjectId.value && !savingProjectStation.value) loadProjectStations();
    }
    function basicAuthorization(username, password) {
      const bytes = new TextEncoder().encode(`${username}:${password}`);
      let binary = "";
      for (const byte of bytes) binary += String.fromCharCode(byte);
      return `Basic ${btoa(binary)}`;
    }
    async function startSession() {
      if (loginPending.value) return;
      const username = usernameInput.value.trim();
      if (!username || !passwordInput.value) {
        loginError.value = !username ? "请输入用户名。" : "请输入密码。";
        return;
      }
      loginError.value = "";
      loginPending.value = true;
      try {
        let candidate = basicAuthorization(username, passwordInput.value);
        if (firstLogin.value) {
          if (newPassword.value !== confirmPassword.value) {
            loginError.value = "两次输入的密码不一致";
            return;
          }
          const changed = await fetch("/api/admin/password", {
            method: "PUT",
            headers: { Authorization: candidate, "Content-Type": "application/json" },
            body: JSON.stringify({ password: newPassword.value }),
            signal: AbortSignal.timeout(15e3)
          });
          if (!changed.ok) {
            loginError.value = (await changed.json()).error;
            return;
          }
          passwordInput.value = newPassword.value;
          candidate = basicAuthorization(username, passwordInput.value);
          firstLogin.value = false;
          newPassword.value = confirmPassword.value = "";
        }
        const response = await fetch("/api/session", { headers: { Authorization: candidate }, signal: AbortSignal.timeout(15e3) });
        if (response.status === 428) {
          firstLogin.value = true;
          loginError.value = "首次登录请设置新密码，至少 8 位。";
          return;
        }
        if (response.status !== 204) {
          loginError.value = response.status === 401 ? "用户名或密码错误，请重新输入。" : response.status === 403 ? "该账号没有登录权限，请联系管理员。" : response.status === 429 ? "登录请求过于频繁，请稍后再试。" : "登录服务暂时不可用，请稍后重试。";
          return;
        }
        sessionStorage.setItem("sac-auth", candidate);
        authorization.value = candidate;
        passwordInput.value = "";
        if (response.headers.get("X-Storage-Paused")) {
          const status = await (await api("settings")).json();
          if (status.storage_paused) recovery.value = status;
        }
        if (!recovery.value) await Promise.all([load(), loadMQTT()]);
      } catch (err) {
        loginError.value = err.name === "TimeoutError" ? "登录超时，请检查网络后重试。" : ["SecurityError", "QuotaExceededError"].includes(err.name) ? "无法保存登录状态，请检查浏览器的存储设置。" : "无法连接登录服务，请检查网络后重试。";
      } finally {
        loginPending.value = false;
      }
    }
    function cancelLoading() {
      pageRequest?.abort();
      liveRequest?.abort();
      busy.value = false;
      error.value = "";
      refreshError.value = "";
    }
    const canSaveAccount = computed(() => !!account.username.trim() && !!account.password.trim() && Array.from(account.password).length >= 8 && account.password === account.confirm);
    async function changeAccount() {
      if (!canSaveAccount.value || account.saving) return;
      account.error = "";
      account.saving = true;
      try {
        await api("admin/password", {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ username: account.username, password: account.password })
        });
        usernameInput.value = account.username.trim();
        logout();
      } catch (err) {
        account.error = err.message;
      } finally {
        account.saving = false;
      }
    }
    function logout() {
      probe.message = probe.error = "";
      Object.assign(account, { username: "", password: "", confirm: "", error: "" });
      stationDetailsFailed.value = false;
      stationDetailsUpdated.value = 0;
      session.abort();
      session = new AbortController();
      cancelLoading();
      projectStationsRequest?.abort();
      waveRequest?.abort();
      mqttRequest?.abort();
      mqttRequest = null;
      mqtt.value = null;
      mqttUnavailable.value = false;
      live.value = null;
      liveError.value = "";
      ingestHealth.value = null;
      diskSamples.value = [];
      sessionStorage.removeItem(diskSampleKey);
      healthUpdated.value = 0;
      ingestHealthUnavailable.value = false;
      for (const status of Object.values(settingsStatus)) Object.assign(status, { dirty: false, saving: false, message: "", error: "" });
      Object.assign(settingsForm, emptySettingsForm());
      Object.assign(endpoint, parseEndpoint(""));
      mqttAdvanced.value = false;
      hourReview.value = null;
      settingsSection.value = "runtime";
      savingProject.value = false;
      savingProjectStation.value = false;
      waveChoices.value = [];
      waveRows.value = [];
      fileCursors.value = [""];
      for (const key of Object.keys(state)) delete state[key];
      authorization.value = "";
      recovery.value = null;
      recoveryError.value = "";
      selectedProjectId.value = "";
      projectSearch.value = "";
      projectNotice.value = "";
      sessionStorage.removeItem("sac-auth");
      dialog.value = "";
    }
    function navigate(name) {
      if (name !== page.value) page.value = name;
    }
    async function save() {
      if (savingProject.value || !canSaveProject.value) return;
      const requestSession = session;
      const originalId = form.originalId;
      const id = form.id.trim();
      projectFormError.value = "";
      if (id !== originalId && state.projects?.some((project) => project.id === id)) {
        projectFormError.value = "项目编号已存在，请使用其他编号。";
        return;
      }
      savingProject.value = true;
      try {
        const body = originalId ? { name: form.name, new_id: id } : { name: form.name, create_only: true };
        await api(`projects/${encodeURIComponent(originalId || id)}`, { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
        if (requestSession.signal.aborted) return;
        if (originalId && id !== originalId && fileQuery.value.project === originalId) {
          fileQuery.value = { ...fileQuery.value, project: id };
          fileCursors.value = [""];
          state.files = null;
        }
        projectNotice.value = originalId ? "项目已更新" : "项目已创建";
        projectSearch.value = "";
        selectedProjectId.value = id;
        dialog.value = "";
        load();
      } catch (err) {
        if (!requestSession.signal.aborted) projectFormError.value = err.message;
      } finally {
        if (!requestSession.signal.aborted) savingProject.value = false;
      }
    }
    async function deleteProject() {
      if (savingProject.value) return;
      const requestSession = session;
      projectFormError.value = "";
      savingProject.value = true;
      try {
        await api(`projects/${encodeURIComponent(form.originalId)}`, { method: "DELETE" });
        if (requestSession.signal.aborted) return;
        projectNotice.value = "项目已删除，已有 SAC 文件仍可查看和下载";
        selectedProjectId.value = "";
        dialog.value = "";
        load();
      } catch (err) {
        if (!requestSession.signal.aborted) projectFormError.value = err.message;
      } finally {
        if (!requestSession.signal.aborted) savingProject.value = false;
      }
    }
    async function loadProjectStations() {
      const id = activeProjectId.value;
      if (!id) return;
      projectStationsRequest?.abort();
      const request = new AbortController();
      projectStationsRequest = request;
      projectStationsLoading.value = true;
      projectStationError.value = "";
      try {
        const response = await api(`projects/${encodeURIComponent(id)}/stations`, { signal: request.signal });
        const stations = await response.json();
        if (!request.signal.aborted) projectStations.value = stations;
      } catch (err) {
        if (!request.signal.aborted) projectStationError.value = err.message;
      } finally {
        if (projectStationsRequest === request) {
          projectStationsRequest = null;
          projectStationsLoading.value = false;
        }
      }
    }
    const canSaveStation = computed(() => !!stationForm.station.trim() && !!stationForm.name.trim() && (stationForm.mode === "add" || stationForm.name.trim() !== stationForm.originalName));
    async function editProjectStation(station) {
      Object.assign(stationForm, { mode: station ? "edit" : "add", station: station?.station ?? "", originalName: station?.name ?? "", name: station?.name ?? "", error: "" });
      await nextTick();
      stationEditor.value?.querySelector("input:not(:disabled)")?.focus();
    }
    async function saveStation() {
      const id = activeProjectId.value;
      if (!id || savingProjectStation.value || !canSaveStation.value) return;
      const requestSession = session;
      savingProjectStation.value = true;
      stationForm.error = "";
      try {
        await api(`projects/${encodeURIComponent(id)}/stations/${encodeURIComponent(stationForm.station.trim())}`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ name: stationForm.name })
        });
        if (!requestSession.signal.aborted && id === activeProjectId.value) {
          stationForm.mode = "";
          await loadProjectStations();
        }
      } catch (err) {
        if (!requestSession.signal.aborted && id === activeProjectId.value) stationForm.error = err.message;
      } finally {
        if (!requestSession.signal.aborted) savingProjectStation.value = false;
      }
    }
    function openProject(row, mode = "project") {
      Object.assign(form, { id: row?.id ?? "", originalId: row?.id ?? "", originalName: row?.name ?? "", name: row?.name ?? "", numberEditable: !!row?.number_editable });
      projectFormError.value = "";
      projectNotice.value = "";
      dialog.value = mode;
    }
    const directoryVisible = /* @__PURE__ */ ref(false);
    const directoryTarget = /* @__PURE__ */ ref("");
    const directoryTargets = /* @__PURE__ */ ref([]);
    const directoryParts = /* @__PURE__ */ ref([]);
    const directoryEntries = /* @__PURE__ */ shallowRef([]);
    const directoryCount = /* @__PURE__ */ ref(0);
    const directoryQuery = /* @__PURE__ */ ref("");
    const directoryLoading = /* @__PURE__ */ ref(false);
    const directoryError = /* @__PURE__ */ ref("");
    const directoryPage = /* @__PURE__ */ ref(1);
    const directoryList = /* @__PURE__ */ ref(null);
    const directoryMatches = computed(() => {
      const term = directoryQuery.value.trim().toLowerCase();
      return term ? directoryEntries.value.filter((item) => item.name.toLowerCase().includes(term)) : directoryEntries.value;
    });
    const directoryRows = computed(() => directoryMatches.value.slice((directoryPage.value - 1) * directoryLimit, directoryPage.value * directoryLimit));
    let directoryRequest;
    function showDirectoryPage(number) {
      directoryPage.value = number;
      if (directoryList.value) directoryList.value.scrollTop = 0;
    }
    async function browseDirectory(path, location2 = directoryTarget.value) {
      directoryRequest?.abort();
      directoryRequest = new AbortController();
      const { signal } = directoryRequest;
      directoryVisible.value = true;
      directoryLoading.value = true;
      directoryError.value = "";
      if (location2 !== directoryTarget.value || path !== directoryParts.value) directoryQuery.value = "";
      directoryTarget.value = location2;
      directoryParts.value = path;
      showDirectoryPage(1);
      directoryEntries.value = [];
      try {
        const params = new URLSearchParams({ path: path.join("/") || ".", target: location2 });
        const result = await (await api("files/directory?" + params, { signal })).json();
        if (signal.aborted) return;
        directoryTargets.value = result.targets;
        directoryCount.value = result.files.length;
        directoryEntries.value = [
          ...result.folders.map((name) => ({ name, folder: true })),
          ...result.files.map((name) => ({ name, folder: false }))
        ];
      } catch (err) {
        if (!signal.aborted) directoryError.value = err.message;
      } finally {
        if (!signal.aborted) directoryLoading.value = false;
      }
    }
    onBeforeUnmount(() => directoryRequest?.abort());
    watch(directoryVisible, (visible) => {
      if (!visible) {
        directoryRequest?.abort();
        directoryEntries.value = [];
      }
    });
    watch([page, authorization, recovery], () => {
      directoryVisible.value = false;
      directoryTargets.value = [];
    });
    function searchFiles() {
      if (!fileFrom.value || !fileTo.value || fileFrom.value > fileTo.value || Date.parse(fileTo.value) - Date.parse(fileFrom.value) > 30 * 864e5) {
        error.value = "请选择有效的日期范围，单次最多 31 天。";
        return;
      }
      waveChoices.value = [];
      fileQuery.value = { ...fileQuery.value, q: filter.value, from: fileFrom.value, to: fileTo.value, hour: fileHour.value };
      fileTracksToday = fileFrom.value === chinaDate(6) && fileTo.value === chinaDate();
      fileCursors.value = [""];
      state.files = null;
      load();
    }
    function nextFiles() {
      const cursor = state.files?.next_cursor;
      if (cursor && !busy.value) load(false, false, [...fileCursors.value, cursor]);
    }
    function previousFiles() {
      if (fileCursors.value.length > 1 && !busy.value) load(false, false, fileCursors.value.slice(0, -1));
    }
    function setPageSize(count) {
      if (page.value !== "files") {
        stationPageSize.value = count;
        return;
      }
      filePageSize.value = count;
      fileCursors.value = [""];
      state.files = null;
      load();
    }
    function showProjectFiles(project) {
      fileQuery.value = { ...fileQuery.value, project };
      state.files = null;
      waveChoices.value = [];
      if (page.value === "files") {
        fileCursors.value = [""];
        load();
      } else {
        navigate("files");
      }
    }
    function cancelBatch() {
      batchRequest?.abort();
      batchRequest = null;
      downloadingFiles.value = false;
    }
    async function saveDownload(path, filename, options) {
      const requestSession = session;
      try {
        const file = await (await api(path, options)).blob();
        if (requestSession.signal.aborted || options?.signal?.aborted) return false;
        const url = URL.createObjectURL(file);
        const link = document.createElement("a");
        link.href = url;
        link.download = filename;
        link.click();
        setTimeout(() => URL.revokeObjectURL(url), 3e4);
        return true;
      } catch (err) {
        if (!requestSession.signal.aborted && !options?.signal?.aborted && page.value === "files") {
          if (options?.signal) batchError.value = err.message;
          else error.value = err.message;
        }
        return false;
      }
    }
    function download(row) {
      return saveDownload(`files/${row.id}/download`, row.name);
    }
    async function downloadSelected() {
      if (downloadingFiles.value || !batches.value.length) return;
      if (batchIndex.value >= batches.value.length) batchIndex.value = 0;
      const rows2 = batches.value[batchIndex.value];
      const request = new AbortController();
      batchRequest = request;
      batchError.value = "";
      downloadingFiles.value = true;
      try {
        const suffix = batches.value.length > 1 ? `-${batchIndex.value + 1}` : "";
        const ok = rows2.length === 1 ? await saveDownload(`files/${rows2[0].id}/download`, rows2[0].name, { signal: request.signal }) : await saveDownload("files/batch-download", `SAC-files${suffix}.zip`, {
          signal: request.signal,
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ ids: rows2.map((row) => row.id) })
        });
        if (ok && batchRequest === request) batchIndex.value++;
      } finally {
        if (batchRequest === request) {
          batchRequest = null;
          downloadingFiles.value = false;
        }
      }
    }
    async function testMQTT() {
      const active = session;
      Object.assign(probe, { busy: true, message: "", error: "" });
      try {
        await api("settings/mqtt-test", {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            broker: mqttAddress.value,
            username: settingsForm.mqtt_username,
            password: settingsForm.mqtt_password,
            keep_alive_seconds: Number(settingsForm.mqtt_keep_alive_seconds)
          })
        });
        if (!active.signal.aborted) probe.message = "连接与认证通过。保存时将验证实际订阅权限。";
      } catch (e) {
        if (!active.signal.aborted) probe.error = e.message;
      } finally {
        probe.busy = false;
      }
    }
    function useMaximumIO() {
      settingsForm.io_profile = "maximum";
      settingsForm.MemoryCache = Math.max(2048, Number(settingsForm.MemoryCache) || 0);
      settingsForm.mqtt_queue_mib = Math.max(256, Number(settingsForm.mqtt_queue_mib) || 0);
      settingsForm.archive_mib_s = Math.min(20, Number(settingsForm.archive_mib_s) || 20);
      markSettingsDirty("storage");
    }
    function settingsValues(section) {
      return section === "service" ? { ...serviceForm } : section === "storage" ? {
        storage: settingsForm.storage,
        archive_targets: settingsForm.archive_targets.map((target) => ({ ...target, min_free_gib: Number(target.min_free_gib) || 0 })),
        archivetime: settingsForm.archivetime,
        mqtt_max_past: settingsForm.mqtt_max_past,
        MemoryCache: Number(settingsForm.MemoryCache),
        io_profile: settingsForm.io_profile,
        archive_mib_s: Number(settingsForm.archive_mib_s),
        mqtt_queue_mib: Number(settingsForm.mqtt_queue_mib),
        jopens_queue_packets: Number(settingsForm.jopens_queue_packets)
      } : {
        mqtt_broker: mqttAddress.value,
        mqtt_client_id: settingsForm.mqtt_client_id.trim(),
        mqtt_keep_alive_seconds: Number(settingsForm.mqtt_keep_alive_seconds),
        mqtt_reconnect_seconds: Number(settingsForm.mqtt_reconnect_seconds),
        qos: Number(settingsForm.qos),
        mqtt_username: settingsForm.mqtt_username,
        mqtt_password: settingsForm.mqtt_password,
        topics: mqttTopics.value
      };
    }
    function canSaveSettings(section) {
      if (!state.settings || !settingsStatus[section].dirty) return false;
      if (section === "service") return Object.values(serviceForm).every((value) => String(value ?? "").trim());
      if (section === "storage") {
        return ["storage", "archivetime", "mqtt_max_past", "MemoryCache", "archive_mib_s", "mqtt_queue_mib", "jopens_queue_packets"].every((key) => String(settingsForm[key] ?? "").trim()) && settingsForm.archive_targets.every((target) => target.id.trim() && target.path.trim());
      }
      return !!mqttTopics.value.length && !!settingsForm.mqtt_keep_alive_seconds && !!settingsForm.mqtt_reconnect_seconds && (mqttAdvanced.value || !endpoint.host.trim() || !!endpoint.port);
    }
    function markSettingsDirty(section) {
      if (section === "mqtt") probe.message = probe.error = "";
      if (!settingsStatus[section].dirty) settingsStatus[section].revision = state.settings?.revision;
      const status = settingsStatus[section];
      Object.assign(status, { dirty: true, message: "", error: "" });
      nextTick(() => {
        if (status.dirty) status.dirty = JSON.stringify(settingsValues(section)) !== status.baseline;
      });
    }
    async function confirmArchiveVolume(target) {
      if (!window.confirm([
        `确认将 ${target.path} 绑定到当前存储？`,
        target.candidate_volume,
        "请先核对磁盘或网络共享。确认后将恢复转存、移除已转存的本地副本，并清理此位置缺失文件的索引。"
      ].join("\n"))) return;
      try {
        await api("storage/confirm-volume", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ id: target.id, token: target.volume_token })
        });
        await load(false);
      } catch (e) {
        window.alert(e.message);
      }
    }
    async function saveSettings(section) {
      const status = settingsStatus[section];
      if (!canSaveSettings(section) || status.saving) return;
      const requestSession = session;
      if (section === "mqtt") probe.message = probe.error = "";
      Object.assign(status, { saving: true, message: "", error: "" });
      const values = settingsValues(section);
      try {
        const risk = { database: "数据库路径", storage: "本地缓冲路径", listen: "监听地址" };
        const changed = Object.keys(risk).filter((key) => key in values && values[key].trim() !== state.settings[key]);
        if (changed.length) {
          const lines = changed.map((key) => risk[key] + "：" + state.settings[key] + " → " + values[key].trim());
          if (changed.includes("listen")) lines.push("请确认新端口可访问，修改后请使用新地址。");
          if (changed.some((key) => key !== "listen")) lines.push("切换路径不会迁移旧数据，采集可能短暂中断。");
          if (!window.confirm([...lines, "确认应用这些修改？"].join("\n"))) return;
        }
        if (section === "mqtt" && values.mqtt_broker && values.mqtt_broker !== state.settings.mqtt_broker && !values.mqtt_password) {
          throw new Error("更换 Broker 时请重新输入 MQTT 密码。");
        }
        values.revision = status.revision;
        const result = await (await api("settings", {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(values)
        })).json();
        if (requestSession.signal.aborted) return;
        for (const draft of Object.values(settingsStatus)) {
          if (draft.dirty && draft.revision === values.revision) draft.revision = result.revision;
        }
        if (section === "mqtt") {
          settingsForm.mqtt_password = "";
          probe.message = probe.error = "";
          await loadMQTT();
        }
        const cacheMessage = result.frame_cache_pending ? "波形缓存容量正在更新。" : result.frame_cache_applied ? "波形缓存容量已生效。" : "";
        const archiveMessage = section === "storage" ? result.archive_targets_pending ? "归档位置已提交在线切换。" : result.archive_targets_applied ? "归档位置已生效。" : "" : "";
        const address = section === "service" && values.listen !== state.settings.listen ? " 请通过新监听地址访问管理台。" : "";
        Object.assign(status, { dirty: false, message: "已保存。" + cacheMessage + archiveMessage + address });
        if (address) return;
        if (page.value === "storage") await load();
      } catch (err) {
        if (!requestSession.signal.aborted) status.error = err.message;
      } finally {
        if (!requestSession.signal.aborted) status.saving = false;
      }
    }
    function addArchiveTarget() {
      const used = new Set(settingsForm.archive_targets.map((target) => target.id.trim().toLowerCase()));
      let number = 1;
      while (used.has(`nas-${number}`)) number++;
      settingsForm.archive_targets.push({ id: `nas-${number}`, path: "", min_free_gib: 0 });
      markSettingsDirty("storage");
    }
    function removeArchiveTarget(index) {
      settingsForm.archive_targets.splice(index, 1);
      markSettingsDirty("storage");
    }
    function openHourReview(review) {
      hourReview.value = review;
      settingsSection.value = "jopens";
      navigate("storage");
      window.scrollTo(0, 0);
    }
    function toggleWaveChoice(row) {
      if (waveChoiceIDs.value.has(row.id)) {
        waveChoices.value = waveChoices.value.filter((choice) => choice.id !== row.id);
      } else {
        waveChoices.value = [...waveChoices.value, row];
      }
    }
    function preview(rows2) {
      waveCalibration.value = "";
      waveRows.value = rows2;
      wavePage.value = 1;
      dialog.value = "wave";
    }
    async function loadWave(retryID = null) {
      const offset = (wavePage.value - 1) * wavePageSize;
      const rows2 = waveRows.value.slice(offset, offset + wavePageSize);
      const targets = retryID === null ? rows2 : rows2.filter((row) => row.id === retryID);
      if (!targets.length) return;
      waveRequest?.abort();
      const request = new AbortController();
      waveRequest = request;
      waveLoading.value = true;
      waveError.value = "";
      if (retryID === null) {
        waveTraces.value = [];
        waveFailures.value = [];
      }
      const results = new Map([...waveTraces.value, ...waveFailures.value].map((result) => [result.row.id, result]));
      const query = new URLSearchParams({ interval_ms: waveInterval.value, sampling: waveSampling.value });
      try {
        for (const row of targets) {
          try {
            const data = await (await api(`files/${row.id}/waveform?${query}`, { signal: request.signal })).json();
            results.set(row.id, { ...data, row });
          } catch (err) {
            if (request.signal.aborted) return;
            results.set(row.id, { row, error: err.message });
          }
        }
        if (!request.signal.aborted) {
          const ordered = rows2.map((row) => results.get(row.id)).filter(Boolean);
          waveTraces.value = ordered.filter((result) => "trace" in result);
          waveFailures.value = ordered.filter((result) => "error" in result);
        }
      } finally {
        if (waveRequest === request) {
          waveRequest = null;
          waveLoading.value = false;
        }
      }
    }
    async function drawWave() {
      const box = waveBox.value;
      if (!box || !waveTraces.value.length || dialog.value !== "wave") return;
      try {
        chartModule ||= __vitePreload(() => import("./wave-chart.js"), true ? [] : void 0);
        const { createWaveChart } = await chartModule;
        if (waveBox.value !== box || !waveTraces.value.length || dialog.value !== "wave") return;
        if (waveChartBox !== box) {
          disposeWaveChart();
          waveChart = createWaveChart(box);
          waveChartBox = box;
        }
        waveChart.resize();
        waveChart.draw(waveTraces.value, waveNormalization.value, waveGain.value, waveRows.value, countsPerMV.value);
      } catch {
        chartModule = null;
        if (waveBox.value === box && dialog.value === "wave") waveError.value = "波形图加载失败，请重试。";
      }
    }
    function disposeWaveChart() {
      waveChart?.dispose();
      waveChart = waveChartBox = null;
    }
    watch(dialog, (value) => {
      if (value === "wave") return;
      waveRequest?.abort();
      waveTraces.value = [];
      waveFailures.value = [];
      disposeWaveChart();
    });
    watch([dialog, waveRows, wavePage, waveInterval, waveSampling], () => {
      if (dialog.value === "wave") loadWave();
    });
    watch([waveTraces, waveNormalization, waveGain, countsPerMV], drawWave, { flush: "post" });
    const resize = () => {
      if (waveChart) drawWave();
    };
    watch([stationSearch, stationFilter, stationPageSize], () => {
      stationPage.value = 1;
    });
    watch(stationPageCount, (count) => {
      stationPage.value = Math.min(stationPage.value, count);
    });
    watch(projectStationSearch, () => {
      projectStationPage.value = 1;
    });
    watch(projectStationPageCount, (count) => {
      projectStationPage.value = Math.min(projectStationPage.value, count);
    });
    watch(activeProjectId, (id) => {
      projectStationsRequest?.abort();
      projectStations.value = null;
      projectStationSearch.value = "";
      projectStationPage.value = 1;
      projectStationError.value = "";
      stationForm.mode = "";
      if (id) loadProjectStations();
    });
    watch(dialog, (value) => {
      if (value) dialogMounted.value = true;
    });
    watch(() => page.value === "overview" && !!authorization.value && !recovery.value, (active, _, onCleanup) => {
      if (!active) return;
      const poll = setInterval(() => {
        if (!liveRequest) loadLive(true);
        loadIngestHealth();
      }, realtimeRefreshSeconds * 1e3);
      onCleanup(() => clearInterval(poll));
    }, { immediate: true });
    watch(() => page.value === "stations" && stationSource.value === "mqtt" && !!authorization.value && !recovery.value, (active, _, onCleanup) => {
      if (!active) return;
      const poll = setInterval(() => {
        if (!liveRequest) loadLive(true);
        if (!busy.value && !pageRequest) load(false, true);
      }, realtimeRefreshSeconds * 1e3);
      onCleanup(() => clearInterval(poll));
    }, { immediate: true });
    watch(stationSource, (source) => {
      if (source === "mqtt" && page.value === "stations" && authorization.value && !liveRequest) loadLive();
    });
    watch(page, (name) => {
      cancelBatch();
      cancelLoading();
      history.replaceState(null, "", `#${name}`);
      if (name === "files") {
        fileCursors.value = [""];
        state.files = null;
      }
      if (name === "stations") {
        stationPage.value = 1;
        stationSource.value = "mqtt";
      }
      load();
    });
    watch(waveChoices, () => {
      cancelBatch();
      batchIndex.value = 0;
      batchError.value = "";
    }, { flush: "sync" });
    onMounted(() => {
      if (authorization.value) refreshPage();
      timer = setInterval(() => {
        if (!authorization.value) return;
        loadMQTT();
        if (page.value !== "files" && !busy.value && !pageRequest) load(false, true);
      }, refreshSeconds * 1e3);
      fileTimer = setInterval(() => {
        if (!authorization.value || page.value !== "files" || busy.value || pageRequest) return;
        if (fileTracksToday && fileCursors.value.length === 1 && fileQuery.value.to !== chinaDate()) {
          const { from, to } = fileQuery.value;
          if (fileFrom.value === from) fileFrom.value = chinaDate(6);
          if (fileTo.value === to) fileTo.value = chinaDate();
          fileQuery.value = { ...fileQuery.value, from: chinaDate(6), to: chinaDate() };
          state.files = null;
        }
        load(false, true);
      }, 5e3);
      window.addEventListener("resize", resize);
    });
    onBeforeUnmount(() => {
      session.abort();
      cancelLoading();
      projectStationsRequest?.abort();
      mqttRequest?.abort();
      waveRequest?.abort();
      clearInterval(timer);
      clearInterval(fileTimer);
      window.removeEventListener("resize", resize);
      disposeWaveChart();
    });
    return (_ctx, _cache) => {
      return !authorization.value ? (openBlock(), createElementBlock("main", _hoisted_1, [
        createBaseVNode("form", {
          class: "login-box",
          "aria-labelledby": "login-heading",
          novalidate: "",
          onSubmit: withModifiers(startSession, ["prevent"])
        }, [
          _cache[99] || (_cache[99] = createBaseVNode("div", { class: "login-brand" }, [
            createBaseVNode("span", {
              class: "wave-mark",
              "aria-hidden": "true"
            }, [
              createBaseVNode("span")
            ]),
            createBaseVNode("div", null, [
              createBaseVNode("h1", { id: "login-heading" }, "Sac Manager"),
              createBaseVNode("p", null, "地动仪数据采集系统")
            ])
          ], -1)),
          createBaseVNode("div", _hoisted_2, [
            createBaseVNode("div", _hoisted_3, [
              _cache[95] || (_cache[95] = createBaseVNode("label", { for: "admin-username" }, "用户名", -1)),
              createVNode(unref(ElInput), {
                id: "admin-username",
                modelValue: usernameInput.value,
                "onUpdate:modelValue": _cache[0] || (_cache[0] = ($event) => usernameInput.value = $event),
                autocomplete: "username",
                disabled: loginPending.value,
                required: ""
              }, null, 8, ["modelValue", "disabled"])
            ]),
            createBaseVNode("div", _hoisted_4, [
              _cache[96] || (_cache[96] = createBaseVNode("label", { for: "admin-password" }, "密码", -1)),
              createVNode(unref(ElInput), {
                id: "admin-password",
                modelValue: passwordInput.value,
                "onUpdate:modelValue": _cache[1] || (_cache[1] = ($event) => passwordInput.value = $event),
                type: "password",
                "show-password": "",
                autocomplete: "current-password",
                disabled: loginPending.value,
                required: ""
              }, null, 8, ["modelValue", "disabled"])
            ]),
            firstLogin.value ? (openBlock(), createElementBlock(Fragment, { key: 0 }, [
              createBaseVNode("div", _hoisted_5, [
                _cache[97] || (_cache[97] = createBaseVNode("label", { for: "new-password" }, "新密码", -1)),
                createVNode(unref(ElInput), {
                  id: "new-password",
                  modelValue: newPassword.value,
                  "onUpdate:modelValue": _cache[2] || (_cache[2] = ($event) => newPassword.value = $event),
                  type: "password",
                  "show-password": "",
                  autocomplete: "new-password",
                  required: ""
                }, null, 8, ["modelValue"])
              ]),
              createBaseVNode("div", _hoisted_6, [
                _cache[98] || (_cache[98] = createBaseVNode("label", { for: "confirm-password" }, "确认新密码", -1)),
                createVNode(unref(ElInput), {
                  id: "confirm-password",
                  modelValue: confirmPassword.value,
                  "onUpdate:modelValue": _cache[3] || (_cache[3] = ($event) => confirmPassword.value = $event),
                  type: "password",
                  autocomplete: "new-password",
                  required: ""
                }, null, 8, ["modelValue"])
              ])
            ], 64)) : createCommentVNode("", true)
          ]),
          loginError.value ? (openBlock(), createElementBlock("p", _hoisted_7, toDisplayString(loginError.value), 1)) : createCommentVNode("", true),
          createVNode(unref(ElButton), {
            class: "login-submit",
            type: "primary",
            "native-type": "submit",
            loading: loginPending.value
          }, {
            default: withCtx(() => [
              createTextVNode(toDisplayString(firstLogin.value ? "修改密码并登录" : "登录"), 1)
            ]),
            _: 1
          }, 8, ["loading"])
        ], 32)
      ])) : recovery.value ? (openBlock(), createElementBlock("main", _hoisted_8, [
        createBaseVNode("section", _hoisted_9, [
          createBaseVNode("header", null, [
            _cache[101] || (_cache[101] = createBaseVNode("strong", null, "Sac Manager", -1)),
            createVNode(unref(ElButton), {
              text: "",
              disabled: recoverySaving.value,
              onClick: logout
            }, {
              default: withCtx(() => [..._cache[100] || (_cache[100] = [
                createTextVNode("退出登录", -1)
              ])]),
              _: 1
            }, 8, ["disabled"])
          ]),
          _cache[104] || (_cache[104] = createBaseVNode("h1", { id: "recovery-heading" }, "采集和归档已暂停", -1)),
          createBaseVNode("p", _hoisted_10, toDisplayString(recovery.value.error), 1),
          _cache[105] || (_cache[105] = createBaseVNode("h2", null, "存储设置", -1)),
          createBaseVNode("p", null, [
            _cache[102] || (_cache[102] = createTextVNode("本地缓冲目录 ", -1)),
            createBaseVNode("code", null, toDisplayString(recovery.value.storage), 1)
          ]),
          _cache[106] || (_cache[106] = createBaseVNode("p", null, "请确认当前挂载正确。保存后将使用这个目录恢复采集和归档，自动清理本地已缺失文件的索引。即使目录为空也能启用。旧盘文件和已归档数据会保留。", -1)),
          recoveryError.value ? (openBlock(), createElementBlock("p", _hoisted_11, toDisplayString(recoveryError.value), 1)) : createCommentVNode("", true),
          recoverySaving.value ? (openBlock(), createElementBlock("p", _hoisted_12, "正在核对当前目录并更新数据库，请保持页面打开。")) : createCommentVNode("", true),
          createVNode(unref(ElButton), {
            class: "save-button",
            type: "primary",
            loading: recoverySaving.value,
            onClick: savePausedStorage
          }, {
            default: withCtx(() => [..._cache[103] || (_cache[103] = [
              createTextVNode("保存存储设置", -1)
            ])]),
            _: 1
          }, 8, ["loading"])
        ])
      ])) : (openBlock(), createElementBlock("div", _hoisted_13, [
        createBaseVNode("aside", _hoisted_14, [
          _cache[108] || (_cache[108] = createBaseVNode("div", { class: "brand" }, [
            createBaseVNode("span", {
              class: "wave-mark",
              "aria-hidden": "true"
            }, [
              createBaseVNode("span")
            ]),
            createBaseVNode("div", null, [
              createBaseVNode("strong", null, "Sac Manager"),
              createBaseVNode("small", null, "地动仪数据采集系统")
            ])
          ], -1)),
          createBaseVNode("nav", _hoisted_15, [
            (openBlock(), createElementBlock(Fragment, null, renderList(nav, ([key, label, icon]) => {
              return createBaseVNode("button", {
                key,
                class: normalizeClass({ active: page.value === key }),
                "aria-current": page.value === key ? "page" : void 0,
                onClick: ($event) => navigate(key)
              }, [
                (openBlock(), createBlock(resolveDynamicComponent(icon), {
                  class: "nav-icon",
                  "aria-hidden": "true"
                })),
                createTextVNode(toDisplayString(label), 1)
              ], 10, _hoisted_16);
            }), 64))
          ]),
          createBaseVNode("button", {
            class: "signout",
            onClick: logout
          }, [
            createVNode(unref(switch_button_default), {
              class: "nav-icon",
              "aria-hidden": "true"
            }),
            _cache[107] || (_cache[107] = createTextVNode("退出登录", -1))
          ])
        ]),
        createBaseVNode("main", _hoisted_17, [
          createBaseVNode("header", _hoisted_18, [
            createBaseVNode("span", _hoisted_19, [
              _cache[109] || (_cache[109] = createTextVNode("数据系统 ", -1)),
              _cache[110] || (_cache[110] = createBaseVNode("span", { "aria-hidden": "true" }, "/", -1)),
              _cache[111] || (_cache[111] = createTextVNode()),
              createBaseVNode("strong", null, toDisplayString(title.value), 1)
            ]),
            createVNode(unref(BeijingTime)),
            createBaseVNode("button", {
              class: "refresh",
              onClick: refreshPage,
              disabled: busy.value || liveLoading.value
            }, [
              createVNode(unref(refresh_right_default), { "aria-hidden": "true" }),
              createTextVNode(toDisplayString(busy.value || liveLoading.value ? "刷新中…" : "刷新"), 1)
            ], 8, _hoisted_20)
          ]),
          createBaseVNode("section", _hoisted_21, [
            createBaseVNode("div", _hoisted_22, [
              createBaseVNode("h1", null, toDisplayString(title.value), 1),
              page.value === "projects" ? (openBlock(), createBlock(unref(ElButton), {
                key: 0,
                icon: unref(plus_default),
                type: "primary",
                onClick: _cache[4] || (_cache[4] = ($event) => openProject(null))
              }, {
                default: withCtx(() => [..._cache[112] || (_cache[112] = [
                  createTextVNode("新增项目", -1)
                ])]),
                _: 1
              }, 8, ["icon"])) : createCommentVNode("", true)
            ]),
            error.value || refreshError.value ? (openBlock(), createElementBlock("div", _hoisted_23, toDisplayString(error.value || refreshError.value), 1)) : createCommentVNode("", true),
            page.value === "overview" ? (openBlock(), createElementBlock(Fragment, { key: 1 }, [
              ingestAlert.value ? (openBlock(), createElementBlock("p", _hoisted_24, " 采集告警：本分钟丢弃 " + toDisplayString(ingestLatest.value.dropped ?? 0) + " 条报文（队列满/写入失败），请查看下方「采集健康」。 ", 1)) : createCommentVNode("", true),
              createBaseVNode("div", _hoisted_25, [
                createBaseVNode("article", _hoisted_26, [
                  createBaseVNode("button", {
                    class: "online-metric",
                    onClick: _cache[5] || (_cache[5] = ($event) => navigate("stations"))
                  }, [
                    createBaseVNode("span", _hoisted_27, [
                      createVNode(unref(circle_check_default), {
                        class: "metric-icon",
                        "aria-hidden": "true"
                      }),
                      _cache[113] || (_cache[113] = createTextVNode("在线台站", -1)),
                      createVNode(unref(arrow_right_default), {
                        class: "station-arrow",
                        "aria-hidden": "true"
                      })
                    ]),
                    createBaseVNode("span", _hoisted_28, [
                      createTextVNode(toDisplayString(cacheCount(live.value?.online)) + " ", 1),
                      _cache[114] || (_cache[114] = createBaseVNode("small", null, "台", -1))
                    ])
                  ])
                ]),
                createBaseVNode("article", null, [
                  createBaseVNode("div", _hoisted_29, [
                    createVNode(unref(link_default), {
                      class: "metric-icon",
                      "aria-hidden": "true"
                    }),
                    _cache[115] || (_cache[115] = createTextVNode("MQTT 运行状态", -1))
                  ]),
                  createBaseVNode("div", {
                    class: normalizeClass(["metric-value mqtt-metric", mqttIndicator.value.tone]),
                    role: "status"
                  }, [
                    createTextVNode(toDisplayString(mqttIndicator.value.text) + " ", 1),
                    mqttIndicator.value.detail ? (openBlock(), createElementBlock("small", _hoisted_30, toDisplayString(mqttIndicator.value.detail), 1)) : createCommentVNode("", true)
                  ], 2)
                ]),
                (openBlock(true), createElementBlock(Fragment, null, renderList(cards.value, ([label, value, unit, icon]) => {
                  return openBlock(), createElementBlock("article", { key: label }, [
                    createBaseVNode("div", _hoisted_31, [
                      (openBlock(), createBlock(resolveDynamicComponent(icon), {
                        class: "metric-icon",
                        "aria-hidden": "true"
                      })),
                      createTextVNode(toDisplayString(label), 1)
                    ]),
                    createBaseVNode("div", _hoisted_32, [
                      createTextVNode(toDisplayString(value ?? "—") + " ", 1),
                      createBaseVNode("small", null, toDisplayString(unit), 1)
                    ])
                  ]);
                }), 128))
              ]),
              ingestHealthUnavailable.value && healthUpdated.value ? (openBlock(), createElementBlock("p", _hoisted_33, "采集统计暂不可用，以下显示 " + toDisplayString(unref(cacheUpdateFormat).format(healthUpdated.value)) + " 的数据。", 1)) : createCommentVNode("", true),
              createBaseVNode("article", _hoisted_34, [
                createBaseVNode("section", {
                  class: normalizeClass(["panel volume-panel", { "ingest-alert": ingestAlert.value }])
                }, [
                  createBaseVNode("div", _hoisted_35, [
                    createBaseVNode("h2", _hoisted_36, [
                      createVNode(unref(data_line_default), { "aria-hidden": "true" }),
                      _cache[116] || (_cache[116] = createTextVNode("采集健康 ", -1)),
                      createBaseVNode("span", { class: "config-path" }, "每 " + toDisplayString(realtimeRefreshSeconds) + " 秒更新")
                    ]),
                    createBaseVNode("span", {
                      class: normalizeClass(["badge", ingestAlert.value ? "offline" : ingestStall.value || ingestMissing.value || ingestHealthUnavailable.value || ingestLatest.value.empty_payload > 0 ? "warning" : ingestLatest.value.submitted ? "good" : "neutral"]),
                      role: "status"
                    }, toDisplayString(ingestHealthUnavailable.value ? "统计暂不可用" : ingestAlert.value ? "告警：正在丢弃数据" : ingestStall.value ? "注意：归档落后" : ingestMissing.value ? "统计缺失" : ingestLatest.value.empty_payload > 0 ? "收到空报文" : ingestLatest.value.submitted ? "正常" : ingestLatest.value.minute != null ? "无提交" : "等待统计"), 3)
                  ]),
                  visibleMinutes.value.length ? (openBlock(), createElementBlock(Fragment, { key: 0 }, [
                    createBaseVNode("div", _hoisted_37, [
                      createBaseVNode("strong", null, [
                        _cache[117] || (_cache[117] = createTextVNode("每分钟提交量 ", -1)),
                        ingestPeak.value ? (openBlock(), createElementBlock("small", _hoisted_38, "峰值 " + toDisplayString(cacheCount(ingestPeak.value)), 1)) : createCommentVNode("", true)
                      ]),
                      createBaseVNode("div", _hoisted_39, [
                        (openBlock(), createElementBlock(Fragment, null, renderList([15, 30, 60], (n) => {
                          return createBaseVNode("button", {
                            key: n,
                            "aria-pressed": trendMinutes.value === n,
                            onClick: ($event) => trendMinutes.value = n
                          }, toDisplayString(n) + " 分钟", 9, _hoisted_40);
                        }), 64))
                      ])
                    ]),
                    createBaseVNode("div", _hoisted_41, [
                      createBaseVNode("div", _hoisted_42, [
                        (openBlock(), createElementBlock(Fragment, null, renderList(4, (n) => {
                          return createBaseVNode("i", { key: n });
                        }), 64))
                      ]),
                      !ingestPeak.value ? (openBlock(), createElementBlock("span", _hoisted_43, "所选时段暂无提交记录")) : createCommentVNode("", true),
                      createBaseVNode("div", _hoisted_44, [
                        (openBlock(true), createElementBlock(Fragment, null, renderList(visibleMinutes.value, (row) => {
                          return openBlock(), createElementBlock("span", {
                            key: row.minute,
                            class: normalizeClass(row.color),
                            style: normalizeStyle({ height: row.color === "missing" ? "8%" : ingestBar(row) }),
                            title: `${minuteLabel(row.minute)} · ${row.label}${row.color === "missing" ? "" : ` · 提交 ${row.submitted} · 写入 ${row.written} · 丢弃 ${row.dropped} · 空报文 ${row.empty_payload ?? 0} · 入队 ${row.push_max_ms ?? 0} ms`}`
                          }, null, 14, _hoisted_45);
                        }), 128))
                      ])
                    ]),
                    createBaseVNode("div", _hoisted_46, [
                      (openBlock(true), createElementBlock(Fragment, null, renderList(trendTicks.value, (minute) => {
                        return openBlock(), createElementBlock("span", { key: minute }, toDisplayString(minuteLabel(minute)), 1);
                      }), 128))
                    ]),
                    createBaseVNode("ul", _hoisted_47, [
                      (openBlock(), createElementBlock(Fragment, null, renderList(ingestLabels, (label, color) => {
                        return createBaseVNode("li", { key: color }, [
                          createBaseVNode("i", {
                            class: normalizeClass(color),
                            "aria-hidden": "true"
                          }, null, 2),
                          createTextVNode(toDisplayString(label), 1)
                        ]);
                      }), 64))
                    ])
                  ], 64)) : (openBlock(), createElementBlock("p", _hoisted_48, toDisplayString(ingestHealthUnavailable.value ? "暂时无法读取采集统计" : "等待采集统计写入…"), 1))
                ], 2),
                createBaseVNode("section", _hoisted_49, [
                  createBaseVNode("div", _hoisted_50, [
                    createBaseVNode("h3", _hoisted_51, [
                      createVNode(unref(box_default), { "aria-hidden": "true" }),
                      _cache[118] || (_cache[118] = createTextVNode("波形缓存", -1))
                    ]),
                    cacheCurrent.value ? (openBlock(), createElementBlock("span", _hoisted_52, toDisplayString(unref(cacheUpdateFormat).format(cacheCurrent.value.updated_at * 1e3)) + " 更新", 1)) : createCommentVNode("", true)
                  ]),
                  cacheCurrent.value ? (openBlock(), createElementBlock(Fragment, { key: 0 }, [
                    createBaseVNode("div", _hoisted_53, [
                      createBaseVNode("div", _hoisted_54, [
                        createBaseVNode("div", _hoisted_55, [
                          _cache[119] || (_cache[119] = createBaseVNode("span", null, "内存占用", -1)),
                          createBaseVNode("small", null, "总计 " + toDisplayString(size(cacheCurrent.value.capacity_bytes)), 1)
                        ]),
                        createBaseVNode("div", {
                          class: "cache-ring",
                          role: "meter",
                          "aria-label": "波形缓存占用",
                          "aria-valuenow": cacheUsage.value,
                          "aria-valuemin": "0",
                          "aria-valuemax": "100"
                        }, [
                          (openBlock(), createElementBlock("svg", _hoisted_57, [
                            _cache[120] || (_cache[120] = createBaseVNode("circle", {
                              cx: "30",
                              cy: "30",
                              r: "27",
                              stroke: "#e5edfd"
                            }, null, -1)),
                            cacheUsage.value ? (openBlock(), createElementBlock("circle", {
                              key: 0,
                              cx: "30",
                              cy: "30",
                              r: "27",
                              pathLength: "100",
                              "stroke-dasharray": `${cacheUsage.value} 100`,
                              stroke: "currentColor",
                              "stroke-linecap": "round",
                              transform: "rotate(-90 30 30)"
                            }, null, 8, _hoisted_58)) : createCommentVNode("", true)
                          ])),
                          createBaseVNode("div", _hoisted_59, [
                            createBaseVNode("b", null, toDisplayString(cacheUsage.value.toFixed(1)) + "%", 1),
                            createBaseVNode("small", null, "已用 " + toDisplayString(size(cacheCurrent.value.bytes)), 1)
                          ])
                        ], 8, _hoisted_56)
                      ]),
                      createBaseVNode("div", _hoisted_60, [
                        createBaseVNode("div", _hoisted_61, [
                          _cache[121] || (_cache[121] = createBaseVNode("span", null, "实际留存", -1)),
                          createBaseVNode("small", null, "近 " + toDisplayString(ingestHealth.value?.window_minutes ?? 60) + " 分钟", 1)
                        ]),
                        createBaseVNode("b", null, toDisplayString(cacheDuration(cacheCurrent.value.span_seconds)), 1),
                        createVNode(unref(MetricTrend), {
                          metric: retentionMetric,
                          rows: cacheTimeline.value
                        }, null, 8, ["rows"])
                      ])
                    ]),
                    cacheCurrent.value.bytes > cacheCurrent.value.capacity_bytes ? (openBlock(), createElementBlock("small", _hoisted_62, "正在清除最早的缓存")) : createCommentVNode("", true),
                    createBaseVNode("dl", _hoisted_63, [
                      createBaseVNode("div", null, [
                        _cache[123] || (_cache[123] = createBaseVNode("dt", null, "缓存报文", -1)),
                        createBaseVNode("dd", null, [
                          createTextVNode(toDisplayString(cacheCount(cacheCurrent.value.packets)) + " ", 1),
                          _cache[122] || (_cache[122] = createBaseVNode("small", null, "条", -1))
                        ]),
                        cacheMinute.value ? (openBlock(), createElementBlock("small", _hoisted_64, "近 1 分钟清理 " + toDisplayString(cacheCount(cacheMinute.value.evicted)) + " 条", 1)) : createCommentVNode("", true)
                      ]),
                      createBaseVNode("div", null, [
                        _cache[125] || (_cache[125] = createBaseVNode("dt", null, "数据回补", -1)),
                        createBaseVNode("dd", null, [
                          createTextVNode(toDisplayString(cacheCount(cacheMinute.value?.replayed_windows)) + " ", 1),
                          _cache[124] || (_cache[124] = createBaseVNode("small", null, "个区间", -1))
                        ]),
                        cacheMinute.value ? (openBlock(), createElementBlock("small", _hoisted_65, "巡检 " + toDisplayString(cacheCount(cacheMinute.value.checked_windows)) + " 个区间", 1)) : createCommentVNode("", true)
                      ])
                    ])
                  ], 64)) : (openBlock(), createElementBlock("p", _hoisted_66, toDisplayString(ingestHealthUnavailable.value ? "暂时无法读取波形缓存状态" : "等待波形缓存数据…"), 1))
                ]),
                createBaseVNode("section", _hoisted_67, [
                  createBaseVNode("h3", null, [
                    createVNode(unref(odometer_default), { "aria-hidden": "true" }),
                    _cache[126] || (_cache[126] = createTextVNode("采集指标 ", -1)),
                    createBaseVNode("small", null, "采集 " + toDisplayString(ingestHealth.value?.window_minutes ?? 60) + " 分钟　·　文件与磁盘 5 分钟", 1)
                  ]),
                  createBaseVNode("div", _hoisted_68, [
                    (openBlock(true), createElementBlock(Fragment, null, renderList(ingestCharts.value, (item) => {
                      return openBlock(), createElementBlock("section", {
                        key: item.id,
                        class: normalizeClass(["mini-metric", { "metric-danger": item.danger, "metric-warning": item.warning && !item.danger }])
                      }, [
                        item.values.length > 1 ? (openBlock(), createElementBlock("div", _hoisted_69, [
                          (openBlock(true), createElementBlock(Fragment, null, renderList(item.values, (value, i) => {
                            return openBlock(), createElementBlock("div", {
                              key: i,
                              class: normalizeClass({ flagged: item.flagged[i] })
                            }, [
                              createBaseVNode("h4", null, [
                                createBaseVNode("i", {
                                  style: normalizeStyle({ background: item.lines[i][2] })
                                }, null, 4),
                                createTextVNode(toDisplayString(item.lines[i][1]), 1)
                              ]),
                              createBaseVNode("b", null, toDisplayString(value), 1)
                            ], 2);
                          }), 128))
                        ])) : (openBlock(), createElementBlock(Fragment, { key: 1 }, [
                          createBaseVNode("h4", null, toDisplayString(item.title), 1),
                          createBaseVNode("b", null, toDisplayString(item.values[0]), 1)
                        ], 64)),
                        createBaseVNode("div", {
                          class: normalizeClass({ "capacity-row": item.usage != null })
                        }, [
                          item.usage != null ? (openBlock(), createElementBlock("div", _hoisted_70, [
                            createBaseVNode("meter", {
                              min: "0",
                              max: "100",
                              value: Math.min(100, item.usage),
                              "aria-label": item.title + "占用率"
                            }, null, 8, _hoisted_71),
                            createBaseVNode("span", null, toDisplayString(item.usage.toFixed(1)) + "%", 1)
                          ])) : createCommentVNode("", true),
                          createVNode(unref(MetricTrend), {
                            metric: item,
                            rows: item.live ? diskSamples.value : ingestTimeline.value
                          }, null, 8, ["metric", "rows"])
                        ], 2),
                        item.note ? (openBlock(), createElementBlock("small", _hoisted_72, toDisplayString(item.note), 1)) : createCommentVNode("", true)
                      ], 2);
                    }), 128))
                  ])
                ]),
                ingestStations.value.length ? (openBlock(), createElementBlock("section", _hoisted_73, [
                  _cache[128] || (_cache[128] = createBaseVNode("div", { class: "panel-heading" }, [
                    createBaseVNode("h3", { id: "ingest-stations-title" }, "丢帧台站"),
                    createBaseVNode("span", { class: "config-path" }, "最近 10 分钟累计 · 详情为最近一次异常原因")
                  ], -1)),
                  createBaseVNode("div", _hoisted_74, [
                    createBaseVNode("table", null, [
                      _cache[127] || (_cache[127] = createBaseVNode("thead", null, [
                        createBaseVNode("tr", null, [
                          createBaseVNode("th", { scope: "col" }, "台站"),
                          createBaseVNode("th", { scope: "col" }, "时间越界"),
                          createBaseVNode("th", { scope: "col" }, "格式错误"),
                          createBaseVNode("th", { scope: "col" }, "空报文"),
                          createBaseVNode("th", { scope: "col" }, "详情")
                        ])
                      ], -1)),
                      createBaseVNode("tbody", null, [
                        (openBlock(true), createElementBlock(Fragment, null, renderList(ingestStations.value, (row) => {
                          return openBlock(), createElementBlock("tr", {
                            key: row.station
                          }, [
                            createBaseVNode("td", null, toDisplayString(row.station), 1),
                            createBaseVNode("td", null, toDisplayString(row.stale), 1),
                            createBaseVNode("td", null, toDisplayString(row.invalid), 1),
                            createBaseVNode("td", null, toDisplayString(row.empty_payload ?? 0), 1),
                            createBaseVNode("td", {
                              class: "detail-cell",
                              title: row.detail
                            }, toDisplayString(row.detail || "—"), 9, _hoisted_75)
                          ]);
                        }), 128))
                      ])
                    ])
                  ])
                ])) : createCommentVNode("", true)
              ]),
              createVNode(Jopens, {
                view: "status",
                api,
                onReview: openHourReview
              }, {
                trend: withCtx(({ metric, rows: rows2 }) => [
                  createVNode(unref(MetricTrend), {
                    metric,
                    rows: rows2
                  }, null, 8, ["metric", "rows"])
                ]),
                _: 1
              }),
              createBaseVNode("article", _hoisted_76, [
                createBaseVNode("div", _hoisted_77, [
                  createBaseVNode("h2", null, [
                    _cache[129] || (_cache[129] = createTextVNode("在线台站 ", -1)),
                    live.value ? (openBlock(), createElementBlock("span", _hoisted_78, toDisplayString(live.value.online) + " 台", 1)) : createCommentVNode("", true),
                    _cache[130] || (_cache[130] = createTextVNode()),
                    live.value ? (openBlock(), createElementBlock("span", _hoisted_79, "每 " + toDisplayString(realtimeRefreshSeconds) + " 秒刷新 · 近 " + toDisplayString(live.value.window_seconds) + " 秒波形", 1)) : createCommentVNode("", true)
                  ])
                ]),
                stationDetailsFailed.value ? (openBlock(), createElementBlock("p", _hoisted_80, " 台站资料刷新失败。" + toDisplayString(stationDetailsUpdated.value ? "归档信息可能已过期，上次更新于北京时间 " + unref(cacheUpdateFormat).format(stationDetailsUpdated.value) : "归档信息暂不可用") + "。 ", 1)) : createCommentVNode("", true),
                createBaseVNode("div", _hoisted_81, [
                  createBaseVNode("table", null, [
                    createBaseVNode("thead", null, [
                      createBaseVNode("tr", null, [
                        (openBlock(true), createElementBlock(Fragment, null, renderList(columns.live, ([key, label]) => {
                          return openBlock(), createElementBlock("th", {
                            key,
                            scope: "col"
                          }, toDisplayString(label), 1);
                        }), 128))
                      ])
                    ]),
                    createBaseVNode("tbody", null, [
                      (openBlock(true), createElementBlock(Fragment, null, renderList(liveRows.value, (row) => {
                        return openBlock(), createElementBlock("tr", {
                          key: stationKey(row)
                        }, [
                          (openBlock(true), createElementBlock(Fragment, null, renderList(columns.live, ([key]) => {
                            return openBlock(), createElementBlock("td", { key }, toDisplayString(showCell(row, key)), 1);
                          }), 128))
                        ]);
                      }), 128)),
                      !liveRows.value.length ? (openBlock(), createElementBlock("tr", _hoisted_82, [
                        createBaseVNode("td", {
                          colspan: columns.live.length,
                          class: "empty",
                          role: "status"
                        }, toDisplayString(liveError.value || (liveLoading.value ? "正在读取在线台站…" : "当前没有在线台站")), 9, _hoisted_83)
                      ])) : createCommentVNode("", true)
                    ])
                  ])
                ])
              ])
            ], 64)) : createCommentVNode("", true),
            page.value === "overview" ? (openBlock(), createElementBlock("article", _hoisted_84, [
              createBaseVNode("div", _hoisted_85, [
                createBaseVNode("h2", _hoisted_86, "最近 " + toDisplayString(archiveDays.value) + " 天数据采集量", 1),
                createBaseVNode("div", _hoisted_87, [
                  (openBlock(), createElementBlock(Fragment, null, renderList([7, 15, 30], (n) => {
                    return createBaseVNode("button", {
                      key: n,
                      type: "button",
                      "aria-pressed": archiveDays.value === n,
                      onClick: ($event) => archiveDays.value = n
                    }, toDisplayString(n) + " 天", 9, _hoisted_88);
                  }), 64))
                ])
              ]),
              state.overview?.deferred_raw ? (openBlock(), createElementBlock("p", _hoisted_89, "有 " + toDisplayString(state.overview.deferred_raw) + " 个多通道波形包暂时无法确定排列，已自动暂存。", 1)) : createCommentVNode("", true),
              archiveTrend.value ? (openBlock(), createElementBlock(Fragment, { key: 1 }, [
                createBaseVNode("div", _hoisted_90, [
                  createBaseVNode("span", null, [
                    _cache[131] || (_cache[131] = createTextVNode("累计 ", -1)),
                    createBaseVNode("b", null, toDisplayString(size(archiveTrend.value.total)), 1)
                  ]),
                  createBaseVNode("span", null, [
                    _cache[132] || (_cache[132] = createTextVNode("日均 ", -1)),
                    createBaseVNode("b", null, toDisplayString(size(Math.round(archiveTrend.value.total / archiveDays.value))), 1)
                  ]),
                  createBaseVNode("span", null, [
                    _cache[133] || (_cache[133] = createTextVNode("单日峰值 ", -1)),
                    createBaseVNode("b", null, toDisplayString(size(archiveTrend.value.peak)), 1)
                  ])
                ]),
                createBaseVNode("div", _hoisted_91, [
                  createBaseVNode("div", _hoisted_92, [
                    (openBlock(), createElementBlock(Fragment, null, renderList([4, 3, 2, 1, 0], (tick) => {
                      return createBaseVNode("span", { key: tick }, toDisplayString(archiveTrend.value.peak ? size(archiveTrend.value.scale * tick / 4) : ""), 1);
                    }), 64))
                  ]),
                  createBaseVNode("div", {
                    class: normalizeClass(["archive-bars", "days-" + archiveDays.value])
                  }, [
                    !archiveTrend.value.peak ? (openBlock(), createElementBlock("span", _hoisted_93, "所选时段暂无归档数据")) : createCommentVNode("", true),
                    (openBlock(true), createElementBlock(Fragment, null, renderList(archiveTrend.value.days, ({ day, bytes }, i) => {
                      return openBlock(), createElementBlock("button", {
                        key: day,
                        type: "button",
                        "aria-label": day + " " + size(bytes),
                        class: normalizeClass({ right: i >= archiveDays.value / 2 })
                      }, [
                        createBaseVNode("i", {
                          style: normalizeStyle({ height: 100 * bytes / archiveTrend.value.scale + "%" })
                        }, null, 4),
                        createBaseVNode("time", { datetime: day }, toDisplayString(day.slice(5)), 9, _hoisted_95),
                        createBaseVNode("span", _hoisted_96, toDisplayString(day) + " · " + toDisplayString(size(bytes)), 1)
                      ], 10, _hoisted_94);
                    }), 128))
                  ], 2)
                ]),
                createBaseVNode("p", _hoisted_97, "按北京时间统计每日归档量 · 更新于 " + toDisplayString(show(state.overview.archive_updated, "latest")), 1)
              ], 64)) : (openBlock(), createElementBlock("p", _hoisted_98, toDisplayString(refreshError.value ? "归档统计暂不可用" : "等待归档统计更新…"), 1))
            ])) : page.value === "storage" ? (openBlock(), createElementBlock(Fragment, { key: 3 }, [
              createBaseVNode("nav", _hoisted_99, [
                (openBlock(), createElementBlock(Fragment, null, renderList(settingsNavigation, ([key, label, Icon2]) => {
                  return createBaseVNode("button", {
                    key,
                    type: "button",
                    "aria-pressed": settingsSection.value === key,
                    onClick: ($event) => settingsSection.value = key
                  }, [
                    (openBlock(), createBlock(resolveDynamicComponent(Icon2), { "aria-hidden": "true" })),
                    createTextVNode(" " + toDisplayString(label) + " ", 1),
                    settingsStatus[key]?.dirty ? (openBlock(), createElementBlock("span", _hoisted_101)) : createCommentVNode("", true)
                  ], 8, _hoisted_100);
                }), 64))
              ]),
              settingsSection.value === "runtime" ? (openBlock(), createElementBlock("div", _hoisted_102, [
                createBaseVNode("div", _hoisted_103, [
                  createBaseVNode("article", _hoisted_104, [
                    _cache[135] || (_cache[135] = createBaseVNode("h2", null, "本地缓冲", -1)),
                    createBaseVNode("p", _hoisted_105, [
                      createTextVNode(toDisplayString(size(state.storage?.available)) + " ", 1),
                      _cache[134] || (_cache[134] = createBaseVNode("small", null, "可用", -1))
                    ]),
                    createBaseVNode("p", _hoisted_106, toDisplayString(state.storage?.path || "—"), 1),
                    state.storage?.capacity ? (openBlock(), createElementBlock("p", _hoisted_107, "总容量 " + toDisplayString(size(state.storage.capacity)), 1)) : createCommentVNode("", true),
                    state.storage?.archivetime ? (openBlock(), createElementBlock("p", _hoisted_108, "归档等待期 " + toDisplayString(state.storage.archivetime), 1)) : createCommentVNode("", true),
                    state.storage && !state.storage.accessible ? (openBlock(), createElementBlock("span", _hoisted_109, "不可访问")) : state.storage?.capacity && state.storage.available < state.storage.capacity / 10 ? (openBlock(), createElementBlock("span", _hoisted_110, "可用空间低于 10%")) : createCommentVNode("", true)
                  ]),
                  createBaseVNode("article", _hoisted_111, [
                    _cache[137] || (_cache[137] = createBaseVNode("h2", null, "SAC 文件", -1)),
                    createBaseVNode("p", _hoisted_112, [
                      createTextVNode(toDisplayString(cacheCount(state.storage?.files)) + " ", 1),
                      _cache[136] || (_cache[136] = createBaseVNode("small", null, "个", -1))
                    ]),
                    createBaseVNode("p", _hoisted_113, "已索引 " + toDisplayString(size(state.storage?.indexed_bytes)), 1),
                    createBaseVNode("p", _hoisted_114, "到期待封存 " + toDisplayString(cacheCount(state.storage?.pending_archives)) + " 路小时波形", 1),
                    state.storage?.oldest_pending_hour ? (openBlock(), createElementBlock("p", _hoisted_115, "最早 " + toDisplayString(show(state.storage.oldest_pending_hour, "seen")), 1)) : createCommentVNode("", true)
                  ]),
                  createBaseVNode("article", _hoisted_116, [
                    _cache[138] || (_cache[138] = createBaseVNode("h2", null, "数据库", -1)),
                    createBaseVNode("p", _hoisted_117, toDisplayString(size(state.storage?.database_bytes)), 1),
                    state.storage?.database_capacity ? (openBlock(), createElementBlock("p", _hoisted_118, "所在磁盘 " + toDisplayString(size(state.storage.database_available)) + " 可用 / " + toDisplayString(size(state.storage.database_capacity)), 1)) : createCommentVNode("", true),
                    state.storage?.database_low_space ? (openBlock(), createElementBlock("span", _hoisted_119, "可用空间低于 10%")) : createCommentVNode("", true)
                  ]),
                  createBaseVNode("article", _hoisted_120, [
                    _cache[139] || (_cache[139] = createBaseVNode("h2", null, "MQTT 连接", -1)),
                    createBaseVNode("span", {
                      class: normalizeClass(["badge", mqttIndicator.value.tone]),
                      role: "status"
                    }, toDisplayString(mqttIndicator.value.detail ? mqttIndicator.value.text + " · " + mqttIndicator.value.detail : mqttIndicator.value.text), 3),
                    createBaseVNode("p", _hoisted_121, toDisplayString(state.storage?.mqtt_broker || "—"), 1)
                  ])
                ]),
                createBaseVNode("section", _hoisted_122, [
                  createBaseVNode("div", _hoisted_123, [
                    _cache[141] || (_cache[141] = createBaseVNode("h2", { id: "settings-target-status-title" }, "归档位置运行状态", -1)),
                    createVNode(unref(ElButton), {
                      "native-type": "button",
                      onClick: _cache[6] || (_cache[6] = ($event) => settingsSection.value = "storage")
                    }, {
                      default: withCtx(() => [..._cache[140] || (_cache[140] = [
                        createTextVNode("归档设置", -1)
                      ])]),
                      _: 1
                    })
                  ]),
                  state.storage?.archive_targets_pending ? (openBlock(), createElementBlock("p", _hoisted_124, "归档位置正在切换，当前转存批次结束后生效。")) : createCommentVNode("", true),
                  state.storage?.archive_targets?.length ? (openBlock(), createElementBlock("div", _hoisted_125, [
                    (openBlock(true), createElementBlock(Fragment, null, renderList(state.storage.archive_targets, (target) => {
                      return openBlock(), createElementBlock("article", {
                        key: target.id,
                        class: "settings-archive-card"
                      }, [
                        createBaseVNode("header", null, [
                          createBaseVNode("h3", null, toDisplayString(target.id), 1),
                          createBaseVNode("span", {
                            class: normalizeClass(["badge", target.error ? "offline" : target.phase === "processing" || target.checked ? "good" : ""])
                          }, toDisplayString(archivePhases[target.phase] || (target.error ? "待重试" : target.checked ? "可用" : "检测中")), 3)
                        ]),
                        createBaseVNode("p", _hoisted_126, toDisplayString(target.path), 1),
                        target.error ? (openBlock(), createElementBlock("p", _hoisted_127, toDisplayString(target.error), 1)) : createCommentVNode("", true),
                        target.volume_token ? (openBlock(), createElementBlock(Fragment, { key: 1 }, [
                          createBaseVNode("p", _hoisted_128, "当前存储 " + toDisplayString(target.candidate_volume), 1),
                          createVNode(unref(ElButton), {
                            "native-type": "button",
                            onClick: ($event) => confirmArchiveVolume(target)
                          }, {
                            default: withCtx(() => [..._cache[142] || (_cache[142] = [
                              createTextVNode("确认绑定当前存储", -1)
                            ])]),
                            _: 1
                          }, 8, ["onClick"])
                        ], 64)) : createCommentVNode("", true),
                        createBaseVNode("dl", _hoisted_129, [
                          createBaseVNode("div", null, [
                            _cache[143] || (_cache[143] = createBaseVNode("dt", null, "可用空间", -1)),
                            createBaseVNode("dd", null, toDisplayString(size(target.capacity ? target.available : null)), 1),
                            target.capacity ? (openBlock(), createElementBlock("dd", _hoisted_130, "总容量 " + toDisplayString(size(target.capacity)), 1)) : createCommentVNode("", true)
                          ]),
                          createBaseVNode("div", null, [
                            _cache[144] || (_cache[144] = createBaseVNode("dt", null, "待转存", -1)),
                            createBaseVNode("dd", null, toDisplayString(target.counts_ready ? cacheCount(target.pending_files) + " 个" : "—"), 1),
                            target.counts_ready ? (openBlock(), createElementBlock("dd", _hoisted_131, toDisplayString(size(target.pending_bytes)), 1)) : createCommentVNode("", true)
                          ]),
                          createBaseVNode("div", null, [
                            _cache[145] || (_cache[145] = createBaseVNode("dt", null, "已转存", -1)),
                            createBaseVNode("dd", null, toDisplayString(target.counts_ready ? cacheCount(target.archived_files) + " 个" : "—"), 1),
                            target.counts_ready ? (openBlock(), createElementBlock("dd", _hoisted_132, toDisplayString(size(target.archived_bytes)), 1)) : createCommentVNode("", true)
                          ])
                        ]),
                        target.counts_ready && target.cleanup_pending_files ? (openBlock(), createElementBlock("p", _hoisted_133, toDisplayString(target.cleanup_pending_files) + " 个本地副本待清理", 1)) : createCommentVNode("", true),
                        createBaseVNode("details", _hoisted_134, [
                          _cache[151] || (_cache[151] = createBaseVNode("summary", null, "运行详情", -1)),
                          createBaseVNode("dl", null, [
                            _cache[146] || (_cache[146] = createBaseVNode("dt", null, "最低保留空间", -1)),
                            createBaseVNode("dd", null, toDisplayString(target.min_free_gib ?? 0) + " GiB", 1),
                            _cache[147] || (_cache[147] = createBaseVNode("dt", null, "最近检查", -1)),
                            createBaseVNode("dd", null, toDisplayString(show(target.last_check_at, "seen")), 1),
                            _cache[148] || (_cache[148] = createBaseVNode("dt", null, "下次检查", -1)),
                            createBaseVNode("dd", null, toDisplayString(show(target.next_check_at, "seen")), 1),
                            _cache[149] || (_cache[149] = createBaseVNode("dt", null, "最近转存", -1)),
                            createBaseVNode("dd", null, toDisplayString(show(target.last_moved_at, "seen")), 1),
                            _cache[150] || (_cache[150] = createBaseVNode("dt", null, "最近一轮转存", -1)),
                            createBaseVNode("dd", null, toDisplayString(target.last_check_at ? target.last_batch + " 个" : "—"), 1)
                          ]),
                          _cache[152] || (_cache[152] = createBaseVNode("p", { class: "config-path" }, "以上时间均为北京时间。", -1))
                        ])
                      ]);
                    }), 128))
                  ])) : (openBlock(), createElementBlock("p", _hoisted_135, toDisplayString(state.storage ? "暂无运行中的归档位置。" : refreshError.value ? "归档运行状态暂不可用。" : "正在读取归档运行状态…"), 1))
                ])
              ])) : settingsSection.value === "storage" ? (openBlock(), createElementBlock("form", {
                key: 1,
                class: "panel settings-config interactive-form",
                onSubmit: _cache[26] || (_cache[26] = withModifiers(($event) => saveSettings("storage"), ["prevent"]))
              }, [
                createBaseVNode("section", _hoisted_136, [
                  createBaseVNode("div", _hoisted_137, [
                    _cache[154] || (_cache[154] = createBaseVNode("h2", { id: "settings-buffer-title" }, "本地采集", -1)),
                    createVNode(unref(ElButton), {
                      "native-type": "button",
                      disabled: !state.settings || settingsStatus.storage.saving,
                      onClick: useMaximumIO
                    }, {
                      default: withCtx(() => [..._cache[153] || (_cache[153] = [
                        createTextVNode("填入低频写入配置", -1)
                      ])]),
                      _: 1
                    }, 8, ["disabled"])
                  ]),
                  createBaseVNode("fieldset", {
                    class: "settings-edit-fields settings-buffer-fields",
                    disabled: settingsStatus.storage.saving
                  }, [
                    createBaseVNode("label", null, [
                      _cache[155] || (_cache[155] = createTextVNode("本地缓冲路径 ", -1)),
                      createVNode(unref(ElInput), {
                        modelValue: settingsForm.storage,
                        "onUpdate:modelValue": _cache[7] || (_cache[7] = ($event) => settingsForm.storage = $event),
                        "aria-label": "本地缓冲路径",
                        onInput: _cache[8] || (_cache[8] = ($event) => markSettingsDirty("storage"))
                      }, null, 8, ["modelValue"]),
                      _cache[156] || (_cache[156] = createBaseVNode("span", { class: "settings-note" }, "切换缓冲路径前请先复制完整目录。使用空目录时请配套新数据库。", -1))
                    ]),
                    createBaseVNode("label", null, [
                      _cache[158] || (_cache[158] = createTextVNode("磁盘写入模式 ", -1)),
                      withDirectives(createBaseVNode("select", {
                        "onUpdate:modelValue": _cache[9] || (_cache[9] = ($event) => settingsForm.io_profile = $event),
                        "aria-label": "磁盘写入模式",
                        onChange: _cache[10] || (_cache[10] = ($event) => markSettingsDirty("storage"))
                      }, [..._cache[157] || (_cache[157] = [
                        createBaseVNode("option", { value: "standard" }, "实时优先 · 5 秒 / 32 MiB", -1),
                        createBaseVNode("option", { value: "balanced" }, "均衡模式 · 10 秒 / 128 MiB", -1),
                        createBaseVNode("option", { value: "maximum" }, "低频写入 · 30 秒 / 256 MiB", -1)
                      ])], 544), [
                        [vModelSelect, settingsForm.io_profile]
                      ]),
                      _cache[159] || (_cache[159] = createBaseVNode("span", { class: "settings-note" }, "每路独立计量。延长合并时间会增加断电时未落盘的数据量。", -1))
                    ]),
                    createBaseVNode("label", null, [
                      _cache[160] || (_cache[160] = createTextVNode("归档总限速（MiB/s） ", -1)),
                      createVNode(unref(ElInput), {
                        modelValue: settingsForm.archive_mib_s,
                        "onUpdate:modelValue": _cache[11] || (_cache[11] = ($event) => settingsForm.archive_mib_s = $event),
                        "aria-label": "归档总限速（MiB/s）",
                        type: "number",
                        min: "0",
                        max: "1024",
                        step: "1",
                        required: "",
                        onInput: _cache[12] || (_cache[12] = ($event) => markSettingsDirty("storage"))
                      }, null, 8, ["modelValue"]),
                      _cache[161] || (_cache[161] = createBaseVNode("span", { class: "settings-note" }, "0 表示不限速。启用限速后，实时写入繁忙时自动降速。", -1))
                    ]),
                    createBaseVNode("label", null, [
                      _cache[162] || (_cache[162] = createTextVNode("波形缓存容量（MiB） ", -1)),
                      createVNode(unref(ElInput), {
                        modelValue: settingsForm.MemoryCache,
                        "onUpdate:modelValue": _cache[13] || (_cache[13] = ($event) => settingsForm.MemoryCache = $event),
                        "aria-label": "波形缓存容量（MiB）",
                        type: "number",
                        min: "1",
                        step: "1",
                        required: "",
                        onInput: _cache[14] || (_cache[14] = ($event) => markSettingsDirty("storage"))
                      }, null, 8, ["modelValue"]),
                      _cache[163] || (_cache[163] = createBaseVNode("span", { class: "settings-note" }, "保存后在线调整内存容量。", -1))
                    ]),
                    createBaseVNode("label", null, [
                      _cache[164] || (_cache[164] = createTextVNode("MQTT 接收队列（MiB） ", -1)),
                      createVNode(unref(ElInput), {
                        modelValue: settingsForm.mqtt_queue_mib,
                        "onUpdate:modelValue": _cache[15] || (_cache[15] = ($event) => settingsForm.mqtt_queue_mib = $event),
                        "aria-label": "MQTT 接收队列（MiB）",
                        type: "number",
                        min: "1",
                        max: "16384",
                        step: "1",
                        required: "",
                        onInput: _cache[16] || (_cache[16] = ($event) => markSettingsDirty("storage"))
                      }, null, 8, ["modelValue"]),
                      _cache[165] || (_cache[165] = createBaseVNode("span", { class: "settings-note" }, "缩容时保留积压，容量不足时拒收新包。", -1))
                    ]),
                    createBaseVNode("label", null, [
                      _cache[166] || (_cache[166] = createTextVNode("JOPENS 接收队列（包） ", -1)),
                      createVNode(unref(ElInput), {
                        modelValue: settingsForm.jopens_queue_packets,
                        "onUpdate:modelValue": _cache[17] || (_cache[17] = ($event) => settingsForm.jopens_queue_packets = $event),
                        "aria-label": "JOPENS 接收队列（包）",
                        type: "number",
                        min: "1",
                        max: "131072",
                        step: "1",
                        required: "",
                        onInput: _cache[18] || (_cache[18] = ($event) => markSettingsDirty("storage"))
                      }, null, 8, ["modelValue"]),
                      _cache[167] || (_cache[167] = createBaseVNode("span", { class: "settings-note" }, "在线调整，队列满时等待写入。", -1))
                    ]),
                    createBaseVNode("label", null, [
                      _cache[168] || (_cache[168] = createTextVNode("MQTT 迟到接收时限 ", -1)),
                      createVNode(unref(ElInput), {
                        modelValue: settingsForm.mqtt_max_past,
                        "onUpdate:modelValue": _cache[19] || (_cache[19] = ($event) => settingsForm.mqtt_max_past = $event),
                        "aria-label": "MQTT 迟到接收时限",
                        placeholder: "例如 720h",
                        onInput: _cache[20] || (_cache[20] = ($event) => markSettingsDirty("storage"))
                      }, null, 8, ["modelValue"]),
                      _cache[169] || (_cache[169] = createBaseVNode("span", { class: "settings-note" }, "超过时限的 MQTT 数据将被忽略，保存后生效。", -1))
                    ]),
                    createBaseVNode("label", null, [
                      _cache[170] || (_cache[170] = createTextVNode("归档等待期 ", -1)),
                      createVNode(unref(ElInput), {
                        modelValue: settingsForm.archivetime,
                        "onUpdate:modelValue": _cache[21] || (_cache[21] = ($event) => settingsForm.archivetime = $event),
                        "aria-label": "归档等待期",
                        placeholder: "例如 24h",
                        onInput: _cache[22] || (_cache[22] = ($event) => markSettingsDirty("storage"))
                      }, null, 8, ["modelValue"]),
                      _cache[171] || (_cache[171] = createBaseVNode("span", { class: "settings-note" }, "归档前额外保留 2 小时缓冲，保存后生效。", -1))
                    ])
                  ], 8, _hoisted_138)
                ]),
                createBaseVNode("section", _hoisted_139, [
                  createBaseVNode("div", _hoisted_140, [
                    _cache[173] || (_cache[173] = createBaseVNode("div", null, [
                      createBaseVNode("h2", { id: "settings-archive-title" }, "归档位置"),
                      createBaseVNode("p", { class: "settings-note" }, "保存后在线切换归档位置，已转存的文件仍从原位置读取。")
                    ], -1)),
                    createVNode(unref(ElButton), {
                      "native-type": "button",
                      icon: unref(plus_default),
                      disabled: !state.settings || settingsStatus.storage.saving || settingsForm.archive_targets.length >= 32,
                      onClick: addArchiveTarget
                    }, {
                      default: withCtx(() => [..._cache[172] || (_cache[172] = [
                        createTextVNode("添加归档位置", -1)
                      ])]),
                      _: 1
                    }, 8, ["icon", "disabled"])
                  ]),
                  createBaseVNode("fieldset", {
                    class: "settings-edit-fields settings-target-form",
                    disabled: settingsStatus.storage.saving
                  }, [
                    !settingsForm.archive_targets.length ? (openBlock(), createElementBlock("p", _hoisted_142, "暂无已配置的归档位置。")) : createCommentVNode("", true),
                    (openBlock(true), createElementBlock(Fragment, null, renderList(settingsForm.archive_targets, (target, index) => {
                      return openBlock(), createElementBlock("div", {
                        key: index,
                        class: "archive-target-fields"
                      }, [
                        createBaseVNode("label", null, [
                          _cache[174] || (_cache[174] = createTextVNode("位置编号", -1)),
                          createVNode(unref(ElInput), {
                            modelValue: target.id,
                            "onUpdate:modelValue": ($event) => target.id = $event,
                            "aria-label": "位置 " + (index + 1) + " 编号",
                            onInput: _cache[23] || (_cache[23] = ($event) => markSettingsDirty("storage"))
                          }, null, 8, ["modelValue", "onUpdate:modelValue", "aria-label"])
                        ]),
                        createBaseVNode("label", null, [
                          _cache[175] || (_cache[175] = createTextVNode("路径", -1)),
                          createVNode(unref(ElInput), {
                            modelValue: target.path,
                            "onUpdate:modelValue": ($event) => target.path = $event,
                            "aria-label": "位置 " + (index + 1) + " 路径",
                            placeholder: "服务器上的绝对路径",
                            onInput: _cache[24] || (_cache[24] = ($event) => markSettingsDirty("storage"))
                          }, null, 8, ["modelValue", "onUpdate:modelValue", "aria-label"])
                        ]),
                        createBaseVNode("label", null, [
                          _cache[176] || (_cache[176] = createTextVNode("最低剩余 GiB", -1)),
                          createVNode(unref(ElInput), {
                            modelValue: target.min_free_gib,
                            "onUpdate:modelValue": ($event) => target.min_free_gib = $event,
                            modelModifiers: { number: true },
                            "aria-label": "位置 " + (index + 1) + " 最低剩余空间",
                            type: "number",
                            min: "0",
                            step: "1",
                            onInput: _cache[25] || (_cache[25] = ($event) => markSettingsDirty("storage"))
                          }, null, 8, ["modelValue", "onUpdate:modelValue", "aria-label"])
                        ]),
                        createVNode(unref(ElButton), {
                          "native-type": "button",
                          onClick: ($event) => removeArchiveTarget(index)
                        }, {
                          default: withCtx(() => [..._cache[177] || (_cache[177] = [
                            createTextVNode("移除", -1)
                          ])]),
                          _: 1
                        }, 8, ["onClick"])
                      ]);
                    }), 128)),
                    settingsForm.archive_targets.length ? (openBlock(), createElementBlock("p", _hoisted_143, "编号以英文字母或数字开头，可含短横线和下划线，最多 64 位，大小写视为相同。")) : createCommentVNode("", true)
                  ], 8, _hoisted_141)
                ]),
                createBaseVNode("div", _hoisted_144, [
                  settingsStatus.storage.error ? (openBlock(), createElementBlock("p", _hoisted_145, toDisplayString(settingsStatus.storage.error), 1)) : settingsStatus.storage.message ? (openBlock(), createElementBlock("p", _hoisted_146, toDisplayString(settingsStatus.storage.message), 1)) : createCommentVNode("", true),
                  createVNode(unref(ElButton), {
                    class: "save-button",
                    type: "primary",
                    "native-type": "submit",
                    loading: settingsStatus.storage.saving,
                    disabled: !canSaveSettings("storage")
                  }, {
                    default: withCtx(() => [..._cache[178] || (_cache[178] = [
                      createTextVNode("保存存储设置", -1)
                    ])]),
                    _: 1
                  }, 8, ["loading", "disabled"])
                ])
              ], 32)) : settingsSection.value === "service" ? (openBlock(), createElementBlock("div", _hoisted_147, [
                createBaseVNode("form", {
                  class: "panel settings-config interactive-form",
                  onSubmit: withModifiers(changeAccount, ["prevent"])
                }, [
                  _cache[183] || (_cache[183] = createBaseVNode("div", { class: "panel-heading" }, [
                    createBaseVNode("h2", null, "管理员账号")
                  ], -1)),
                  createBaseVNode("fieldset", {
                    class: "settings-edit-fields settings-mqtt-fields",
                    disabled: account.saving
                  }, [
                    createBaseVNode("label", null, [
                      _cache[179] || (_cache[179] = createTextVNode("用户名", -1)),
                      createVNode(unref(ElInput), {
                        modelValue: account.username,
                        "onUpdate:modelValue": _cache[27] || (_cache[27] = ($event) => account.username = $event),
                        autocomplete: "username"
                      }, null, 8, ["modelValue"])
                    ]),
                    createBaseVNode("label", null, [
                      _cache[180] || (_cache[180] = createTextVNode("新密码（至少 8 位）", -1)),
                      createVNode(unref(ElInput), {
                        modelValue: account.password,
                        "onUpdate:modelValue": _cache[28] || (_cache[28] = ($event) => account.password = $event),
                        type: "password",
                        "show-password": "",
                        autocomplete: "new-password"
                      }, null, 8, ["modelValue"])
                    ]),
                    createBaseVNode("label", null, [
                      _cache[181] || (_cache[181] = createTextVNode("确认新密码", -1)),
                      createVNode(unref(ElInput), {
                        modelValue: account.confirm,
                        "onUpdate:modelValue": _cache[29] || (_cache[29] = ($event) => account.confirm = $event),
                        type: "password",
                        autocomplete: "new-password"
                      }, null, 8, ["modelValue"])
                    ])
                  ], 8, _hoisted_148),
                  createBaseVNode("div", _hoisted_149, [
                    account.confirm && account.password !== account.confirm ? (openBlock(), createElementBlock("p", _hoisted_150, "两次输入的密码不一致")) : account.error ? (openBlock(), createElementBlock("p", _hoisted_151, toDisplayString(account.error), 1)) : createCommentVNode("", true),
                    createVNode(unref(ElButton), {
                      class: "save-button",
                      type: "primary",
                      "native-type": "submit",
                      loading: account.saving,
                      disabled: !canSaveAccount.value
                    }, {
                      default: withCtx(() => [..._cache[182] || (_cache[182] = [
                        createTextVNode("保存并重新登录", -1)
                      ])]),
                      _: 1
                    }, 8, ["loading", "disabled"])
                  ])
                ], 32),
                createBaseVNode("form", {
                  class: "panel settings-config interactive-form",
                  onSubmit: _cache[31] || (_cache[31] = withModifiers(($event) => saveSettings("service"), ["prevent"]))
                }, [
                  _cache[185] || (_cache[185] = createBaseVNode("div", { class: "panel-heading" }, [
                    createBaseVNode("div", null, [
                      createBaseVNode("h2", null, "服务与采集参数"),
                      createBaseVNode("p", { class: "settings-note" }, "切换数据库不会迁移数据。修改监听地址后请通过新地址访问，Docker 部署请在 Compose 中修改宿主机映射端口，容器监听地址固定。")
                    ])
                  ], -1)),
                  createBaseVNode("fieldset", {
                    class: "settings-edit-fields settings-mqtt-fields",
                    disabled: settingsStatus.service.saving
                  }, [
                    (openBlock(), createElementBlock(Fragment, null, renderList(serviceFields, (label, key) => {
                      return createBaseVNode("label", {
                        key,
                        class: normalizeClass({ "settings-field-wide": key === "database" })
                      }, [
                        createTextVNode(toDisplayString(label) + " ", 1),
                        createVNode(unref(ElInput), {
                          modelValue: serviceForm[key],
                          "onUpdate:modelValue": ($event) => serviceForm[key] = $event,
                          disabled: key === "listen" && state.settings?.docker,
                          onInput: _cache[30] || (_cache[30] = ($event) => markSettingsDirty("service"))
                        }, null, 8, ["modelValue", "onUpdate:modelValue", "disabled"])
                      ], 2);
                    }), 64))
                  ], 8, _hoisted_152),
                  createBaseVNode("div", _hoisted_153, [
                    settingsStatus.service.error ? (openBlock(), createElementBlock("p", _hoisted_154, toDisplayString(settingsStatus.service.error), 1)) : settingsStatus.service.message ? (openBlock(), createElementBlock("p", _hoisted_155, toDisplayString(settingsStatus.service.message), 1)) : createCommentVNode("", true),
                    createVNode(unref(ElButton), {
                      class: "save-button",
                      type: "primary",
                      "native-type": "submit",
                      loading: settingsStatus.service.saving,
                      disabled: !canSaveSettings("service")
                    }, {
                      default: withCtx(() => [..._cache[184] || (_cache[184] = [
                        createTextVNode("保存服务设置", -1)
                      ])]),
                      _: 1
                    }, 8, ["loading", "disabled"])
                  ])
                ], 32)
              ])) : settingsSection.value === "mqtt" ? (openBlock(), createElementBlock("div", _hoisted_156, [
                createBaseVNode("form", {
                  class: "panel settings-config interactive-form",
                  "aria-labelledby": "settings-mqtt-title",
                  onSubmit: _cache[44] || (_cache[44] = withModifiers(($event) => saveSettings("mqtt"), ["prevent"]))
                }, [
                  createBaseVNode("div", _hoisted_157, [
                    _cache[186] || (_cache[186] = createBaseVNode("div", null, [
                      createBaseVNode("h2", { id: "settings-mqtt-title" }, "Broker 与主题配置"),
                      createBaseVNode("p", { class: "settings-note" }, "清空地址并保存可暂停采集。订阅失败时自动恢复原配置。")
                    ], -1)),
                    createBaseVNode("button", {
                      type: "button",
                      class: "link",
                      disabled: settingsStatus.mqtt.saving || probe.busy,
                      onClick: switchEndpointMode
                    }, toDisplayString(mqttAdvanced.value ? "分项填写" : "完整地址"), 9, _hoisted_158)
                  ]),
                  createBaseVNode("fieldset", {
                    class: "settings-edit-fields settings-mqtt-fields",
                    disabled: !state.settings || settingsStatus.mqtt.saving || probe.busy,
                    onInput: _cache[43] || (_cache[43] = ($event) => markSettingsDirty("mqtt"))
                  }, [
                    mqttAdvanced.value ? (openBlock(), createElementBlock("label", _hoisted_160, [
                      _cache[187] || (_cache[187] = createTextVNode("MQTT Broker 完整地址 ", -1)),
                      createVNode(unref(ElInput), {
                        modelValue: settingsForm.mqtt_broker,
                        "onUpdate:modelValue": _cache[32] || (_cache[32] = ($event) => settingsForm.mqtt_broker = $event),
                        placeholder: "例如 wss://host:443/mqtt"
                      }, null, 8, ["modelValue"]),
                      _cache[188] || (_cache[188] = createBaseVNode("span", { class: "settings-note" }, "支持 TCP、TLS、WebSocket 和 Unix 套接字。用户名和密码请在下方填写。", -1))
                    ])) : (openBlock(), createElementBlock(Fragment, { key: 1 }, [
                      createBaseVNode("label", null, [
                        _cache[189] || (_cache[189] = createTextVNode("服务器主机", -1)),
                        createVNode(unref(ElInput), {
                          modelValue: endpoint.host,
                          "onUpdate:modelValue": _cache[33] || (_cache[33] = ($event) => endpoint.host = $event),
                          placeholder: "域名或 IP 地址",
                          pattern: "[^/?#@\\s]+"
                        }, null, 8, ["modelValue"])
                      ]),
                      createBaseVNode("label", null, [
                        _cache[190] || (_cache[190] = createTextVNode("端口", -1)),
                        createVNode(unref(ElInput), {
                          modelValue: endpoint.port,
                          "onUpdate:modelValue": _cache[34] || (_cache[34] = ($event) => endpoint.port = $event),
                          type: "number",
                          min: "1",
                          max: "65535",
                          step: "1",
                          required: !!endpoint.host.trim()
                        }, null, 8, ["modelValue", "required"])
                      ])
                    ], 64)),
                    createBaseVNode("label", null, [
                      _cache[191] || (_cache[191] = createTextVNode("客户端 ID", -1)),
                      createVNode(unref(ElInput), {
                        modelValue: settingsForm.mqtt_client_id,
                        "onUpdate:modelValue": _cache[35] || (_cache[35] = ($event) => settingsForm.mqtt_client_id = $event),
                        maxlength: "128",
                        placeholder: defaultClientID.value
                      }, null, 8, ["modelValue", "placeholder"])
                    ]),
                    createBaseVNode("label", null, [
                      _cache[193] || (_cache[193] = createTextVNode("QoS", -1)),
                      withDirectives(createBaseVNode("select", {
                        "onUpdate:modelValue": _cache[36] || (_cache[36] = ($event) => settingsForm.qos = $event),
                        "aria-label": "QoS"
                      }, [..._cache[192] || (_cache[192] = [
                        createBaseVNode("option", { value: 0 }, "0 · 最多一次", -1),
                        createBaseVNode("option", { value: 1 }, "1 · 至少一次", -1)
                      ])], 512), [
                        [vModelSelect, settingsForm.qos]
                      ])
                    ]),
                    createBaseVNode("label", null, [
                      _cache[194] || (_cache[194] = createTextVNode("MQTT 用户名", -1)),
                      createVNode(unref(ElInput), {
                        modelValue: settingsForm.mqtt_username,
                        "onUpdate:modelValue": _cache[37] || (_cache[37] = ($event) => settingsForm.mqtt_username = $event),
                        autocomplete: "username",
                        required: !!mqttAddress.value
                      }, null, 8, ["modelValue", "required"])
                    ]),
                    createBaseVNode("label", null, [
                      _cache[195] || (_cache[195] = createTextVNode("MQTT 密码", -1)),
                      createVNode(unref(ElInput), {
                        modelValue: settingsForm.mqtt_password,
                        "onUpdate:modelValue": _cache[38] || (_cache[38] = ($event) => settingsForm.mqtt_password = $event),
                        type: "password",
                        "show-password": "",
                        autocomplete: "new-password",
                        placeholder: state.settings?.mqtt_password_set ? "留空使用已保存的密码" : "请输入密码"
                      }, null, 8, ["modelValue", "placeholder"])
                    ]),
                    createBaseVNode("label", null, [
                      _cache[196] || (_cache[196] = createTextVNode("Keep Alive（秒）", -1)),
                      createVNode(unref(ElInput), {
                        modelValue: settingsForm.mqtt_keep_alive_seconds,
                        "onUpdate:modelValue": _cache[39] || (_cache[39] = ($event) => settingsForm.mqtt_keep_alive_seconds = $event),
                        type: "number",
                        min: "1",
                        max: "65535",
                        step: "1",
                        required: ""
                      }, null, 8, ["modelValue"])
                    ]),
                    createBaseVNode("label", null, [
                      _cache[197] || (_cache[197] = createTextVNode("重连间隔（秒）", -1)),
                      createVNode(unref(ElInput), {
                        modelValue: settingsForm.mqtt_reconnect_seconds,
                        "onUpdate:modelValue": _cache[40] || (_cache[40] = ($event) => settingsForm.mqtt_reconnect_seconds = $event),
                        type: "number",
                        min: "1",
                        max: "300",
                        step: "1",
                        required: ""
                      }, null, 8, ["modelValue"])
                    ]),
                    !mqttAdvanced.value ? (openBlock(), createElementBlock("label", _hoisted_161, [
                      _cache[199] || (_cache[199] = createTextVNode("TLS 加密", -1)),
                      withDirectives(createBaseVNode("select", {
                        "onUpdate:modelValue": _cache[41] || (_cache[41] = ($event) => endpoint.tls = $event),
                        "aria-label": "TLS 加密",
                        onChange: changeTLS
                      }, [..._cache[198] || (_cache[198] = [
                        createBaseVNode("option", { value: false }, "禁用", -1),
                        createBaseVNode("option", { value: true }, "启用", -1)
                      ])], 544), [
                        [vModelSelect, endpoint.tls]
                      ])
                    ])) : createCommentVNode("", true),
                    createBaseVNode("label", _hoisted_162, [
                      _cache[200] || (_cache[200] = createTextVNode("订阅主题（每行一个）", -1)),
                      withDirectives(createBaseVNode("textarea", {
                        "onUpdate:modelValue": _cache[42] || (_cache[42] = ($event) => settingsForm.topics = $event),
                        rows: "3",
                        required: ""
                      }, null, 512), [
                        [vModelText, settingsForm.topics]
                      ])
                    ]),
                    createBaseVNode("p", _hoisted_163, "客户端 ID 留空时使用 " + toDisplayString(defaultClientID.value) + "。更换 ID 会建立新的持久会话。断线后逐步延长重试时间，最长为设定的重连间隔。", 1)
                  ], 40, _hoisted_159),
                  createBaseVNode("div", _hoisted_164, [
                    probe.error ? (openBlock(), createElementBlock("p", _hoisted_165, toDisplayString(probe.error), 1)) : probe.message ? (openBlock(), createElementBlock("p", _hoisted_166, toDisplayString(probe.message), 1)) : settingsStatus.mqtt.error ? (openBlock(), createElementBlock("p", _hoisted_167, toDisplayString(settingsStatus.mqtt.error), 1)) : settingsStatus.mqtt.message ? (openBlock(), createElementBlock("p", _hoisted_168, toDisplayString(settingsStatus.mqtt.message), 1)) : createCommentVNode("", true),
                    createVNode(unref(ElButton), {
                      "native-type": "button",
                      loading: probe.busy,
                      disabled: !mqttAddress.value || settingsStatus.mqtt.saving,
                      onClick: testMQTT
                    }, {
                      default: withCtx(() => [..._cache[201] || (_cache[201] = [
                        createTextVNode("测试连接", -1)
                      ])]),
                      _: 1
                    }, 8, ["loading", "disabled"]),
                    createVNode(unref(ElButton), {
                      class: "save-button",
                      type: "primary",
                      "native-type": "submit",
                      loading: settingsStatus.mqtt.saving,
                      disabled: probe.busy || !canSaveSettings("mqtt")
                    }, {
                      default: withCtx(() => [..._cache[202] || (_cache[202] = [
                        createTextVNode("保存 MQTT 设置", -1)
                      ])]),
                      _: 1
                    }, 8, ["loading", "disabled"])
                  ])
                ], 32),
                state.settings ? (openBlock(), createElementBlock("aside", _hoisted_169, [
                  createBaseVNode("div", _hoisted_170, [
                    _cache[203] || (_cache[203] = createBaseVNode("h2", null, "当前连接状态", -1)),
                    createBaseVNode("span", {
                      class: normalizeClass(["badge", mqttIndicator.value.tone]),
                      role: "status"
                    }, toDisplayString(mqttIndicator.value.text), 3)
                  ]),
                  createBaseVNode("div", _hoisted_171, [
                    _cache[204] || (_cache[204] = createBaseVNode("span", null, "MQTT 3.1.1", -1)),
                    createBaseVNode("strong", null, toDisplayString(mqttUnavailable.value || !mqtt.value ? "订阅状态未知" : mqttIndicator.value.detail || (mqtt.value.enabled ? "订阅未就绪" : "未启用订阅")), 1)
                  ]),
                  createBaseVNode("dl", null, [
                    createBaseVNode("div", null, [
                      _cache[205] || (_cache[205] = createBaseVNode("dt", null, "Broker", -1)),
                      createBaseVNode("dd", null, toDisplayString(state.settings.mqtt_broker || "未配置"), 1)
                    ]),
                    createBaseVNode("div", null, [
                      _cache[206] || (_cache[206] = createBaseVNode("dt", null, "客户端 ID", -1)),
                      createBaseVNode("dd", null, toDisplayString(state.settings.mqtt_client_id || defaultClientID.value), 1)
                    ]),
                    createBaseVNode("div", null, [
                      _cache[207] || (_cache[207] = createBaseVNode("dt", null, "订阅主题", -1)),
                      createBaseVNode("dd", null, toDisplayString(state.settings.topics.join("\n")), 1)
                    ]),
                    createBaseVNode("div", null, [
                      _cache[208] || (_cache[208] = createBaseVNode("dt", null, "采集状态", -1)),
                      createBaseVNode("dd", null, toDisplayString(collectionStatus.value), 1)
                    ]),
                    createBaseVNode("div", null, [
                      _cache[209] || (_cache[209] = createBaseVNode("dt", null, "QoS", -1)),
                      createBaseVNode("dd", null, toDisplayString(state.settings.qos), 1)
                    ]),
                    createBaseVNode("div", null, [
                      _cache[210] || (_cache[210] = createBaseVNode("dt", null, "Keep Alive", -1)),
                      createBaseVNode("dd", null, toDisplayString(state.settings.mqtt_keep_alive_seconds) + " 秒", 1)
                    ]),
                    createBaseVNode("div", null, [
                      _cache[211] || (_cache[211] = createBaseVNode("dt", null, "重连间隔", -1)),
                      createBaseVNode("dd", null, toDisplayString(state.settings.mqtt_reconnect_seconds) + " 秒", 1)
                    ]),
                    createBaseVNode("div", null, [
                      _cache[212] || (_cache[212] = createBaseVNode("dt", null, "传输方式", -1)),
                      createBaseVNode("dd", null, toDisplayString(mqttTransport(state.settings.mqtt_broker)), 1)
                    ])
                  ])
                ])) : createCommentVNode("", true)
              ])) : createCommentVNode("", true)
            ], 64)) : page.value === "projects" ? (openBlock(), createElementBlock(Fragment, { key: 4 }, [
              projectNotice.value ? (openBlock(), createElementBlock("p", _hoisted_172, [
                createVNode(unref(circle_check_default), { "aria-hidden": "true" }),
                createTextVNode(toDisplayString(projectNotice.value), 1)
              ])) : createCommentVNode("", true),
              createBaseVNode("div", _hoisted_173, [
                createBaseVNode("section", {
                  class: "project-list",
                  "aria-labelledby": "project-list-heading",
                  "aria-busy": busy.value
                }, [
                  createBaseVNode("div", _hoisted_175, [
                    createBaseVNode("div", _hoisted_176, [
                      _cache[213] || (_cache[213] = createBaseVNode("h2", { id: "project-list-heading" }, "项目列表", -1)),
                      state.projects ? (openBlock(), createElementBlock("span", _hoisted_177, toDisplayString(projectSearch.value.trim() ? `${filteredProjects.value.length} / ${state.projects.length}` : `共 ${state.projects.length} 个`), 1)) : createCommentVNode("", true)
                    ]),
                    createVNode(unref(ElInput), {
                      modelValue: projectSearch.value,
                      "onUpdate:modelValue": _cache[45] || (_cache[45] = ($event) => projectSearch.value = $event),
                      "prefix-icon": unref(search_default),
                      "aria-label": "搜索项目",
                      placeholder: "搜索项目名称或编号",
                      clearable: ""
                    }, null, 8, ["modelValue", "prefix-icon"])
                  ]),
                  filteredProjects.value.length ? (openBlock(), createElementBlock("ul", _hoisted_178, [
                    (openBlock(true), createElementBlock(Fragment, null, renderList(filteredProjects.value, (project) => {
                      return openBlock(), createElementBlock("li", {
                        key: project.id
                      }, [
                        createBaseVNode("button", {
                          type: "button",
                          class: "project-picker",
                          "aria-pressed": project.id === activeProjectId.value,
                          onClick: ($event) => {
                            selectedProjectId.value = project.id;
                            projectNotice.value = "";
                          }
                        }, [
                          createBaseVNode("span", _hoisted_180, [
                            createVNode(unref(folder_opened_default), { "aria-hidden": "true" })
                          ]),
                          createBaseVNode("span", _hoisted_181, [
                            createBaseVNode("strong", null, toDisplayString(project.name), 1),
                            createBaseVNode("small", null, toDisplayString(project.id), 1)
                          ]),
                          createVNode(unref(arrow_right_default), {
                            class: "project-picker-arrow",
                            "aria-hidden": "true"
                          })
                        ], 8, _hoisted_179)
                      ]);
                    }), 128))
                  ])) : (openBlock(), createElementBlock("div", _hoisted_182, [
                    createBaseVNode("p", null, toDisplayString(busy.value ? "正在读取项目…" : refreshError.value ? "项目列表暂不可用" : projectSearch.value.trim() && state.projects?.length ? "没有匹配的项目" : "暂无项目"), 1),
                    !busy.value && !refreshError.value && projectSearch.value.trim() && state.projects?.length ? (openBlock(), createElementBlock("button", {
                      key: 0,
                      class: "link",
                      onClick: _cache[46] || (_cache[46] = ($event) => projectSearch.value = "")
                    }, "清除搜索")) : createCommentVNode("", true)
                  ]))
                ], 8, _hoisted_174),
                activeProject.value ? (openBlock(), createElementBlock("div", {
                  class: "project-detail",
                  key: activeProject.value.id
                }, [
                  createBaseVNode("section", _hoisted_183, [
                    createBaseVNode("div", _hoisted_184, [
                      createBaseVNode("div", _hoisted_185, [
                        createBaseVNode("span", _hoisted_186, [
                          createVNode(unref(folder_opened_default), { "aria-hidden": "true" })
                        ]),
                        createBaseVNode("div", null, [
                          createBaseVNode("h2", _hoisted_187, toDisplayString(activeProject.value.name), 1),
                          createBaseVNode("p", _hoisted_188, [
                            createBaseVNode("span", null, "项目编号 " + toDisplayString(activeProject.value.id), 1),
                            !activeProject.value.number_editable ? (openBlock(), createElementBlock("span", _hoisted_189, "默认采集")) : createCommentVNode("", true)
                          ])
                        ])
                      ]),
                      createBaseVNode("div", _hoisted_190, [
                        createVNode(unref(ElButton), {
                          icon: unref(edit_pen_default),
                          onClick: _cache[47] || (_cache[47] = ($event) => openProject(activeProject.value))
                        }, {
                          default: withCtx(() => [..._cache[214] || (_cache[214] = [
                            createTextVNode("编辑项目", -1)
                          ])]),
                          _: 1
                        }, 8, ["icon"]),
                        createVNode(unref(ElButton), {
                          icon: unref(document_default),
                          type: "primary",
                          onClick: _cache[48] || (_cache[48] = ($event) => showProjectFiles(activeProject.value.id))
                        }, {
                          default: withCtx(() => [..._cache[215] || (_cache[215] = [
                            createTextVNode("查看 SAC 文件", -1)
                          ])]),
                          _: 1
                        }, 8, ["icon"])
                      ])
                    ]),
                    createBaseVNode("dl", _hoisted_191, [
                      createBaseVNode("div", null, [
                        createBaseVNode("dt", null, [
                          createVNode(unref(connection_default), { "aria-hidden": "true" }),
                          _cache[216] || (_cache[216] = createTextVNode("台站", -1))
                        ]),
                        createBaseVNode("dd", null, toDisplayString(projectStations.value?.length.toLocaleString("zh-CN") ?? "—"), 1)
                      ]),
                      createBaseVNode("div", null, [
                        createBaseVNode("dt", null, [
                          createVNode(unref(document_default), { "aria-hidden": "true" }),
                          _cache[217] || (_cache[217] = createTextVNode("SAC 文件", -1))
                        ]),
                        createBaseVNode("dd", null, toDisplayString(activeProject.value.files.toLocaleString("zh-CN")), 1)
                      ]),
                      createBaseVNode("div", null, [
                        createBaseVNode("dt", null, [
                          createVNode(unref(box_default), { "aria-hidden": "true" }),
                          _cache[218] || (_cache[218] = createTextVNode("归档数据量", -1))
                        ]),
                        createBaseVNode("dd", null, toDisplayString(size(activeProject.value.bytes)), 1)
                      ])
                    ])
                  ]),
                  createBaseVNode("section", _hoisted_192, [
                    createBaseVNode("div", _hoisted_193, [
                      _cache[220] || (_cache[220] = createBaseVNode("h2", { id: "project-stations-heading" }, "项目台站", -1)),
                      createBaseVNode("div", _hoisted_194, [
                        createVNode(unref(ElInput), {
                          modelValue: projectStationSearch.value,
                          "onUpdate:modelValue": _cache[49] || (_cache[49] = ($event) => projectStationSearch.value = $event),
                          "prefix-icon": unref(search_default),
                          class: "station-search",
                          "aria-label": "搜索项目台站",
                          placeholder: "搜索台站编号或名称",
                          clearable: ""
                        }, null, 8, ["modelValue", "prefix-icon"]),
                        createVNode(unref(ElButton), {
                          icon: unref(plus_default),
                          plain: "",
                          disabled: savingProjectStation.value,
                          onClick: _cache[50] || (_cache[50] = ($event) => editProjectStation())
                        }, {
                          default: withCtx(() => [..._cache[219] || (_cache[219] = [
                            createTextVNode("登记台站", -1)
                          ])]),
                          _: 1
                        }, 8, ["icon", "disabled"])
                      ])
                    ]),
                    stationForm.mode ? (openBlock(), createElementBlock("form", {
                      key: 0,
                      ref_key: "stationEditor",
                      ref: stationEditor,
                      class: "interactive-form station-form project-station-editor",
                      onSubmit: withModifiers(saveStation, ["prevent"])
                    }, [
                      createBaseVNode("label", null, [
                        _cache[221] || (_cache[221] = createTextVNode("台站编号", -1)),
                        createVNode(unref(ElInput), {
                          modelValue: stationForm.station,
                          "onUpdate:modelValue": _cache[51] || (_cache[51] = ($event) => stationForm.station = $event),
                          modelModifiers: { trim: true },
                          disabled: stationForm.mode === "edit" || savingProjectStation.value,
                          required: ""
                        }, null, 8, ["modelValue", "disabled"])
                      ]),
                      createBaseVNode("label", null, [
                        _cache[222] || (_cache[222] = createTextVNode("台站名称", -1)),
                        createVNode(unref(ElInput), {
                          modelValue: stationForm.name,
                          "onUpdate:modelValue": _cache[52] || (_cache[52] = ($event) => stationForm.name = $event),
                          modelModifiers: { trim: true },
                          disabled: savingProjectStation.value,
                          required: ""
                        }, null, 8, ["modelValue", "disabled"])
                      ]),
                      stationForm.error ? (openBlock(), createElementBlock("p", _hoisted_195, toDisplayString(stationForm.error), 1)) : createCommentVNode("", true),
                      createBaseVNode("div", _hoisted_196, [
                        createVNode(unref(ElButton), {
                          disabled: savingProjectStation.value,
                          onClick: _cache[53] || (_cache[53] = ($event) => stationForm.mode = "")
                        }, {
                          default: withCtx(() => [..._cache[223] || (_cache[223] = [
                            createTextVNode("取消", -1)
                          ])]),
                          _: 1
                        }, 8, ["disabled"]),
                        createVNode(unref(ElButton), {
                          class: "save-button",
                          type: "primary",
                          "native-type": "submit",
                          loading: savingProjectStation.value,
                          disabled: !canSaveStation.value
                        }, {
                          default: withCtx(() => [..._cache[224] || (_cache[224] = [
                            createTextVNode("保存台站", -1)
                          ])]),
                          _: 1
                        }, 8, ["loading", "disabled"])
                      ])
                    ], 544)) : createCommentVNode("", true),
                    projectStationError.value ? (openBlock(), createElementBlock("div", _hoisted_197, [
                      createBaseVNode("p", _hoisted_198, toDisplayString(projectStationError.value), 1),
                      createBaseVNode("button", {
                        class: "link",
                        onClick: loadProjectStations
                      }, "重试")
                    ])) : createCommentVNode("", true),
                    createBaseVNode("div", {
                      class: "table-scroll",
                      "aria-busy": projectStationsLoading.value
                    }, [
                      createBaseVNode("table", null, [
                        _cache[225] || (_cache[225] = createBaseVNode("thead", null, [
                          createBaseVNode("tr", null, [
                            createBaseVNode("th", { scope: "col" }, "台站编号"),
                            createBaseVNode("th", { scope: "col" }, "台站名称"),
                            createBaseVNode("th", { scope: "col" }, "操作")
                          ])
                        ], -1)),
                        createBaseVNode("tbody", null, [
                          (openBlock(true), createElementBlock(Fragment, null, renderList(shownProjectStations.value, (station) => {
                            return openBlock(), createElementBlock("tr", {
                              key: station.station
                            }, [
                              createBaseVNode("td", null, toDisplayString(station.station), 1),
                              createBaseVNode("td", null, toDisplayString(station.name || "—"), 1),
                              createBaseVNode("td", null, [
                                createBaseVNode("button", {
                                  class: "link",
                                  "aria-label": `编辑台站 ${station.station} 的名称`,
                                  disabled: savingProjectStation.value,
                                  onClick: ($event) => editProjectStation(station)
                                }, "编辑名称", 8, _hoisted_200)
                              ])
                            ]);
                          }), 128)),
                          !shownProjectStations.value.length ? (openBlock(), createElementBlock("tr", _hoisted_201, [
                            createBaseVNode("td", _hoisted_202, [
                              createBaseVNode("p", null, toDisplayString(projectStationsLoading.value ? "正在读取台站…" : projectStationError.value ? "台站列表暂不可用" : projectStationSearch.value.trim() ? "没有匹配的台站" : "暂无台站"), 1),
                              !projectStationsLoading.value && !projectStationError.value && projectStationSearch.value.trim() ? (openBlock(), createElementBlock("button", {
                                key: 0,
                                class: "link",
                                onClick: _cache[54] || (_cache[54] = ($event) => projectStationSearch.value = "")
                              }, "清除搜索")) : createCommentVNode("", true)
                            ])
                          ])) : createCommentVNode("", true)
                        ])
                      ])
                    ], 8, _hoisted_199),
                    projectStations.value?.length ? (openBlock(), createElementBlock("footer", _hoisted_203, [
                      createBaseVNode("span", null, toDisplayString(projectStationSearch.value.trim() ? `匹配 ${filteredProjectStations.value.length} 台` : `共 ${projectStations.value.length} 台`), 1),
                      projectStationPageCount.value > 1 ? (openBlock(), createElementBlock(Fragment, { key: 0 }, [
                        createBaseVNode("span", null, "第 " + toDisplayString(projectStationPage.value) + " / " + toDisplayString(projectStationPageCount.value) + " 页", 1),
                        createVNode(unref(ElButton), {
                          disabled: projectStationPage.value === 1,
                          onClick: _cache[55] || (_cache[55] = ($event) => projectStationPage.value--)
                        }, {
                          default: withCtx(() => [..._cache[226] || (_cache[226] = [
                            createTextVNode("上一页", -1)
                          ])]),
                          _: 1
                        }, 8, ["disabled"]),
                        createVNode(unref(ElButton), {
                          disabled: projectStationPage.value === projectStationPageCount.value,
                          onClick: _cache[56] || (_cache[56] = ($event) => projectStationPage.value++)
                        }, {
                          default: withCtx(() => [..._cache[227] || (_cache[227] = [
                            createTextVNode("下一页", -1)
                          ])]),
                          _: 1
                        }, 8, ["disabled"])
                      ], 64)) : createCommentVNode("", true)
                    ])) : createCommentVNode("", true)
                  ]),
                  activeProject.value.number_editable ? (openBlock(), createElementBlock("footer", _hoisted_204, [
                    createBaseVNode("button", {
                      class: "link project-delete",
                      onClick: _cache[57] || (_cache[57] = ($event) => openProject(activeProject.value, "project-delete"))
                    }, [
                      createVNode(unref(delete_default), { "aria-hidden": "true" }),
                      _cache[228] || (_cache[228] = createTextVNode("删除项目", -1))
                    ])
                  ])) : createCommentVNode("", true)
                ])) : (openBlock(), createElementBlock("div", _hoisted_205, [
                  createVNode(unref(folder_opened_default), { "aria-hidden": "true" }),
                  createBaseVNode("p", null, toDisplayString(busy.value ? "正在读取项目…" : refreshError.value ? "项目详情暂不可用" : "新建项目后可登记台站并查看 SAC 文件"), 1)
                ]))
              ])
            ], 64)) : (openBlock(), createElementBlock(Fragment, { key: 5 }, [
              page.value === "stations" ? (openBlock(), createElementBlock("nav", _hoisted_206, [
                createBaseVNode("button", {
                  type: "button",
                  "aria-pressed": stationSource.value === "mqtt",
                  onClick: _cache[58] || (_cache[58] = ($event) => stationSource.value = "mqtt")
                }, [
                  createVNode(unref(connection_default)),
                  _cache[229] || (_cache[229] = createTextVNode("MQTT 台站", -1))
                ], 8, _hoisted_207),
                createBaseVNode("button", {
                  type: "button",
                  "aria-pressed": stationSource.value === "jopens",
                  onClick: _cache[59] || (_cache[59] = ($event) => stationSource.value = "jopens")
                }, [
                  createVNode(unref(data_line_default)),
                  _cache[230] || (_cache[230] = createTextVNode("JOPENS 台站", -1))
                ], 8, _hoisted_208)
              ])) : createCommentVNode("", true),
              page.value === "stations" && stationSource.value === "jopens" ? (openBlock(), createBlock(Jopens, {
                key: 1,
                ref_key: "jopensStations",
                ref: jopensStations,
                view: "stations",
                api,
                "projects-for-station": projectsForStation,
                "station-filters": unref(StationFilters),
                "realtime-refresh-seconds": realtimeRefreshSeconds
              }, null, 8, ["station-filters"])) : (openBlock(), createElementBlock("article", {
                key: 2,
                class: normalizeClass(["panel table-panel", { "mqtt-stations": page.value === "stations" }])
              }, [
                page.value === "stations" ? (openBlock(), createElementBlock(Fragment, { key: 0 }, [
                  createBaseVNode("div", _hoisted_209, [
                    createBaseVNode("h2", null, [
                      _cache[231] || (_cache[231] = createTextVNode("MQTT 台站列表 ", -1)),
                      stationLive.value ? (openBlock(), createElementBlock("span", _hoisted_210, "在线 " + toDisplayString(stationLive.value.online) + " 台", 1)) : createCommentVNode("", true)
                    ]),
                    createBaseVNode("small", null, "实时状态每 " + toDisplayString(realtimeRefreshSeconds) + " 秒刷新")
                  ]),
                  createVNode(unref(StationFilters), {
                    search: stationSearch.value,
                    "onUpdate:search": _cache[60] || (_cache[60] = ($event) => stationSearch.value = $event),
                    filter: stationFilter.value,
                    "onUpdate:filter": _cache[61] || (_cache[61] = ($event) => stationFilter.value = $event),
                    label: "搜索 MQTT 台站"
                  }, null, 8, ["search", "filter"]),
                  liveError.value ? (openBlock(), createElementBlock("p", _hoisted_211, "台站在线状态暂不可用")) : createCommentVNode("", true)
                ], 64)) : createCommentVNode("", true),
                page.value === "files" ? (openBlock(), createElementBlock("form", {
                  key: 1,
                  class: "panel-heading search archive-search",
                  onSubmit: withModifiers(searchFiles, ["prevent"])
                }, [
                  createBaseVNode("label", null, [
                    _cache[232] || (_cache[232] = createTextVNode("起始日期 ", -1)),
                    withDirectives(createBaseVNode("input", {
                      "onUpdate:modelValue": _cache[62] || (_cache[62] = ($event) => fileFrom.value = $event),
                      type: "date",
                      required: ""
                    }, null, 512), [
                      [vModelText, fileFrom.value]
                    ])
                  ]),
                  createBaseVNode("label", null, [
                    _cache[233] || (_cache[233] = createTextVNode("结束日期 ", -1)),
                    withDirectives(createBaseVNode("input", {
                      "onUpdate:modelValue": _cache[63] || (_cache[63] = ($event) => fileTo.value = $event),
                      type: "date",
                      required: ""
                    }, null, 512), [
                      [vModelText, fileTo.value]
                    ])
                  ]),
                  createBaseVNode("label", null, [
                    _cache[235] || (_cache[235] = createTextVNode("小时（北京时间） ", -1)),
                    withDirectives(createBaseVNode("select", {
                      "onUpdate:modelValue": _cache[64] || (_cache[64] = ($event) => fileHour.value = $event)
                    }, [
                      _cache[234] || (_cache[234] = createBaseVNode("option", { value: "" }, "全部小时", -1)),
                      (openBlock(true), createElementBlock(Fragment, null, renderList(unref(fileHours), (hour) => {
                        return openBlock(), createElementBlock("option", {
                          key: hour,
                          value: hour
                        }, toDisplayString(hour) + ":00–" + toDisplayString(hour) + ":59", 9, _hoisted_212);
                      }), 128))
                    ], 512), [
                      [vModelSelect, fileHour.value]
                    ])
                  ]),
                  createVNode(unref(ElInput), {
                    modelValue: filter.value,
                    "onUpdate:modelValue": _cache[65] || (_cache[65] = ($event) => filter.value = $event),
                    "prefix-icon": unref(search_default),
                    "aria-label": "搜索文件",
                    placeholder: "按文件名或台站搜索",
                    clearable: ""
                  }, null, 8, ["modelValue", "prefix-icon"]),
                  createVNode(unref(ElButton), {
                    type: "primary",
                    "native-type": "submit",
                    disabled: busy.value
                  }, {
                    default: withCtx(() => [..._cache[236] || (_cache[236] = [
                      createTextVNode("搜索", -1)
                    ])]),
                    _: 1
                  }, 8, ["disabled"]),
                  createBaseVNode("div", _hoisted_213, [
                    createVNode(unref(ElButton), {
                      type: "primary",
                      "native-type": "button",
                      icon: unref(folder_opened_default),
                      onClick: _cache[66] || (_cache[66] = ($event) => browseDirectory([], ""))
                    }, {
                      default: withCtx(() => [..._cache[237] || (_cache[237] = [
                        createTextVNode("目录索引", -1)
                      ])]),
                      _: 1
                    }, 8, ["icon"]),
                    createVNode(unref(ElButton), {
                      "native-type": "button",
                      type: canCompareWaves.value ? "primary" : void 0,
                      disabled: !canCompareWaves.value,
                      onClick: _cache[67] || (_cache[67] = ($event) => preview(waveChoices.value))
                    }, {
                      default: withCtx(() => [
                        _cache[238] || (_cache[238] = createTextVNode("对比波形", -1)),
                        waveChoices.value.length ? (openBlock(), createElementBlock("span", _hoisted_214, "（" + toDisplayString(waveChoices.value.length) + "）", 1)) : createCommentVNode("", true)
                      ]),
                      _: 1
                    }, 8, ["type", "disabled"]),
                    createVNode(unref(ElButton), {
                      "native-type": "button",
                      type: waveChoices.value.length ? "primary" : void 0,
                      icon: unref(download_default),
                      disabled: !waveChoices.value.length,
                      loading: downloadingFiles.value,
                      onClick: downloadSelected
                    }, {
                      default: withCtx(() => [
                        createTextVNode(toDisplayString(downloadingFiles.value ? "正在下载" : batches.value.length && batchIndex.value === batches.value.length ? "重新下载" : batches.value.length > 1 ? "下载第 " + (batchIndex.value + 1) + " 批" : "批量下载"), 1)
                      ]),
                      _: 1
                    }, 8, ["type", "icon", "disabled", "loading"]),
                    downloadingFiles.value ? (openBlock(), createBlock(unref(ElButton), {
                      key: 0,
                      "native-type": "button",
                      onClick: cancelBatch
                    }, {
                      default: withCtx(() => [..._cache[239] || (_cache[239] = [
                        createTextVNode("取消下载", -1)
                      ])]),
                      _: 1
                    })) : createCommentVNode("", true)
                  ])
                ], 32)) : createCommentVNode("", true),
                page.value === "files" && waveChoices.value.length ? (openBlock(), createElementBlock("p", _hoisted_215, " 已选 " + toDisplayString(waveChoices.value.length) + " 个文件，约 " + toDisplayString(size(selectedBytes.value)) + " · 已发起 " + toDisplayString(batchIndex.value) + "/" + toDisplayString(batches.value.length) + " 批下载（每包最多 512 MiB，单文件直接下载） ", 1)) : createCommentVNode("", true),
                page.value === "files" && batchError.value ? (openBlock(), createElementBlock("p", _hoisted_216, toDisplayString(batchError.value), 1)) : createCommentVNode("", true),
                page.value === "files" && fileQuery.value.project ? (openBlock(), createElementBlock("div", _hoisted_217, [
                  createBaseVNode("span", _hoisted_218, "项目 " + toDisplayString(fileQuery.value.project), 1),
                  createBaseVNode("button", {
                    class: "link",
                    onClick: _cache[68] || (_cache[68] = ($event) => showProjectFiles(""))
                  }, "查看全部项目")
                ])) : createCommentVNode("", true),
                createBaseVNode("div", {
                  class: normalizeClass(["table-scroll", { "file-table": page.value === "files" }]),
                  tabindex: page.value === "files" ? 0 : void 0,
                  role: page.value === "files" ? "region" : void 0,
                  "aria-label": page.value === "files" ? "SAC 文件表格" : void 0
                }, [
                  createBaseVNode("table", null, [
                    createBaseVNode("thead", null, [
                      createBaseVNode("tr", null, [
                        (openBlock(true), createElementBlock(Fragment, null, renderList(columns[page.value], ([key, label]) => {
                          return openBlock(), createElementBlock("th", {
                            key,
                            scope: "col"
                          }, toDisplayString(label), 1);
                        }), 128)),
                        page.value === "files" ? (openBlock(), createElementBlock("th", _hoisted_220, "操作")) : createCommentVNode("", true)
                      ])
                    ]),
                    createBaseVNode("tbody", null, [
                      (openBlock(true), createElementBlock(Fragment, null, renderList(rows.value, (row, i) => {
                        return openBlock(), createElementBlock("tr", {
                          key: page.value === "stations" ? stationKey(row) : row.id ?? i
                        }, [
                          (openBlock(true), createElementBlock(Fragment, null, renderList(columns[page.value], ([key]) => {
                            return openBlock(), createElementBlock("td", { key }, [
                              key === "status" && row.status ? (openBlock(), createElementBlock("span", {
                                key: 0,
                                class: normalizeClass(["badge", { good: row.status === "online" }])
                              }, toDisplayString(row.status === "online" ? "在线" : "离线"), 3)) : (openBlock(), createElementBlock(Fragment, { key: 1 }, [
                                createTextVNode(toDisplayString(showCell(row, key)), 1)
                              ], 64))
                            ]);
                          }), 128)),
                          page.value === "files" ? (openBlock(), createElementBlock("td", _hoisted_221, [
                            createBaseVNode("div", _hoisted_222, [
                              createBaseVNode("label", _hoisted_223, [
                                createBaseVNode("input", {
                                  type: "checkbox",
                                  "aria-label": `选择 ${row.name}`,
                                  checked: waveChoiceIDs.value.has(row.id),
                                  onChange: ($event) => toggleWaveChoice(row)
                                }, null, 40, _hoisted_224),
                                createBaseVNode("span", _hoisted_225, [
                                  createVNode(unref(check_default))
                                ])
                              ]),
                              createBaseVNode("button", {
                                type: "button",
                                class: "file-action",
                                "aria-label": "查看波形",
                                onClick: ($event) => preview([row])
                              }, [
                                createVNode(unref(data_line_default), { "aria-hidden": "true" })
                              ], 8, _hoisted_226),
                              createBaseVNode("button", {
                                type: "button",
                                class: "file-action",
                                "aria-label": "数据下载",
                                onClick: ($event) => download(row)
                              }, [
                                createVNode(unref(download_default), { "aria-hidden": "true" })
                              ], 8, _hoisted_227)
                            ])
                          ])) : createCommentVNode("", true)
                        ]);
                      }), 128))
                    ])
                  ])
                ], 10, _hoisted_219),
                !rows.value.length ? (openBlock(), createElementBlock("div", _hoisted_228, [
                  !busy.value ? (openBlock(), createBlock(unref(folder_opened_default), {
                    key: 0,
                    "aria-hidden": "true"
                  })) : createCommentVNode("", true),
                  createTextVNode(toDisplayString(busy.value ? "加载中…" : "暂无记录"), 1)
                ])) : createCommentVNode("", true),
                page.value === "files" || page.value === "stations" ? (openBlock(), createElementBlock("footer", _hoisted_229, [
                  createBaseVNode("div", _hoisted_230, [
                    _cache[240] || (_cache[240] = createBaseVNode("span", null, "每页显示", -1)),
                    createVNode(unref(ElSelect), {
                      "model-value": page.value === "files" ? filePageSize.value : stationPageSize.value,
                      class: "page-size-select",
                      size: "small",
                      "aria-label": page.value === "files" ? "每页显示文件数" : "每页显示台站数",
                      placement: "top-start",
                      "fallback-placements": ["top-end"],
                      "onUpdate:modelValue": setPageSize
                    }, {
                      default: withCtx(() => [
                        (openBlock(), createElementBlock(Fragment, null, renderList(pageSizes, (count) => {
                          return createVNode(unref(ElOption), {
                            key: count,
                            value: count,
                            label: `${count} ${page.value === "files" ? "个" : "台"}`
                          }, null, 8, ["value", "label"]);
                        }), 64))
                      ]),
                      _: 1
                    }, 8, ["model-value", "aria-label"])
                  ]),
                  page.value === "files" ? (openBlock(), createElementBlock(Fragment, { key: 0 }, [
                    filePageCount.value === 0 ? (openBlock(), createElementBlock("span", _hoisted_231, "共 0 页")) : (openBlock(), createElementBlock("span", _hoisted_232, "第 " + toDisplayString(fileCursors.value.length) + " / " + toDisplayString(filePageCount.value ?? "—") + " 页", 1)),
                    createVNode(unref(ElButton), {
                      disabled: busy.value || fileCursors.value.length === 1,
                      onClick: previousFiles
                    }, {
                      default: withCtx(() => [..._cache[241] || (_cache[241] = [
                        createTextVNode("上一页", -1)
                      ])]),
                      _: 1
                    }, 8, ["disabled"]),
                    createVNode(unref(ElButton), {
                      disabled: busy.value || !state.files?.next_cursor,
                      onClick: nextFiles
                    }, {
                      default: withCtx(() => [..._cache[242] || (_cache[242] = [
                        createTextVNode("下一页", -1)
                      ])]),
                      _: 1
                    }, 8, ["disabled"])
                  ], 64)) : (openBlock(), createElementBlock(Fragment, { key: 1 }, [
                    createBaseVNode("span", null, "第 " + toDisplayString(stationPage.value) + " / " + toDisplayString(stationPageCount.value) + " 页", 1),
                    createVNode(unref(ElButton), {
                      disabled: stationPage.value === 1,
                      onClick: _cache[69] || (_cache[69] = ($event) => stationPage.value--)
                    }, {
                      default: withCtx(() => [..._cache[243] || (_cache[243] = [
                        createTextVNode("上一页", -1)
                      ])]),
                      _: 1
                    }, 8, ["disabled"]),
                    createVNode(unref(ElButton), {
                      disabled: stationPage.value === stationPageCount.value,
                      onClick: _cache[70] || (_cache[70] = ($event) => stationPage.value++)
                    }, {
                      default: withCtx(() => [..._cache[244] || (_cache[244] = [
                        createTextVNode("下一页", -1)
                      ])]),
                      _: 1
                    }, 8, ["disabled"])
                  ], 64))
                ])) : createCommentVNode("", true)
              ], 2))
            ], 64)),
            (openBlock(), createBlock(KeepAlive, null, [
              page.value === "storage" && settingsSection.value === "jopens" ? (openBlock(), createBlock(Jopens, {
                key: 0,
                view: "settings",
                review: hourReview.value,
                onReviewed: _cache[71] || (_cache[71] = ($event) => hourReview.value = null),
                api,
                onDirty: _cache[72] || (_cache[72] = ($event) => settingsStatus.jopens.dirty = $event)
              }, null, 8, ["review"])) : createCommentVNode("", true)
            ], 1024))
          ])
        ]),
        directoryVisible.value ? (openBlock(), createBlock(unref(ElDialog), {
          key: 0,
          modelValue: directoryVisible.value,
          "onUpdate:modelValue": _cache[80] || (_cache[80] = ($event) => directoryVisible.value = $event),
          title: "SAC 文件目录索引",
          width: "min(94vw, 760px)",
          class: "console-dialog",
          "append-to-body": "",
          "align-center": ""
        }, {
          default: withCtx(() => [
            createBaseVNode("div", _hoisted_233, [
              createBaseVNode("select", {
                "aria-label": "存储位置",
                value: directoryTarget.value,
                onChange: _cache[73] || (_cache[73] = ($event) => browseDirectory([], $event.target.value))
              }, [
                _cache[245] || (_cache[245] = createBaseVNode("option", { value: "" }, "本地缓冲目录", -1)),
                (openBlock(true), createElementBlock(Fragment, null, renderList(directoryTargets.value, (id) => {
                  return openBlock(), createElementBlock("option", {
                    key: id,
                    value: id
                  }, "归档 · " + toDisplayString(id), 9, _hoisted_235);
                }), 128))
              ], 40, _hoisted_234),
              createVNode(unref(ElInput), {
                modelValue: directoryQuery.value,
                "onUpdate:modelValue": _cache[74] || (_cache[74] = ($event) => directoryQuery.value = $event),
                "prefix-icon": unref(search_default),
                placeholder: "筛选当前目录的文件或子目录",
                clearable: "",
                "aria-label": "筛选当前目录",
                onInput: _cache[75] || (_cache[75] = ($event) => showDirectoryPage(1))
              }, null, 8, ["modelValue", "prefix-icon"]),
              createVNode(unref(ElButton), {
                icon: unref(refresh_right_default),
                loading: directoryLoading.value,
                onClick: _cache[76] || (_cache[76] = ($event) => browseDirectory(directoryParts.value))
              }, {
                default: withCtx(() => [..._cache[246] || (_cache[246] = [
                  createTextVNode("刷新", -1)
                ])]),
                _: 1
              }, 8, ["icon", "loading"])
            ]),
            createBaseVNode("nav", _hoisted_236, [
              createBaseVNode("button", {
                onClick: _cache[77] || (_cache[77] = ($event) => browseDirectory([]))
              }, "根目录"),
              (openBlock(true), createElementBlock(Fragment, null, renderList(directoryParts.value, (part, i) => {
                return openBlock(), createElementBlock(Fragment, { key: i }, [
                  _cache[247] || (_cache[247] = createTextVNode(" / ", -1)),
                  createBaseVNode("button", {
                    onClick: ($event) => browseDirectory(directoryParts.value.slice(0, i + 1))
                  }, toDisplayString(part), 9, _hoisted_237)
                ], 64);
              }), 128))
            ]),
            directoryLoading.value ? (openBlock(), createElementBlock("p", _hoisted_238, "正在读取目录…")) : directoryError.value ? (openBlock(), createElementBlock("p", _hoisted_239, toDisplayString(directoryError.value), 1)) : (openBlock(), createElementBlock(Fragment, { key: 2 }, [
              createBaseVNode("div", _hoisted_240, [
                createTextVNode(" 当前目录有 " + toDisplayString(directoryEntries.value.length - directoryCount.value) + " 个子目录，" + toDisplayString(directoryCount.value) + " 个 SAC 文件（不含子目录内文件） ", 1),
                directoryQuery.value.trim() ? (openBlock(), createElementBlock("span", _hoisted_241, " · 匹配 " + toDisplayString(directoryMatches.value.length) + " 项", 1)) : createCommentVNode("", true)
              ]),
              createBaseVNode("div", {
                ref_key: "directoryList",
                ref: directoryList,
                class: "directory-list"
              }, [
                !directoryRows.value.length ? (openBlock(), createElementBlock("p", _hoisted_242, toDisplayString(directoryQuery.value.trim() ? "没有匹配项" : "此目录下没有子目录或 SAC 文件"), 1)) : createCommentVNode("", true),
                (openBlock(true), createElementBlock(Fragment, null, renderList(directoryRows.value, (item) => {
                  return openBlock(), createElementBlock(Fragment, {
                    key: item.name
                  }, [
                    item.folder ? (openBlock(), createElementBlock("button", {
                      key: 0,
                      onClick: ($event) => browseDirectory([...directoryParts.value, item.name])
                    }, [
                      createVNode(unref(folder_opened_default)),
                      createTextVNode(toDisplayString(item.name) + "/", 1)
                    ], 8, _hoisted_243)) : (openBlock(), createElementBlock("div", _hoisted_244, [
                      createVNode(unref(document_default)),
                      createTextVNode(toDisplayString(item.name), 1)
                    ]))
                  ], 64);
                }), 128))
              ], 512),
              directoryMatches.value.length > directoryLimit ? (openBlock(), createElementBlock("div", _hoisted_245, [
                createVNode(unref(ElButton), {
                  disabled: directoryPage.value === 1,
                  onClick: _cache[78] || (_cache[78] = ($event) => showDirectoryPage(directoryPage.value - 1))
                }, {
                  default: withCtx(() => [..._cache[248] || (_cache[248] = [
                    createTextVNode("上一页", -1)
                  ])]),
                  _: 1
                }, 8, ["disabled"]),
                createTextVNode(" " + toDisplayString(directoryPage.value) + " / " + toDisplayString(Math.ceil(directoryMatches.value.length / directoryLimit)) + " ", 1),
                createVNode(unref(ElButton), {
                  disabled: directoryPage.value * directoryLimit >= directoryMatches.value.length,
                  onClick: _cache[79] || (_cache[79] = ($event) => showDirectoryPage(directoryPage.value + 1))
                }, {
                  default: withCtx(() => [..._cache[249] || (_cache[249] = [
                    createTextVNode("下一页", -1)
                  ])]),
                  _: 1
                }, 8, ["disabled"])
              ])) : createCommentVNode("", true)
            ], 64))
          ]),
          _: 1
        }, 8, ["modelValue"])) : createCommentVNode("", true),
        dialogMounted.value ? (openBlock(), createBlock(unref(ElDialog), {
          key: 1,
          class: normalizeClass(["console-dialog", { "wave-dialog": dialog.value === "wave" }]),
          "model-value": !!dialog.value,
          title: dialogTitle.value,
          width: dialog.value === "wave" ? "min(96vw, 1500px)" : "min(480px, 94vw)",
          "align-center": dialog.value === "wave",
          "append-to-body": "",
          "show-close": !savingProject.value,
          "close-on-click-modal": !savingProject.value,
          "close-on-press-escape": !savingProject.value,
          "onUpdate:modelValue": _cache[94] || (_cache[94] = (value) => {
            if (!value && !savingProject.value) dialog.value = "";
          }),
          onOpened: drawWave
        }, {
          default: withCtx(() => [
            dialog.value === "wave" ? (openBlock(), createElementBlock(Fragment, { key: 0 }, [
              createBaseVNode("div", _hoisted_246, [
                createBaseVNode("label", null, [
                  _cache[250] || (_cache[250] = createTextVNode("标定系数 ", -1)),
                  withDirectives(createBaseVNode("input", {
                    "onUpdate:modelValue": _cache[81] || (_cache[81] = ($event) => waveCalibration.value = $event),
                    type: "number",
                    min: "0",
                    step: "any",
                    placeholder: "每毫伏计数"
                  }, null, 512), [
                    [vModelText, waveCalibration.value]
                  ]),
                  _cache[251] || (_cache[251] = createTextVNode(" count/mV", -1))
                ]),
                createBaseVNode("span", _hoisted_247, toDisplayString(countsPerMV.value ? "纵轴单位 mV" : "纵轴单位 count，请输入正数换算为 mV"), 1),
                waveRows.value.length > 1 ? (openBlock(), createElementBlock("span", _hoisted_248, "本次对比的所有波形共用该系数")) : createCommentVNode("", true)
              ]),
              createBaseVNode("div", _hoisted_249, [
                createBaseVNode("div", _hoisted_250, [
                  createBaseVNode("button", {
                    type: "button",
                    "aria-pressed": waveNormalization.value === "station",
                    onClick: _cache[82] || (_cache[82] = ($event) => waveNormalization.value = "station")
                  }, "单台归一化", 8, _hoisted_251),
                  createBaseVNode("button", {
                    type: "button",
                    "aria-pressed": waveNormalization.value === "global",
                    onClick: _cache[83] || (_cache[83] = ($event) => waveNormalization.value = "global")
                  }, toDisplayString(wavePageCount.value > 1 ? "本页统一归一化" : "全局归一化"), 9, _hoisted_252)
                ]),
                createBaseVNode("div", _hoisted_253, [
                  _cache[252] || (_cache[252] = createBaseVNode("span", null, "幅值倍数", -1)),
                  createBaseVNode("button", {
                    type: "button",
                    "aria-label": "减小幅值倍数",
                    disabled: waveGain.value <= 0.25,
                    onClick: _cache[84] || (_cache[84] = ($event) => waveGain.value -= 0.25)
                  }, "−", 8, _hoisted_254),
                  createBaseVNode("output", _hoisted_255, toDisplayString(waveGain.value), 1),
                  createBaseVNode("button", {
                    type: "button",
                    "aria-label": "增大幅值倍数",
                    disabled: waveGain.value >= 8,
                    onClick: _cache[85] || (_cache[85] = ($event) => waveGain.value += 0.25)
                  }, "+", 8, _hoisted_256)
                ]),
                createBaseVNode("label", null, [
                  _cache[253] || (_cache[253] = createTextVNode("降采样间隔（毫秒） ", -1)),
                  withDirectives(createBaseVNode("select", {
                    "onUpdate:modelValue": _cache[86] || (_cache[86] = ($event) => waveInterval.value = $event)
                  }, [
                    (openBlock(), createElementBlock(Fragment, null, renderList([40, 80, 160, 320, 640, 1e3], (interval) => {
                      return createBaseVNode("option", {
                        key: interval,
                        value: interval
                      }, toDisplayString(interval), 9, _hoisted_257);
                    }), 64))
                  ], 512), [
                    [
                      vModelSelect,
                      waveInterval.value,
                      void 0,
                      { number: true }
                    ]
                  ])
                ]),
                createBaseVNode("label", null, [
                  _cache[255] || (_cache[255] = createTextVNode("降采样方式 ", -1)),
                  withDirectives(createBaseVNode("select", {
                    "onUpdate:modelValue": _cache[87] || (_cache[87] = ($event) => waveSampling.value = $event)
                  }, [..._cache[254] || (_cache[254] = [
                    createBaseVNode("option", { value: "decimate" }, "抽取法降采样", -1),
                    createBaseVNode("option", { value: "extrema" }, "峰值保留", -1)
                  ])], 512), [
                    [vModelSelect, waveSampling.value]
                  ])
                ]),
                effectiveIntervals.value.some((interval) => Math.abs(interval - waveInterval.value) > 0.05) ? (openBlock(), createElementBlock("span", _hoisted_258, "实际间隔 " + toDisplayString(effectiveIntervals.value.join(" / ")) + " ms", 1)) : createCommentVNode("", true)
              ]),
              wavePageCount.value > 1 ? (openBlock(), createElementBlock("div", _hoisted_259, [
                createBaseVNode("button", {
                  type: "button",
                  disabled: wavePage.value === 1,
                  onClick: _cache[88] || (_cache[88] = ($event) => wavePage.value--)
                }, "上一页", 8, _hoisted_260),
                createBaseVNode("span", _hoisted_261, "第 " + toDisplayString(wavePage.value) + " / " + toDisplayString(wavePageCount.value) + " 页 · " + toDisplayString(waveRows.value.length) + " 条波形", 1),
                createBaseVNode("button", {
                  type: "button",
                  disabled: wavePage.value === wavePageCount.value,
                  onClick: _cache[89] || (_cache[89] = ($event) => wavePage.value++)
                }, "下一页", 8, _hoisted_262)
              ])) : createCommentVNode("", true),
              waveFailures.value.length ? (openBlock(), createElementBlock("div", _hoisted_263, [
                createBaseVNode("p", null, toDisplayString(waveFailures.value.length) + " 个文件读取失败", 1),
                createBaseVNode("ul", null, [
                  (openBlock(true), createElementBlock(Fragment, null, renderList(waveFailures.value, ({ row, error: message }) => {
                    return openBlock(), createElementBlock("li", {
                      key: row.id
                    }, [
                      createTextVNode(toDisplayString(row.name) + "（" + toDisplayString(message) + "） ", 1),
                      createBaseVNode("button", {
                        type: "button",
                        class: "link",
                        "aria-label": `重试读取 ${row.name}`,
                        disabled: waveLoading.value,
                        onClick: ($event) => loadWave(row.id)
                      }, "重试", 8, _hoisted_264)
                    ]);
                  }), 128))
                ])
              ])) : createCommentVNode("", true),
              withDirectives(createBaseVNode("div", {
                class: "wave-panel",
                "aria-busy": waveLoading.value
              }, [
                createBaseVNode("div", {
                  ref_key: "waveBox",
                  ref: waveBox,
                  class: "wave-chart",
                  role: "img",
                  "aria-label": "SAC 波形图，北京时间横轴",
                  style: normalizeStyle({ visibility: !waveTraces.value.length || waveError.value ? "hidden" : "visible" })
                }, null, 4),
                waveLoading.value && !waveTraces.value.length ? (openBlock(), createElementBlock("p", _hoisted_266, "正在读取 SAC 波形…")) : waveError.value ? (openBlock(), createElementBlock("div", _hoisted_267, [
                  createBaseVNode("p", null, toDisplayString(waveError.value), 1),
                  createBaseVNode("button", {
                    class: "link",
                    onClick: _cache[90] || (_cache[90] = ($event) => loadWave())
                  }, "重试")
                ])) : createCommentVNode("", true)
              ], 8, _hoisted_265), [
                [vShow, waveLoading.value || waveTraces.value.length || waveError.value]
              ])
            ], 64)) : dialog.value === "project-delete" ? (openBlock(), createElementBlock("div", _hoisted_268, [
              createBaseVNode("p", null, "删除项目「" + toDisplayString(form.name) + "」（" + toDisplayString(form.originalId) + "）？已有 SAC 文件仍可在 SAC 文件页面查看和下载。", 1),
              projectFormError.value ? (openBlock(), createElementBlock("p", _hoisted_269, toDisplayString(projectFormError.value), 1)) : createCommentVNode("", true),
              createBaseVNode("div", _hoisted_270, [
                createVNode(unref(ElButton), {
                  disabled: savingProject.value,
                  onClick: _cache[91] || (_cache[91] = ($event) => dialog.value = "")
                }, {
                  default: withCtx(() => [..._cache[256] || (_cache[256] = [
                    createTextVNode("取消", -1)
                  ])]),
                  _: 1
                }, 8, ["disabled"]),
                createVNode(unref(ElButton), {
                  type: "danger",
                  loading: savingProject.value,
                  onClick: deleteProject
                }, {
                  default: withCtx(() => [..._cache[257] || (_cache[257] = [
                    createTextVNode("确认删除", -1)
                  ])]),
                  _: 1
                }, 8, ["loading"])
              ])
            ])) : (openBlock(), createElementBlock("form", {
              key: 2,
              class: "interactive-form",
              onSubmit: withModifiers(save, ["prevent"])
            }, [
              createBaseVNode("label", null, [
                _cache[258] || (_cache[258] = createTextVNode("项目编号", -1)),
                createVNode(unref(ElInput), {
                  modelValue: form.id,
                  "onUpdate:modelValue": _cache[92] || (_cache[92] = ($event) => form.id = $event),
                  disabled: savingProject.value || !!form.originalId && !form.numberEditable,
                  required: ""
                }, null, 8, ["modelValue", "disabled"])
              ]),
              form.originalId && !form.numberEditable ? (openBlock(), createElementBlock("small", _hoisted_271, "默认采集项目编号固定")) : createCommentVNode("", true),
              createBaseVNode("label", null, [
                _cache[259] || (_cache[259] = createTextVNode("项目名称", -1)),
                createVNode(unref(ElInput), {
                  modelValue: form.name,
                  "onUpdate:modelValue": _cache[93] || (_cache[93] = ($event) => form.name = $event),
                  disabled: savingProject.value,
                  required: ""
                }, null, 8, ["modelValue", "disabled"])
              ]),
              projectFormError.value ? (openBlock(), createElementBlock("p", _hoisted_272, toDisplayString(projectFormError.value), 1)) : createCommentVNode("", true),
              createVNode(unref(ElButton), {
                class: "save-button",
                type: "primary",
                "native-type": "submit",
                loading: savingProject.value,
                disabled: !canSaveProject.value
              }, {
                default: withCtx(() => [
                  createTextVNode(toDisplayString(form.originalId ? "保存" : "创建项目"), 1)
                ]),
                _: 1
              }, 8, ["loading", "disabled"])
            ], 32))
          ]),
          _: 1
        }, 8, ["class", "model-value", "title", "width", "align-center", "show-close", "close-on-click-modal", "close-on-press-escape"])) : createCommentVNode("", true)
      ]));
    };
  }
};
createApp(_sfc_main).mount("#app");
export {
  isFunction$1 as $,
  computed as A,
  isBoolean as B,
  CloseComponents as C,
  teleportProps as D,
  ElIcon as E,
  FOCUS_TRAP_INJECTION_KEY as F,
  isRef as G,
  throwError as H,
  watch as I,
  hasClass as J,
  addClass as K,
  getScrollBarWidth as L,
  getStyle as M,
  NOOP as N,
  onScopeDispose as O,
  PatchFlags as P,
  removeClass as Q,
  useZIndex as R,
  useId as S,
  useGlobalConfig as T,
  UPDATE_MODEL_EVENT as U,
  nextTick as V,
  getCurrentInstance as W,
  useTimeoutFn as X,
  isObject$1 as Y,
  isArray$1 as Z,
  _export_sfc$1 as _,
  definePropType as a,
  isClient as a0,
  defaultNamespace as a1,
  useSlots as a2,
  useDeprecated as a3,
  provide as a4,
  Transition as a5,
  mergeProps as a6,
  withDirectives as a7,
  ElFocusTrap as a8,
  createSlots as a9,
  vShow as aa,
  ElTeleport as ab,
  withInstall as ac,
  buildProps as b,
  createVNode as c,
  defineComponent as d,
  onBeforeUnmount as e,
  ref as f,
  addUnit as g,
  h,
  iconPropType as i,
  useLocale as j,
  inject as k,
  openBlock as l,
  createElementBlock as m,
  createBaseVNode as n,
  onMounted as o,
  normalizeClass as p,
  unref as q,
  renderSlot as r,
  withCtx as s,
  toDisplayString as t,
  useNamespace as u,
  createBlock as v,
  watchEffect as w,
  resolveDynamicComponent as x,
  createCommentVNode as y,
  normalizeStyle as z
};
