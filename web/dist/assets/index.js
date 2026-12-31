// \0vite/modulepreload-polyfill.js
(function polyfill() {
	const relList = document.createElement("link").relList;
	if (relList && relList.supports && relList.supports("modulepreload")) return;
	for (const link of document.querySelectorAll("link[rel=\"modulepreload\"]")) processPreload(link);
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
		fetch(link.href, fetchOpts).catch(() => {});
	}
})();
// node_modules/@vue/shared/dist/shared.esm-bundler.js
/**
* @vue/shared v3.5.48
* (c) 2018-present Yuxi (Evan) You and Vue contributors
* @license MIT
**/
// @__NO_SIDE_EFFECTS__
function makeMap(str) {
	const map = /* @__PURE__ */ Object.create(null);
	for (const key of str.split(",")) map[key] = 1;
	return (val) => val in map;
}
var EMPTY_OBJ = {};
var EMPTY_ARR = [];
var NOOP = () => {};
var NO = () => false;
var isOn = (key) => key.charCodeAt(0) === 111 && key.charCodeAt(1) === 110 && (key.charCodeAt(2) > 122 || key.charCodeAt(2) < 97);
var isModelListener = (key) => key.startsWith("onUpdate:");
var extend = Object.assign;
var remove = (arr, el) => {
	const i = arr.indexOf(el);
	if (i > -1) arr.splice(i, 1);
};
var hasOwnProperty$12 = Object.prototype.hasOwnProperty;
var hasOwn = (val, key) => hasOwnProperty$12.call(val, key);
var isArray$1 = Array.isArray;
var isMap = (val) => toTypeString(val) === "[object Map]";
var isSet = (val) => toTypeString(val) === "[object Set]";
var isDate = (val) => toTypeString(val) === "[object Date]";
var isRegExp = (val) => toTypeString(val) === "[object RegExp]";
var isFunction$1 = (val) => typeof val === "function";
var isString = (val) => typeof val === "string";
var isSymbol$1 = (val) => typeof val === "symbol";
var isObject$2 = (val) => val !== null && typeof val === "object";
var isPromise = (val) => {
	return (isObject$2(val) || isFunction$1(val)) && isFunction$1(val.then) && isFunction$1(val.catch);
};
var objectToString$1 = Object.prototype.toString;
var toTypeString = (value) => objectToString$1.call(value);
var toRawType = (value) => {
	return toTypeString(value).slice(8, -1);
};
var isPlainObject$1 = (val) => toTypeString(val) === "[object Object]";
var isIntegerKey = (key) => isString(key) && key !== "NaN" && key[0] !== "-" && "" + parseInt(key, 10) === key;
var isReservedProp = /* @__PURE__ */ makeMap(",key,ref,ref_for,ref_key,onVnodeBeforeMount,onVnodeMounted,onVnodeBeforeUpdate,onVnodeUpdated,onVnodeBeforeUnmount,onVnodeUnmounted");
var STRING_CACHE_MAX_SIZE = 1e4;
var cacheStringFunction$1 = (fn) => {
	let cache = /* @__PURE__ */ Object.create(null);
	let size = 0;
	return ((str) => {
		const hit = cache[str];
		if (hit !== void 0) return hit;
		if (++size > STRING_CACHE_MAX_SIZE) {
			cache = /* @__PURE__ */ Object.create(null);
			size = 1;
		}
		return cache[str] = fn(str);
	});
};
var camelizeRE$1 = /-\w/g;
var camelize$1 = /* @__PURE__ */ cacheStringFunction$1((str) => {
	return str.replace(camelizeRE$1, (c) => c.slice(1).toUpperCase());
});
var hyphenateRE$1 = /\B([A-Z])/g;
var hyphenate$1 = /* @__PURE__ */ cacheStringFunction$1((str) => str.replace(hyphenateRE$1, "-$1").toLowerCase());
var capitalize = /* @__PURE__ */ cacheStringFunction$1((str) => {
	return str.charAt(0).toUpperCase() + str.slice(1);
});
var toHandlerKey = /* @__PURE__ */ cacheStringFunction$1((str) => {
	return str ? `on${capitalize(str)}` : ``;
});
var hasChanged = (value, oldValue) => !Object.is(value, oldValue);
var invokeArrayFns = (fns, ...arg) => {
	for (let i = 0; i < fns.length; i++) fns[i](...arg);
};
var def = (obj, key, value, writable = false) => {
	Object.defineProperty(obj, key, {
		configurable: true,
		enumerable: false,
		writable,
		value
	});
};
var looseToNumber$1 = (val) => {
	const n = parseFloat(val);
	return isNaN(n) ? val : n;
};
var toNumber$1 = (val) => {
	const n = isString(val) ? Number(val) : NaN;
	return isNaN(n) ? val : n;
};
var _globalThis;
var getGlobalThis = () => {
	return _globalThis || (_globalThis = typeof globalThis !== "undefined" ? globalThis : typeof self !== "undefined" ? self : typeof window !== "undefined" ? window : typeof global !== "undefined" ? global : {});
};
function normalizeStyle(value) {
	if (isArray$1(value)) {
		const res = {};
		for (let i = 0; i < value.length; i++) {
			const item = value[i];
			const normalized = isString(item) ? parseStringStyle(item) : normalizeStyle(item);
			if (normalized) for (const key in normalized) res[key] = normalized[key];
		}
		return res;
	} else if (isString(value) || isObject$2(value)) return value;
}
var listDelimiterRE = /;(?![^(]*\))/g;
var propertyDelimiterRE = /:([^]+)/;
var styleCommentRE = /"(?:[^"\\]|\\[^])*"|'(?:[^'\\]|\\[^])*'|\\[^]|\/\*[^]*?\*\//g;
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
	if (isString(value)) res = value;
	else if (isArray$1(value)) for (let i = 0; i < value.length; i++) {
		const normalized = normalizeClass(value[i]);
		if (normalized) res += normalized + " ";
	}
	else if (isObject$2(value)) {
		for (const name in value) if (value[name]) res += name + " ";
	}
	return res.trim();
}
var specialBooleanAttrs = `itemscope,allowfullscreen,disablepictureinpicture,disableremoteplayback,formnovalidate,ismap,nomodule,novalidate,playsinline,readonly`;
var isSpecialBooleanAttr = /* @__PURE__ */ makeMap(specialBooleanAttrs);
specialBooleanAttrs + "";
function includeBooleanAttr(value) {
	return !!value || value === "";
}
function looseCompareArrays(a, b, seen) {
	if (a.length !== b.length) return false;
	let equal = true;
	for (let i = 0; equal && i < a.length; i++) equal = looseEqual(a[i], b[i], seen);
	return equal;
}
function looseCompareCollections(a, b, seen) {
	if (a.size !== b.size) return false;
	const candidates = Array.from(b);
	const matched = new Uint8Array(candidates.length);
	for (const item of a) {
		let index = -1;
		for (let i = 0; i < candidates.length; i++) if (!matched[i] && looseEqual(item, candidates[i], seen)) {
			index = i;
			break;
		}
		if (index < 0) return false;
		matched[index] = 1;
	}
	return true;
}
function looseCompareObjects(a, b, seen) {
	let aValidType = isMap(a);
	let bValidType = isMap(b);
	if (aValidType || bValidType) return aValidType && bValidType ? looseCompareCollections(a, b, seen) : false;
	aValidType = isSet(a);
	bValidType = isSet(b);
	if (aValidType || bValidType) return aValidType && bValidType ? looseCompareCollections(a, b, seen) : false;
	if (Object.keys(a).length !== Object.keys(b).length) return false;
	for (const key in a) {
		const aHasKey = hasOwn(a, key);
		const bHasKey = hasOwn(b, key);
		if (aHasKey && !bHasKey || !aHasKey && bHasKey || !looseEqual(a[key], b[key], seen)) return false;
	}
	return toComparableString(a) === toComparableString(b);
}
function looseCompareNested(a, b, seen, compare) {
	if (!seen) seen = [/* @__PURE__ */ new Map(), /* @__PURE__ */ new Map()];
	const [seenA, seenB] = seen;
	if (seenA.has(a) || seenB.has(b)) return seenA.get(a) === b && seenB.get(b) === a;
	seenA.set(a, b);
	seenB.set(b, a);
	const equal = compare(a, b, seen);
	seenA.delete(a);
	seenB.delete(b);
	return equal;
}
function looseEqual(a, b, seen) {
	if (a === b) return true;
	let aValidType = isDate(a);
	let bValidType = isDate(b);
	if (aValidType || bValidType) return aValidType && bValidType ? a.getTime() === b.getTime() : false;
	aValidType = isSymbol$1(a);
	bValidType = isSymbol$1(b);
	if (aValidType || bValidType) return a === b;
	aValidType = isArray$1(a);
	bValidType = isArray$1(b);
	if (aValidType || bValidType) return aValidType && bValidType ? looseCompareNested(a, b, seen, looseCompareArrays) : false;
	aValidType = isObject$2(a);
	bValidType = isObject$2(b);
	if (aValidType || bValidType) {
		if (!aValidType || !bValidType) return false;
		return looseCompareNested(a, b, seen, looseCompareObjects);
	}
	return String(a) === String(b);
}
function looseIndexOf(arr, val) {
	return arr.findIndex((item) => looseEqual(item, val));
}
function toComparableString(value) {
	return Object.getPrototypeOf(value) === null && value[Symbol.toPrimitive] == null && typeof value.toString !== "function" && typeof value.valueOf !== "function" ? toTypeString(value) : String(value);
}
var isRef$1 = (val) => {
	return !!(val && val["__v_isRef"] === true);
};
var toDisplayString = (val) => {
	return isString(val) ? val : val == null ? "" : isArray$1(val) || isObject$2(val) && (val.toString === objectToString$1 || !isFunction$1(val.toString)) ? isRef$1(val) ? toDisplayString(val.value) : JSON.stringify(val, replacer, 2) : String(val);
};
var replacer = (_key, val) => {
	if (isRef$1(val)) return replacer(_key, val.value);
	else if (isMap(val)) return { [`Map(${val.size})`]: [...val.entries()].reduce((entries, [key, val2], i) => {
		entries[stringifySymbol(key, i) + " =>"] = val2;
		return entries;
	}, {}) };
	else if (isSet(val)) return { [`Set(${val.size})`]: [...val.values()].map((v) => stringifySymbol(v)) };
	else if (isSymbol$1(val)) return stringifySymbol(val);
	else if (isObject$2(val) && !isArray$1(val) && !isPlainObject$1(val)) return String(val);
	return val;
};
var stringifySymbol = (v, i = "") => {
	var _a;
	return isSymbol$1(v) ? `Symbol(${(_a = v.description) != null ? _a : i})` : v;
};
// node_modules/@vue/reactivity/dist/reactivity.esm-bundler.js
/**
* @vue/reactivity v3.5.48
* (c) 2018-present Yuxi (Evan) You and Vue contributors
* @license MIT
**/
var activeEffectScope;
var EffectScope = class {
	constructor(detached = false) {
		this.detached = detached;
		/**
		* @internal
		*/
		this._active = true;
		/**
		* @internal track `on` calls, allow `on` call multiple times
		*/
		this._on = 0;
		/**
		* @internal
		*/
		this.effects = [];
		/**
		* @internal
		*/
		this.cleanups = [];
		this._isPaused = false;
		this._warnOnRun = true;
		this.__v_skip = true;
		if (!detached && activeEffectScope) {
			if (activeEffectScope.active) {
				this.parent = activeEffectScope;
				this.index = (activeEffectScope.scopes || (activeEffectScope.scopes = [])).push(this) - 1;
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
				for (i = 0, l = scopes.length; i < l; i++) scopes[i].pause();
			}
			for (i = 0, l = this.effects.length; i < l; i++) this.effects[i].pause();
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
					for (i = 0, l = scopes.length; i < l; i++) scopes[i].resume();
				}
				const effects = this.effects.slice();
				for (i = 0, l = effects.length; i < l; i++) effects[i].resume();
			}
		}
	}
	run(fn) {
		if (this._active) {
			const currentEffectScope = activeEffectScope;
			try {
				activeEffectScope = this;
				return fn();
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
			if (activeEffectScope === this) activeEffectScope = this.prevScope;
			else {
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
			for (i = 0, l = this.effects.length; i < l; i++) this.effects[i].stop();
			this.effects.length = 0;
			for (i = 0, l = this.cleanups.length; i < l; i++) this.cleanups[i]();
			this.cleanups.length = 0;
			if (this.scopes) {
				const scopes = this.scopes.slice();
				for (i = 0, l = scopes.length; i < l; i++) scopes[i].stop(true);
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
};
function getCurrentScope() {
	return activeEffectScope;
}
function onScopeDispose(fn, failSilently = false) {
	if (activeEffectScope) {
		if (activeEffectScope.active) activeEffectScope.cleanups.push(fn);
		else fn();
	}
}
var activeSub;
var pausedQueueEffects = /* @__PURE__ */ new WeakSet();
var ReactiveEffect = class {
	constructor(fn) {
		this.fn = fn;
		/**
		* @internal
		*/
		this.deps = void 0;
		/**
		* @internal
		*/
		this.depsTail = void 0;
		/**
		* @internal
		*/
		this.flags = 5;
		/**
		* @internal
		*/
		this.next = void 0;
		/**
		* @internal
		*/
		this.cleanup = void 0;
		this.scheduler = void 0;
		if (activeEffectScope) {
			if (activeEffectScope.active) activeEffectScope.effects.push(this);
			else this.flags &= -2;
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
		if (this.flags & 2 && !(this.flags & 32)) return;
		if (!(this.flags & 8)) batch(this);
	}
	run() {
		if (!(this.flags & 1)) return this.fn();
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
			for (let link = this.deps; link; link = link.nextDep) removeSub(link);
			this.deps = this.depsTail = void 0;
			cleanupEffect(this);
			this.onStop && this.onStop();
			this.flags &= -2;
		}
	}
	trigger() {
		if (this.flags & 64) pausedQueueEffects.add(this);
		else if (this.scheduler) this.scheduler();
		else this.runIfDirty();
	}
	/**
	* @internal
	*/
	runIfDirty() {
		if (isDirty(this)) this.run();
	}
	get dirty() {
		return isDirty(this);
	}
};
var batchDepth = 0;
var batchedSub;
var batchedComputed;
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
	if (--batchDepth > 0) return;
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
			if (e.flags & 1) try {
				e.trigger();
			} catch (err) {
				if (!error) error = err;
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
		} else head = link;
		link.dep.activeLink = link.prevActiveLink;
		link.prevActiveLink = void 0;
		link = prev;
	}
	sub.deps = head;
	sub.depsTail = tail;
}
function isDirty(sub) {
	for (let link = sub.deps; link; link = link.nextDep) if (link.dep.version !== link.version || link.dep.computed && (refreshComputed(link.dep.computed) || link.dep.version !== link.version)) return true;
	if (sub._dirty) return true;
	return false;
}
function refreshComputed(computed) {
	if (computed.flags & 4 && !(computed.flags & 16)) return;
	computed.flags &= -17;
	if (computed.globalVersion === globalVersion) return;
	computed.globalVersion = globalVersion;
	if (!computed.isSSR && computed.flags & 128 && (!computed.deps && !computed._dirty || !isDirty(computed))) return;
	computed.flags |= 2;
	const dep = computed.dep;
	const prevSub = activeSub;
	const prevShouldTrack = shouldTrack;
	activeSub = computed;
	shouldTrack = true;
	try {
		prepareDeps(computed);
		const value = computed.fn(computed._value);
		if (dep.version === 0 || hasChanged(value, computed._value)) {
			computed.flags |= 128;
			computed._value = value;
			dep.version++;
		}
	} catch (err) {
		dep.version++;
		throw err;
	} finally {
		activeSub = prevSub;
		shouldTrack = prevShouldTrack;
		cleanupDeps(computed);
		computed.flags &= -3;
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
			for (let l = dep.computed.deps; l; l = l.nextDep) removeSub(l, true);
		}
	}
	if (!soft && !--dep.sc && dep.map) dep.map.delete(dep.key);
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
var shouldTrack = true;
var trackStack = [];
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
var globalVersion = 0;
var Link = class {
	constructor(sub, dep) {
		this.sub = sub;
		this.dep = dep;
		this.version = dep.version;
		this.nextDep = this.prevDep = this.nextSub = this.prevSub = this.prevActiveLink = void 0;
	}
};
var Dep = class {
	constructor(computed) {
		this.computed = computed;
		this.version = 0;
		/**
		* Link between this dep and the current active effect
		*/
		this.activeLink = void 0;
		/**
		* Doubly linked list representing the subscribing effects (tail)
		*/
		this.subs = void 0;
		/**
		* For object property deps cleanup
		*/
		this.map = void 0;
		this.key = void 0;
		/**
		* Subscriber counter
		*/
		this.sc = 0;
		/**
		* @internal
		*/
		this.__v_skip = true;
	}
	track(debugInfo) {
		if (!activeSub || !shouldTrack || activeSub === this.computed) return;
		let link = this.activeLink;
		if (link === void 0 || link.sub !== activeSub) {
			link = this.activeLink = new Link(activeSub, this);
			if (!activeSub.deps) activeSub.deps = activeSub.depsTail = link;
			else {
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
				if (link.prevDep) link.prevDep.nextDep = next;
				link.prevDep = activeSub.depsTail;
				link.nextDep = void 0;
				activeSub.depsTail.nextDep = link;
				activeSub.depsTail = link;
				if (activeSub.deps === link) activeSub.deps = next;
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
			for (let link = this.subs; link; link = link.prevSub) if (link.sub.notify()) link.sub.dep.notify();
		} finally {
			endBatch();
		}
	}
};
function addSub(link) {
	link.dep.sc++;
	if (link.sub.flags & 4) {
		const computed = link.dep.computed;
		if (computed && !link.dep.subs) {
			computed.flags |= 20;
			for (let l = computed.deps; l; l = l.nextDep) addSub(l);
		}
		const currentTail = link.dep.subs;
		if (currentTail !== link) {
			link.prevSub = currentTail;
			if (currentTail) currentTail.nextSub = link;
		}
		link.dep.subs = link;
	}
}
var targetMap = /* @__PURE__ */ new WeakMap();
var ITERATE_KEY = /* @__PURE__ */ Symbol("");
var MAP_KEY_ITERATE_KEY = /* @__PURE__ */ Symbol("");
var ARRAY_ITERATE_KEY = /* @__PURE__ */ Symbol("");
function track(target, type, key) {
	if (shouldTrack && activeSub) {
		let depsMap = targetMap.get(target);
		if (!depsMap) targetMap.set(target, depsMap = /* @__PURE__ */ new Map());
		let dep = depsMap.get(key);
		if (!dep) {
			depsMap.set(key, dep = new Dep());
			dep.map = depsMap;
			dep.key = key;
		}
		dep.track();
	}
}
function trigger(target, type, key, newValue, oldValue, oldTarget) {
	const depsMap = targetMap.get(target);
	if (!depsMap) {
		globalVersion++;
		return;
	}
	const run = (dep) => {
		if (dep) dep.trigger();
	};
	startBatch();
	if (type === "clear") depsMap.forEach(run);
	else {
		const targetIsArray = isArray$1(target);
		const isArrayIndex = targetIsArray && isIntegerKey(key);
		if (targetIsArray && key === "length") {
			const newLength = Number(newValue);
			depsMap.forEach((dep, key2) => {
				if (key2 === "length" || key2 === ARRAY_ITERATE_KEY || !isSymbol$1(key2) && key2 >= newLength) run(dep);
			});
		} else {
			if (key !== void 0 || depsMap.has(void 0)) run(depsMap.get(key));
			if (isArrayIndex) run(depsMap.get(ARRAY_ITERATE_KEY));
			switch (type) {
				case "add":
					if (!targetIsArray) {
						run(depsMap.get(ITERATE_KEY));
						if (isMap(target)) run(depsMap.get(MAP_KEY_ITERATE_KEY));
					} else if (isArrayIndex) run(depsMap.get("length"));
					break;
				case "delete":
					if (!targetIsArray) {
						run(depsMap.get(ITERATE_KEY));
						if (isMap(target)) run(depsMap.get(MAP_KEY_ITERATE_KEY));
					}
					break;
				case "set": if (isMap(target)) run(depsMap.get(ITERATE_KEY));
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
var toReadonlyReactive = (item) => toReadonly(toReactive(item));
function getWrapper(target) {
	if (/* @__PURE__ */ isReadonly(target)) return /* @__PURE__ */ isReactive(target) ? toReadonlyReactive : toReadonly;
	return toReactive;
}
var arrayInstrumentations = {
	__proto__: null,
	[Symbol.iterator]() {
		return iterator(this, Symbol.iterator, getWrapper(this));
	},
	concat(...args) {
		return reactiveReadArray(this).concat(...args.map((x) => isArray$1(x) ? reactiveReadArray(x) : x));
	},
	entries() {
		const wrap = getWrapper(this);
		return iterator(this, "entries", (value) => {
			value[1] = wrap(value[1]);
			return value;
		});
	},
	every(fn, thisArg) {
		return apply$1(this, "every", fn, thisArg, void 0, arguments);
	},
	filter(fn, thisArg) {
		return apply$1(this, "filter", fn, thisArg, (v) => v.map(getWrapper(this)), arguments);
	},
	find(fn, thisArg) {
		return apply$1(this, "find", fn, thisArg, (item) => getWrapper(this)(item), arguments);
	},
	findIndex(fn, thisArg) {
		return apply$1(this, "findIndex", fn, thisArg, void 0, arguments);
	},
	findLast(fn, thisArg) {
		return apply$1(this, "findLast", fn, thisArg, (item) => getWrapper(this)(item), arguments);
	},
	findLastIndex(fn, thisArg) {
		return apply$1(this, "findLastIndex", fn, thisArg, void 0, arguments);
	},
	forEach(fn, thisArg) {
		return apply$1(this, "forEach", fn, thisArg, void 0, arguments);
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
	lastIndexOf(...args) {
		return searchProxy(this, "lastIndexOf", args);
	},
	map(fn, thisArg) {
		return apply$1(this, "map", fn, thisArg, void 0, arguments);
	},
	pop() {
		return noTracking(this, "pop");
	},
	push(...args) {
		return noTracking(this, "push", args);
	},
	reduce(fn, ...args) {
		return reduce(this, "reduce", fn, args);
	},
	reduceRight(fn, ...args) {
		return reduce(this, "reduceRight", fn, args);
	},
	shift() {
		return noTracking(this, "shift");
	},
	some(fn, thisArg) {
		return apply$1(this, "some", fn, thisArg, void 0, arguments);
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
function iterator(self, method, wrapValue) {
	const arr = shallowReadArray(self);
	const methodFn = arr[method];
	const iter = methodFn.call(arr);
	if (arr !== self && !/* @__PURE__ */ isShallow(self)) {
		if (iter[Symbol.toStringTag] === "Array Iterator") {
			const wrapped = Object.create(Object.getPrototypeOf(iter));
			wrapped.next = () => wrapResult(iter.next(), wrapValue);
			if (methodFn !== arrayProto[method]) Object.defineProperties(wrapped, {
				return: { get() {
					const fn = iter.return;
					return typeof fn === "function" ? fn.bind(iter) : fn;
				} },
				throw: { get() {
					const fn = iter.throw;
					return typeof fn === "function" ? fn.bind(iter) : fn;
				} }
			});
			return wrapped;
		}
		iter._next = iter.next;
		iter.next = () => wrapResult(iter._next(), wrapValue);
	}
	return iter;
}
function wrapResult(result, wrapValue) {
	if (!result.done) result.value = wrapValue(result.value);
	return result;
}
var arrayProto = Array.prototype;
function apply$1(self, method, fn, thisArg, wrappedRetFn, args) {
	const arr = shallowReadArray(self);
	const needsWrap = arr !== self && !/* @__PURE__ */ isShallow(self);
	const methodFn = arr[method];
	if (methodFn !== arrayProto[method]) {
		const result2 = methodFn.apply(self, args);
		return needsWrap ? toReactive(result2) : result2;
	}
	let wrappedFn = fn;
	if (arr !== self) {
		if (needsWrap) {
			const wrap = getWrapper(self);
			wrappedFn = function(item, index) {
				return fn.call(this, wrap(item), index, self);
			};
		} else if (fn.length > 2) wrappedFn = function(item, index) {
			return fn.call(this, item, index, self);
		};
	}
	const result = methodFn.call(arr, wrappedFn, thisArg);
	return needsWrap && wrappedRetFn ? wrappedRetFn(result) : result;
}
function reduce(self, method, fn, args) {
	const arr = shallowReadArray(self);
	const needsWrap = arr !== self && !/* @__PURE__ */ isShallow(self);
	let wrappedFn = fn;
	let wrapInitialAccumulator = false;
	if (arr !== self) {
		if (needsWrap) {
			const wrap = getWrapper(self);
			wrapInitialAccumulator = args.length === 0;
			wrappedFn = function(acc, item, index) {
				if (wrapInitialAccumulator) {
					wrapInitialAccumulator = false;
					acc = wrap(acc);
				}
				return fn.call(this, acc, wrap(item), index, self);
			};
		} else if (fn.length > 3) wrappedFn = function(acc, item, index) {
			return fn.call(this, acc, item, index, self);
		};
	}
	const result = arr[method](wrappedFn, ...args);
	return wrapInitialAccumulator ? getWrapper(self)(result) : result;
}
function searchProxy(self, method, args) {
	const arr = /* @__PURE__ */ toRaw(self);
	track(arr, "iterate", ARRAY_ITERATE_KEY);
	const res = arr[method](...args);
	if ((res === -1 || res === false) && /* @__PURE__ */ isProxy(args[0])) {
		args[0] = /* @__PURE__ */ toRaw(args[0]);
		return arr[method](...args);
	}
	return res;
}
function noTracking(self, method, args = []) {
	pauseTracking();
	startBatch();
	const res = (/* @__PURE__ */ toRaw(self))[method].apply(self, args);
	endBatch();
	resetTracking();
	return res;
}
var isNonTrackableKeys = /* @__PURE__ */ makeMap(`__proto__,__v_isRef,__isVue`);
var builtInSymbols = /* @__PURE__ */ new Set(/* @__PURE__ */ Object.getOwnPropertyNames(Symbol).filter((key) => key !== "arguments" && key !== "caller").map((key) => Symbol[key]).filter(isSymbol$1));
function hasOwnProperty$11(key) {
	if (!isSymbol$1(key)) key = String(key);
	const obj = /* @__PURE__ */ toRaw(this);
	track(obj, "has", key);
	return obj.hasOwnProperty(key);
}
var BaseReactiveHandler = class {
	constructor(_isReadonly = false, _isShallow = false) {
		this._isReadonly = _isReadonly;
		this._isShallow = _isShallow;
	}
	get(target, key, receiver) {
		if (key === "__v_skip") return target["__v_skip"];
		const isReadonly2 = this._isReadonly, isShallow2 = this._isShallow;
		if (key === "__v_isReactive") return !isReadonly2;
		else if (key === "__v_isReadonly") return isReadonly2;
		else if (key === "__v_isShallow") return isShallow2;
		else if (key === "__v_raw") {
			if (receiver === (isReadonly2 ? isShallow2 ? shallowReadonlyMap : readonlyMap : isShallow2 ? shallowReactiveMap : reactiveMap).get(target) || Object.getPrototypeOf(target) === Object.getPrototypeOf(receiver)) return target;
			return;
		}
		const targetIsArray = isArray$1(target);
		if (!isReadonly2) {
			let fn;
			if (targetIsArray && (fn = arrayInstrumentations[key])) return fn;
			if (key === "hasOwnProperty") return hasOwnProperty$11;
		}
		const res = Reflect.get(target, key, /* @__PURE__ */ isRef(target) ? target : receiver);
		if (isSymbol$1(key) ? builtInSymbols.has(key) : isNonTrackableKeys(key)) return res;
		if (!isReadonly2) track(target, "get", key);
		if (isShallow2) return res;
		if (/* @__PURE__ */ isRef(res)) {
			const value = targetIsArray && isIntegerKey(key) ? res : res.value;
			return isReadonly2 && isObject$2(value) ? /* @__PURE__ */ readonly(value) : value;
		}
		if (isObject$2(res)) return isReadonly2 ? /* @__PURE__ */ readonly(res) : /* @__PURE__ */ reactive(res);
		return res;
	}
};
var MutableReactiveHandler = class extends BaseReactiveHandler {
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
				if (isOldValueReadonly) return true;
				else {
					oldValue.value = value;
					return true;
				}
			}
		}
		const hadKey = isArrayWithIntegerKey ? Number(key) < target.length : hasOwn(target, key);
		const result = Reflect.set(target, key, value, /* @__PURE__ */ isRef(target) ? target : receiver);
		if (target === /* @__PURE__ */ toRaw(receiver) && result) {
			if (!hadKey) trigger(target, "add", key, value);
			else if (hasChanged(value, oldValue)) trigger(target, "set", key, value, oldValue);
		}
		return result;
	}
	deleteProperty(target, key) {
		const hadKey = hasOwn(target, key);
		const oldValue = target[key];
		const result = Reflect.deleteProperty(target, key);
		if (result && hadKey) trigger(target, "delete", key, void 0, oldValue);
		return result;
	}
	has(target, key) {
		const result = Reflect.has(target, key);
		if (!isSymbol$1(key) || !builtInSymbols.has(key)) track(target, "has", key);
		return result;
	}
	ownKeys(target) {
		track(target, "iterate", isArray$1(target) ? "length" : ITERATE_KEY);
		return Reflect.ownKeys(target);
	}
};
var ReadonlyReactiveHandler = class extends BaseReactiveHandler {
	constructor(isShallow2 = false) {
		super(true, isShallow2);
	}
	set(target, key) {
		return true;
	}
	deleteProperty(target, key) {
		return true;
	}
};
var mutableHandlers = /* @__PURE__ */ new MutableReactiveHandler();
var readonlyHandlers = /* @__PURE__ */ new ReadonlyReactiveHandler();
var shallowReactiveHandlers = /* @__PURE__ */ new MutableReactiveHandler(true);
var shallowReadonlyHandlers = /* @__PURE__ */ new ReadonlyReactiveHandler(true);
var toShallow = (value) => value;
var getProto = (v) => Reflect.getPrototypeOf(v);
function createIterableMethod(method, isReadonly2, isShallow2) {
	return function(...args) {
		const target = this["__v_raw"];
		const rawTarget = /* @__PURE__ */ toRaw(target);
		const targetIsMap = isMap(rawTarget);
		const isPair = method === "entries" || method === Symbol.iterator && targetIsMap;
		const isKeyOnly = method === "keys" && targetIsMap;
		const innerIterator = target[method](...args);
		const wrap = isShallow2 ? toShallow : isReadonly2 ? toReadonly : toReactive;
		!isReadonly2 && track(rawTarget, "iterate", isKeyOnly ? MAP_KEY_ITERATE_KEY : ITERATE_KEY);
		return extend(Object.create(innerIterator), { next() {
			const { value, done } = innerIterator.next();
			return done ? {
				value,
				done
			} : {
				value: isPair ? [wrap(value[0]), wrap(value[1])] : wrap(value),
				done
			};
		} });
	};
}
function createReadonlyMethod(type) {
	return function(...args) {
		return type === "delete" ? false : type === "clear" ? void 0 : this;
	};
}
function createInstrumentations(readonly, shallow) {
	const instrumentations = {
		get(key) {
			const target = this["__v_raw"];
			const rawTarget = /* @__PURE__ */ toRaw(target);
			const rawKey = /* @__PURE__ */ toRaw(key);
			if (!readonly) {
				if (hasChanged(key, rawKey)) track(rawTarget, "get", key);
				track(rawTarget, "get", rawKey);
			}
			const { has } = getProto(rawTarget);
			const wrap = shallow ? toShallow : readonly ? toReadonly : toReactive;
			if (has.call(rawTarget, key)) return wrap(target.get(key));
			else if (has.call(rawTarget, rawKey)) return wrap(target.get(rawKey));
			else if (target !== rawTarget) target.get(key);
		},
		get size() {
			const target = this["__v_raw"];
			!readonly && track(/* @__PURE__ */ toRaw(target), "iterate", ITERATE_KEY);
			return target.size;
		},
		has(key) {
			const target = this["__v_raw"];
			const rawTarget = /* @__PURE__ */ toRaw(target);
			const rawKey = /* @__PURE__ */ toRaw(key);
			if (!readonly) {
				if (hasChanged(key, rawKey)) track(rawTarget, "has", key);
				track(rawTarget, "has", rawKey);
			}
			return key === rawKey ? target.has(key) : target.has(key) || target.has(rawKey);
		},
		forEach(callback, thisArg) {
			const observed = this;
			const target = observed["__v_raw"];
			const rawTarget = /* @__PURE__ */ toRaw(target);
			const wrap = shallow ? toShallow : readonly ? toReadonly : toReactive;
			!readonly && track(rawTarget, "iterate", ITERATE_KEY);
			return target.forEach((value, key) => {
				return callback.call(thisArg, wrap(value), wrap(key), observed);
			});
		}
	};
	extend(instrumentations, readonly ? {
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
			if (!(proto.has.call(target, valueToAdd) || hasChanged(value, valueToAdd) && proto.has.call(target, value) || hasChanged(rawValue, valueToAdd) && proto.has.call(target, rawValue))) {
				target.add(valueToAdd);
				trigger(target, "add", valueToAdd, valueToAdd);
			}
			return this;
		},
		set(key, value) {
			if (!shallow && !/* @__PURE__ */ isShallow(value) && !/* @__PURE__ */ isReadonly(value)) value = /* @__PURE__ */ toRaw(value);
			const target = /* @__PURE__ */ toRaw(this);
			const { has, get } = getProto(target);
			let hadKey = has.call(target, key);
			if (!hadKey) {
				key = /* @__PURE__ */ toRaw(key);
				hadKey = has.call(target, key);
			}
			const oldValue = get.call(target, key);
			target.set(key, value);
			if (!hadKey) trigger(target, "add", key, value);
			else if (hasChanged(value, oldValue)) trigger(target, "set", key, value, oldValue);
			return this;
		},
		delete(key) {
			const target = /* @__PURE__ */ toRaw(this);
			const { has, get } = getProto(target);
			let hadKey = has.call(target, key);
			if (!hadKey) {
				key = /* @__PURE__ */ toRaw(key);
				hadKey = has.call(target, key);
			}
			const oldValue = get ? get.call(target, key) : void 0;
			const result = target.delete(key);
			if (hadKey) trigger(target, "delete", key, void 0, oldValue);
			return result;
		},
		clear() {
			const target = /* @__PURE__ */ toRaw(this);
			const hadItems = target.size !== 0;
			const oldTarget = void 0;
			const result = target.clear();
			if (hadItems) trigger(target, "clear", void 0, void 0, oldTarget);
			return result;
		}
	});
	[
		"keys",
		"values",
		"entries",
		Symbol.iterator
	].forEach((method) => {
		instrumentations[method] = createIterableMethod(method, readonly, shallow);
	});
	return instrumentations;
}
function createInstrumentationGetter(isReadonly2, shallow) {
	const instrumentations = createInstrumentations(isReadonly2, shallow);
	return (target, key, receiver) => {
		if (key === "__v_isReactive") return !isReadonly2;
		else if (key === "__v_isReadonly") return isReadonly2;
		else if (key === "__v_isShallow") return shallow;
		else if (key === "__v_raw") return target;
		return Reflect.get(hasOwn(instrumentations, key) && key in target ? instrumentations : target, key, receiver);
	};
}
var mutableCollectionHandlers = { get: /* @__PURE__ */ createInstrumentationGetter(false, false) };
var shallowCollectionHandlers = { get: /* @__PURE__ */ createInstrumentationGetter(false, true) };
var readonlyCollectionHandlers = { get: /* @__PURE__ */ createInstrumentationGetter(true, false) };
var shallowReadonlyCollectionHandlers = { get: /* @__PURE__ */ createInstrumentationGetter(true, true) };
var reactiveMap = /* @__PURE__ */ new WeakMap();
var shallowReactiveMap = /* @__PURE__ */ new WeakMap();
var readonlyMap = /* @__PURE__ */ new WeakMap();
var shallowReadonlyMap = /* @__PURE__ */ new WeakMap();
function targetTypeMap(rawType) {
	switch (rawType) {
		case "Object":
		case "Array": return 1;
		case "Map":
		case "Set":
		case "WeakMap":
		case "WeakSet": return 2;
		default: return 0;
	}
}
// @__NO_SIDE_EFFECTS__
function reactive(target) {
	if (/* @__PURE__ */ isReadonly(target)) return target;
	return createReactiveObject(target, false, mutableHandlers, mutableCollectionHandlers, reactiveMap);
}
// @__NO_SIDE_EFFECTS__
function shallowReactive(target) {
	return createReactiveObject(target, false, shallowReactiveHandlers, shallowCollectionHandlers, shallowReactiveMap);
}
// @__NO_SIDE_EFFECTS__
function readonly(target) {
	return createReactiveObject(target, true, readonlyHandlers, readonlyCollectionHandlers, readonlyMap);
}
// @__NO_SIDE_EFFECTS__
function shallowReadonly(target) {
	return createReactiveObject(target, true, shallowReadonlyHandlers, shallowReadonlyCollectionHandlers, shallowReadonlyMap);
}
function createReactiveObject(target, isReadonly2, baseHandlers, collectionHandlers, proxyMap) {
	if (!isObject$2(target)) return target;
	if (target["__v_raw"] && !(isReadonly2 && target["__v_isReactive"])) return target;
	if (target["__v_skip"] || !Object.isExtensible(target)) return target;
	const existingProxy = proxyMap.get(target);
	if (existingProxy) return existingProxy;
	const targetType = targetTypeMap(toRawType(target));
	if (targetType === 0) return target;
	const proxy = new Proxy(target, targetType === 2 ? collectionHandlers : baseHandlers);
	proxyMap.set(target, proxy);
	return proxy;
}
// @__NO_SIDE_EFFECTS__
function isReactive(value) {
	if (/* @__PURE__ */ isReadonly(value)) return /* @__PURE__ */ isReactive(value["__v_raw"]);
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
	if (!hasOwn(value, "__v_skip") && Object.isExtensible(value)) def(value, "__v_skip", true);
	return value;
}
var toReactive = (value) => isObject$2(value) ? /* @__PURE__ */ reactive(value) : value;
var toReadonly = (value) => isObject$2(value) ? /* @__PURE__ */ readonly(value) : value;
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
	if (/* @__PURE__ */ isRef(rawValue)) return rawValue;
	return new RefImpl(rawValue, shallow);
}
var RefImpl = class {
	constructor(value, isShallow2) {
		this.dep = new Dep();
		this["__v_isRef"] = true;
		this["__v_isShallow"] = false;
		this._rawValue = isShallow2 ? value : /* @__PURE__ */ toRaw(value);
		this._value = isShallow2 ? value : toReactive(value);
		this["__v_isShallow"] = isShallow2;
	}
	get value() {
		this.dep.track();
		return this._value;
	}
	set value(newValue) {
		const oldValue = this._rawValue;
		const useDirectValue = this["__v_isShallow"] || /* @__PURE__ */ isShallow(newValue) || /* @__PURE__ */ isReadonly(newValue);
		newValue = useDirectValue ? newValue : /* @__PURE__ */ toRaw(newValue);
		if (hasChanged(newValue, oldValue)) {
			this._rawValue = newValue;
			this._value = useDirectValue ? newValue : toReactive(newValue);
			this.dep.trigger();
		}
	}
};
function unref(ref2) {
	return /* @__PURE__ */ isRef(ref2) ? ref2.value : ref2;
}
function toValue(source) {
	return isFunction$1(source) ? source() : unref(source);
}
var shallowUnwrapHandlers = {
	get: (target, key, receiver) => key === "__v_raw" ? target : unref(Reflect.get(target, key, receiver)),
	set: (target, key, value, receiver) => {
		const oldValue = target[key];
		if (/* @__PURE__ */ isRef(oldValue) && !/* @__PURE__ */ isRef(value)) {
			oldValue.value = value;
			return true;
		} else return Reflect.set(target, key, value, receiver);
	}
};
function proxyRefs(objectWithRefs) {
	return /* @__PURE__ */ isReactive(objectWithRefs) ? objectWithRefs : new Proxy(objectWithRefs, shallowUnwrapHandlers);
}
// @__NO_SIDE_EFFECTS__
function toRefs(object) {
	const ret = isArray$1(object) ? new Array(object.length) : {};
	for (const key in object) ret[key] = propertyToRef(object, key);
	return ret;
}
var ObjectRefImpl = class {
	constructor(_object, key, _defaultValue) {
		this._object = _object;
		this._defaultValue = _defaultValue;
		this["__v_isRef"] = true;
		this._value = void 0;
		this._key = isSymbol$1(key) ? key : String(key);
		this._raw = /* @__PURE__ */ toRaw(_object);
		let shallow = true;
		let obj = _object;
		if (!isArray$1(_object) || isSymbol$1(this._key) || !isIntegerKey(this._key)) do
			shallow = !/* @__PURE__ */ isProxy(obj) || /* @__PURE__ */ isShallow(obj);
		while (shallow && (obj = obj["__v_raw"]));
		this._shallow = shallow;
	}
	get value() {
		let val = this._object[this._key];
		if (this._shallow) val = unref(val);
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
};
var GetterRefImpl = class {
	constructor(_getter) {
		this._getter = _getter;
		this["__v_isRef"] = true;
		this["__v_isReadonly"] = true;
		this._value = void 0;
	}
	get value() {
		return this._value = this._getter();
	}
};
// @__NO_SIDE_EFFECTS__
function toRef(source, key, defaultValue) {
	if (/* @__PURE__ */ isRef(source)) return source;
	else if (isFunction$1(source)) return new GetterRefImpl(source);
	else if (isObject$2(source) && arguments.length > 1) return propertyToRef(source, key, defaultValue);
	else return /* @__PURE__ */ ref(source);
}
function propertyToRef(source, key, defaultValue) {
	return new ObjectRefImpl(source, key, defaultValue);
}
var ComputedRefImpl = class {
	constructor(fn, setter, isSSR) {
		this.fn = fn;
		this.setter = setter;
		/**
		* @internal
		*/
		this._value = void 0;
		/**
		* @internal
		*/
		this.dep = new Dep(this);
		/**
		* @internal
		*/
		this.__v_isRef = true;
		/**
		* @internal
		*/
		this.deps = void 0;
		/**
		* @internal
		*/
		this.depsTail = void 0;
		/**
		* @internal
		*/
		this.flags = 16;
		/**
		* @internal
		*/
		this.globalVersion = globalVersion - 1;
		/**
		* @internal
		*/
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
		if (!(this.flags & 8) && activeSub !== this) {
			batch(this, true);
			return true;
		}
	}
	get value() {
		const link = this.dep.track();
		refreshComputed(this);
		if (link) link.version = this.dep.version;
		return this._value;
	}
	set value(newValue) {
		if (this.setter) this.setter(newValue);
	}
};
// @__NO_SIDE_EFFECTS__
function computed$1(getterOrOptions, debugOptions, isSSR = false) {
	let getter;
	let setter;
	if (isFunction$1(getterOrOptions)) getter = getterOrOptions;
	else {
		getter = getterOrOptions.get;
		setter = getterOrOptions.set;
	}
	return new ComputedRefImpl(getter, setter, isSSR);
}
var INITIAL_WATCHER_VALUE = {};
var cleanupMap = /* @__PURE__ */ new WeakMap();
var activeWatcher = void 0;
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
		if (/* @__PURE__ */ isShallow(source2) || deep === false || deep === 0) return traverse(source2, 1);
		return traverse(source2);
	};
	let effect;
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
			if (/* @__PURE__ */ isRef(s)) return s.value;
			else if (/* @__PURE__ */ isReactive(s)) return reactiveGetter(s);
			else if (isFunction$1(s)) return call ? call(s, 2) : s();
		});
	} else if (isFunction$1(source)) {
		if (cb) getter = call ? () => call(source, 2) : source;
		else getter = () => {
			if (cleanup) {
				pauseTracking();
				try {
					cleanup();
				} finally {
					resetTracking();
				}
			}
			const currentEffect = activeWatcher;
			activeWatcher = effect;
			try {
				return call ? call(source, 3, [boundCleanup]) : source(boundCleanup);
			} finally {
				activeWatcher = currentEffect;
			}
		};
	} else getter = NOOP;
	if (cb && deep) {
		const baseGetter = getter;
		const depth = deep === true ? 1e400 : deep;
		getter = () => traverse(baseGetter(), isMultiSource ? depth + 1 : depth);
	}
	const scope = getCurrentScope();
	const watchHandle = () => {
		effect.stop();
		if (scope && scope.active) remove(scope.effects, effect);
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
		if (onceCallbackInvoked || !(effect.flags & 1) || !effect.dirty && !immediateFirstRun) return;
		if (cb) {
			const newValue = effect.run();
			if (immediateFirstRun || deep || forceTrigger || (isMultiSource ? newValue.some((v, i) => hasChanged(v, oldValue[i])) : hasChanged(newValue, oldValue))) {
				const currentWatcher = activeWatcher;
				pauseTracking();
				try {
					if (cleanup) cleanup();
					activeWatcher = effect;
					const args = [
						newValue,
						oldValue === INITIAL_WATCHER_VALUE ? void 0 : isMultiSource && oldValue[0] === INITIAL_WATCHER_VALUE ? [] : oldValue,
						boundCleanup
					];
					oldValue = newValue;
					call ? call(cb, 3, args) : cb(...args);
				} finally {
					activeWatcher = currentWatcher;
					resetTracking();
				}
			}
		} else effect.run();
	};
	if (augmentJob) augmentJob(job);
	effect = new ReactiveEffect(getter);
	effect.scheduler = scheduler ? () => scheduler(job, false) : job;
	boundCleanup = (fn) => onWatcherCleanup(fn, false, effect);
	cleanup = effect.onStop = () => {
		const cleanups = cleanupMap.get(effect);
		if (cleanups) {
			if (call) call(cleanups, 4);
			else for (const cleanup2 of cleanups) cleanup2();
			cleanupMap.delete(effect);
		}
	};
	if (onStop) effect.onStop = () => {
		cleanup();
		onStop();
	};
	if (cb) {
		if (immediate) job(true);
		else oldValue = effect.run();
	} else if (scheduler) scheduler(job.bind(null, true), true);
	else effect.run();
	watchHandle.pause = effect.pause.bind(effect);
	watchHandle.resume = effect.resume.bind(effect);
	watchHandle.stop = watchHandle;
	return watchHandle;
}
function traverse(value, depth = 1e400, seen) {
	if (depth <= 0 || !isObject$2(value) || value["__v_skip"]) return value;
	seen = seen || /* @__PURE__ */ new Map();
	if ((seen.get(value) || 0) >= depth) return value;
	seen.set(value, depth);
	depth--;
	if (/* @__PURE__ */ isRef(value)) traverse(value.value, depth, seen);
	else if (isArray$1(value)) {
		if (/* @__PURE__ */ isReactive(value) && !/* @__PURE__ */ isReadonly(value) && !/* @__PURE__ */ isShallow(value)) {
			const raw = /* @__PURE__ */ toRaw(value);
			track(raw, "iterate", ARRAY_ITERATE_KEY);
			for (let i = 0; i < raw.length; i++) {
				const item = raw[i];
				traverse(/* @__PURE__ */ isRef(item) ? item : toReactive(item), depth, seen);
			}
		} else for (let i = 0; i < value.length; i++) traverse(value[i], depth, seen);
	} else if (isSet(value) || isMap(value)) value.forEach((v) => {
		traverse(v, depth, seen);
	});
	else if (isPlainObject$1(value)) {
		for (const key in value) traverse(value[key], depth, seen);
		const raw = /* @__PURE__ */ toRaw(value);
		for (const key of Object.getOwnPropertySymbols(raw)) if (Object.prototype.propertyIsEnumerable.call(raw, key)) traverse(value[key], depth, seen);
	}
	return value;
}
// node_modules/@vue/runtime-core/dist/runtime-core.esm-bundler.js
/**
* @vue/runtime-core v3.5.48
* (c) 2018-present Yuxi (Evan) You and Vue contributors
* @license MIT
**/
function callWithErrorHandling(fn, instance, type, args) {
	try {
		return args ? fn(...args) : fn();
	} catch (err) {
		handleError(err, instance, type);
	}
}
function callWithAsyncErrorHandling(fn, instance, type, args) {
	if (isFunction$1(fn)) {
		const res = callWithErrorHandling(fn, instance, type, args);
		if (res && isPromise(res)) res.catch((err) => {
			handleError(err, instance, type, void 0, true);
		});
		return res;
	}
	if (isArray$1(fn)) {
		const values = [];
		for (let i = 0; i < fn.length; i++) values.push(callWithAsyncErrorHandling(fn[i], instance, type, args));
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
			if (errorCapturedHooks && !cur.isUnmounted && (!isAsyncError || cur.scope.active)) {
				for (let i = 0; i < errorCapturedHooks.length; i++) if (errorCapturedHooks[i](err, exposedInstance, errorInfo) === false) return;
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
	if (throwInProd) throw err;
	else console.error(err);
}
var queue = [];
var flushIndex = -1;
var pendingPostFlushCbs = [];
var activePostFlushCbs = null;
var postFlushIndex = 0;
var resolvedPromise = /* @__PURE__ */ Promise.resolve();
var currentFlushPromise = null;
function nextTick(fn) {
	const p = currentFlushPromise || resolvedPromise;
	return fn ? p.then(this ? fn.bind(this) : fn) : p;
}
function findInsertionIndex(id) {
	let start = flushIndex + 1;
	let end = queue.length;
	while (start < end) {
		const middle = start + end >>> 1;
		const middleJob = queue[middle];
		const middleJobId = getId(middleJob);
		if (middleJobId < id || middleJobId === id && middleJob.flags & 2) start = middle + 1;
		else end = middle;
	}
	return start;
}
function queueJob(job) {
	if (!(job.flags & 1)) {
		const jobId = getId(job);
		const lastJob = queue[queue.length - 1];
		if (!lastJob || !(job.flags & 2) && jobId >= getId(lastJob)) queue.push(job);
		else queue.splice(findInsertionIndex(jobId), 0, job);
		job.flags |= 1;
		queueFlush();
	}
}
function queueFlush() {
	if (!currentFlushPromise) currentFlushPromise = resolvedPromise.then(flushJobs);
}
function queuePostFlushCb(cb) {
	if (!isArray$1(cb)) {
		if (activePostFlushCbs && cb.id === -1) activePostFlushCbs.splice(postFlushIndex + 1, 0, cb);
		else if (!(cb.flags & 1)) {
			pendingPostFlushCbs.push(cb);
			cb.flags |= 1;
		}
	} else for (let i = 0; i < cb.length; i++) pendingPostFlushCbs.push(cb[i]);
	queueFlush();
}
function flushPreFlushCbs(instance, minUid, seen, i = flushIndex + 1) {
	for (; i < queue.length; i++) {
		const cb = queue[i];
		if (cb && cb.flags & 2) {
			if (instance && cb.id !== instance.uid || minUid !== void 0 && !(cb.id >= minUid)) continue;
			queue.splice(i, 1);
			i = instance ? i - 1 : flushIndex;
			if (cb.flags & 4) cb.flags &= -2;
			cb();
			if (!(cb.flags & 4)) cb.flags &= -2;
		}
	}
}
function flushPostFlushCbs(seen, skip, minUid = 0) {
	if (pendingPostFlushCbs.length) {
		let cbs = pendingPostFlushCbs;
		let kept = 0;
		if (skip) {
			cbs = [];
			for (let i = 0; i < pendingPostFlushCbs.length; i++) {
				const cb = pendingPostFlushCbs[i];
				if (cb.i !== void 0 ? !cb.i || cb.i.uid < minUid : skip.has(cb)) pendingPostFlushCbs[kept++] = cb;
				else cbs.push(cb);
			}
		}
		const deduped = [...new Set(cbs)].sort((a, b) => getId(a) - getId(b));
		pendingPostFlushCbs.length = kept;
		if (activePostFlushCbs) {
			for (let i = 0; i < deduped.length; i++) activePostFlushCbs.push(deduped[i]);
			return;
		}
		activePostFlushCbs = deduped;
		for (postFlushIndex = 0; postFlushIndex < activePostFlushCbs.length; postFlushIndex++) {
			const cb = activePostFlushCbs[postFlushIndex];
			if (cb.flags & 4) cb.flags &= -2;
			if (!(cb.flags & 8)) cb();
			cb.flags &= -2;
		}
		activePostFlushCbs = null;
		postFlushIndex = 0;
	}
}
var isFlushing = false;
function flushOnAppMount(fn, minUid) {
	if (isFlushing) {
		fn();
		return;
	}
	const queued = minUid === void 0 ? void 0 : new Set(pendingPostFlushCbs);
	fn();
	isFlushing = true;
	try {
		flushPreFlushCbs(void 0, minUid);
		flushPostFlushCbs(void 0, queued, minUid);
	} finally {
		isFlushing = false;
	}
}
var getId = (job) => job.id == null ? job.flags & 2 ? -1 : 1e400 : job.id;
function flushJobs(seen) {
	try {
		for (flushIndex = 0; flushIndex < queue.length; flushIndex++) {
			const job = queue[flushIndex];
			if (job && !(job.flags & 8)) {
				if (job.flags & 4) job.flags &= -2;
				callWithErrorHandling(job, job.i, job.i ? 15 : 14);
				if (!(job.flags & 4)) job.flags &= -2;
			}
		}
	} finally {
		for (; flushIndex < queue.length; flushIndex++) {
			const job = queue[flushIndex];
			if (job) job.flags &= -2;
		}
		flushIndex = -1;
		queue.length = 0;
		flushPostFlushCbs(seen);
		currentFlushPromise = null;
		if (queue.length || pendingPostFlushCbs.length) flushJobs(seen);
	}
}
var currentRenderingInstance = null;
var currentScopeId = null;
function setCurrentRenderingInstance(instance) {
	const prev = currentRenderingInstance;
	currentRenderingInstance = instance;
	currentScopeId = instance && instance.type.__scopeId || null;
	return prev;
}
function withCtx(fn, ctx = currentRenderingInstance, isNonScopedSlot) {
	if (!ctx) return fn;
	if (fn._n) return fn;
	const renderFnWithContext = (...args) => {
		if (renderFnWithContext._d) setBlockTracking(-1);
		const prevInstance = setCurrentRenderingInstance(ctx);
		const prevStackSize = blockStack.length;
		let res;
		try {
			res = fn(...args);
		} finally {
			for (let i = blockStack.length; i > prevStackSize; i--) closeBlock();
			setCurrentRenderingInstance(prevInstance);
			if (renderFnWithContext._d) setBlockTracking(1);
		}
		return res;
	};
	renderFnWithContext._n = true;
	renderFnWithContext._c = true;
	renderFnWithContext._d = true;
	return renderFnWithContext;
}
function withDirectives(vnode, directives) {
	if (currentRenderingInstance === null) return vnode;
	const instance = getComponentPublicInstance(currentRenderingInstance);
	const bindings = vnode.dirs || (vnode.dirs = []);
	for (let i = 0; i < directives.length; i++) {
		const directive = directives[i];
		let dir = directive[0];
		const value = directive[1];
		const arg = directive[2];
		const modifiers = directive[3] === void 0 ? EMPTY_OBJ : directive[3];
		if (dir) {
			if (isFunction$1(dir)) dir = {
				mounted: dir,
				updated: dir
			};
			if (dir.deep) traverse(value);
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
	if (name === "beforeMount") vnode._mount = vnode;
	else if (name === "beforeUpdate") {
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
		if (oldBindings) binding.oldValue = oldBindings[i].value;
		else if (name === "mounted" && binding.oldValue !== void 0) binding = extend({}, binding, { oldValue: void 0 });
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
		if (parentProvides === provides) provides = currentInstance.provides = Object.create(parentProvides);
		provides[key] = value;
	}
}
function inject(key, defaultValue, treatDefaultAsFactory = false) {
	const instance = getCurrentInstance();
	if (instance || currentApp) {
		let provides = currentApp ? currentApp._context.provides : instance ? instance.parent == null || instance.ce ? instance.vnode.appContext && instance.vnode.appContext.provides : instance.parent.provides : void 0;
		if (provides && key in provides) return provides[key];
		else if (arguments.length > 1) return treatDefaultAsFactory && isFunction$1(defaultValue) ? defaultValue.call(instance && instance.proxy) : defaultValue;
	}
}
var ssrContextKey = /* @__PURE__ */ Symbol.for("v-scx");
var useSSRContext = () => {
	return inject(ssrContextKey);
};
function watchEffect(effect, options) {
	return doWatch(effect, null, options);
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
			const watchStopHandle = () => {};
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
			ownerScope.run(() => onScopeDispose(() => Promise.resolve().then(() => {
				instance = null;
				if (watcherJob) watcherJob.i = null;
			})));
			baseWatchOptions.onStop = () => ownerScope.stop();
		} else instance = null;
	}
	baseWatchOptions.call = (fn, type, args) => callWithAsyncErrorHandling(fn, instance, type, args);
	let isPre = false;
	if (flush === "post") baseWatchOptions.scheduler = (job) => {
		job.i = instance;
		queuePostRenderEffect(job, instance && instance.suspense);
	};
	else if (flush !== "sync") {
		isPre = true;
		baseWatchOptions.scheduler = (job, isFirstRun) => {
			if (isFirstRun) job();
			else queueJob(job);
		};
	}
	baseWatchOptions.augmentJob = (job) => {
		watcherJob = job;
		if (cb) job.flags |= 4;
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
		if (ssrCleanup) ssrCleanup.push(watchHandle);
		else if (runsImmediately) watchHandle();
	}
	return watchHandle;
}
function instanceWatch(source, value, options) {
	const publicThis = this.proxy;
	const getter = isString(source) ? source.includes(".") ? createPathGetter(publicThis, source) : () => publicThis[source] : source.bind(publicThis, publicThis);
	let cb;
	if (isFunction$1(value)) cb = value;
	else {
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
		for (let i = 0; i < segments.length && cur; i++) cur = cur[segments[i]];
		return cur;
	};
}
var pendingMounts = /* @__PURE__ */ new WeakMap();
var TeleportEndKey = /* @__PURE__ */ Symbol("_vte");
var isTeleport = (type) => type.__isTeleport;
var isTeleportDisabled = (props) => props && (props.disabled || props.disabled === "");
var isTeleportDeferred = (props) => props && (props.defer || props.defer === "");
var isTargetSVG = (target) => typeof SVGElement !== "undefined" && target instanceof SVGElement;
var isTargetMathML = (target) => typeof MathMLElement === "function" && target instanceof MathMLElement;
var resolveTarget = (props, select) => {
	const targetSelector = props && props.to;
	if (isString(targetSelector)) {
		if (!select) return null;
		else return select(targetSelector);
	} else return targetSelector;
};
function moveTeleport(vnode, container, parentAnchor, { o: { insert }, m: move }, moveType = 2) {
	if (moveType === 0) {
		if (vnode.targetStart) insert(vnode.targetStart, container, parentAnchor);
		insert(vnode.targetAnchor, container, parentAnchor);
		parentAnchor = vnode.targetAnchor;
	}
	const { el, anchor, shapeFlag, children, props } = vnode;
	const isReorder = moveType === 2;
	if (isReorder) insert(el, container, parentAnchor);
	if (!pendingMounts.has(vnode) && (!isReorder || isTeleportDisabled(props))) {
		if (shapeFlag & 16) for (let i = 0; i < children.length; i++) move(children[i], container, parentAnchor, 2);
	}
	if (isReorder) insert(anchor, container, parentAnchor);
}
function hydrateTeleport(node, vnode, parentComponent, parentSuspense, slotScopeIds, optimized, { o: { nextSibling, parentNode, querySelector, insert, createText } }, hydrateChildren) {
	function hydrateAnchor(target2, targetNode) {
		let targetAnchor = targetNode;
		while (targetAnchor) {
			if (targetAnchor && targetAnchor.nodeType === 8) {
				if (targetAnchor.data === "teleport start anchor") vnode.targetStart = targetAnchor;
				else if (targetAnchor.data === "teleport anchor") {
					vnode.targetAnchor = targetAnchor;
					target2._lpa = vnode.targetAnchor && nextSibling(vnode.targetAnchor);
					break;
				}
			}
			targetAnchor = nextSibling(targetAnchor);
		}
	}
	function hydrateDisabledTeleport(node2, vnode2) {
		vnode2.anchor = hydrateChildren(nextSibling(node2), vnode2, parentNode(node2), parentComponent, parentSuspense, slotScopeIds, optimized);
	}
	const target = vnode.target = resolveTarget(vnode.props, querySelector);
	const disabled = isTeleportDisabled(vnode.props);
	if (target) {
		const targetNode = target._lpa || target.firstChild;
		if (vnode.shapeFlag & 16) {
			if (disabled) {
				hydrateAnchor(target, targetNode);
				hydrateDisabledTeleport(node, vnode);
				if (!vnode.targetAnchor) prepareAnchor(target, vnode, createText, insert, parentNode(node) === target ? node : null);
			} else {
				vnode.anchor = nextSibling(node);
				hydrateAnchor(target, targetNode);
				const hasSSRAnchor = !!vnode.targetAnchor;
				if (!hasSSRAnchor) prepareAnchor(target, vnode, createText, insert);
				hydrateChildren(hasSSRAnchor ? targetNode && nextSibling(targetNode) : null, vnode, target, parentComponent, parentSuspense, slotScopeIds, optimized, vnode.targetAnchor);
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
var Teleport = {
	name: "Teleport",
	__isTeleport: true,
	process(n1, n2, container, anchor, parentComponent, parentSuspense, namespace, slotScopeIds, optimized, internals) {
		const { mc: mountChildren, pc: patchChildren, pbc: patchBlockChildren, o: { insert, querySelector, createText, createComment, parentNode } } = internals;
		const disabled = isTeleportDisabled(n2.props);
		let { dynamicChildren } = n2;
		const mount = (vnode, container2, anchor2) => {
			if (vnode.shapeFlag & 16) mountChildren(vnode.children, container2, anchor2, parentComponent, parentSuspense, namespace, slotScopeIds, optimized);
		};
		const mountToTarget = (vnode = n2) => {
			const disabled2 = isTeleportDisabled(vnode.props);
			const target = vnode.target = resolveTarget(vnode.props, querySelector);
			const targetAnchor = prepareAnchor(target, vnode, createText, insert);
			if (target) {
				if (namespace !== "svg" && isTargetSVG(target)) namespace = "svg";
				else if (namespace !== "mathml" && isTargetMathML(target)) namespace = "mathml";
				if (parentComponent && parentComponent.isCE) (parentComponent.ce._teleportTargets || (parentComponent.ce._teleportTargets = /* @__PURE__ */ new Set())).add(target);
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
			if (namespace === "svg" || isTargetSVG(target)) namespace = "svg";
			else if (namespace === "mathml" || isTargetMathML(target)) namespace = "mathml";
			if (dynamicChildren) {
				patchBlockChildren(n1.dynamicChildren, dynamicChildren, currentContainer, parentComponent, parentSuspense, namespace, slotScopeIds);
				traverseStaticChildren(n1, n2, true);
			} else if (!optimized) patchChildren(n1, n2, currentContainer, currentAnchor, parentComponent, parentSuspense, namespace, slotScopeIds, false);
			if (disabled) {
				if (!wasDisabled) moveTeleport(n2, container, mainAnchor, internals, 1);
				else if (n2.props && n1.props && n2.props.to !== n1.props.to) n2.props.to = n1.props.to;
			} else if ((n2.props && n2.props.to) !== (n1.props && n1.props.to)) {
				const nextTarget = resolveTarget(n2.props, querySelector);
				if (nextTarget) {
					n2.target = nextTarget;
					moveTeleport(n2, nextTarget, null, internals, 0);
				}
			} else if (wasDisabled) moveTeleport(n2, target, targetAnchor, internals, 1);
			updateCssVars(n2, disabled);
		}
	},
	remove(vnode, parentComponent, parentSuspense, { um: unmount, o: { remove: hostRemove } }, doRemove) {
		const { shapeFlag, children, anchor, targetStart, targetAnchor, target, props } = vnode;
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
		if (!pendingMount && (disabled || target) && shapeFlag & 16) for (let i = 0; i < children.length; i++) {
			const child = children[i];
			unmount(child, parentComponent, parentSuspense, shouldRemove, !!child.dynamicChildren);
		}
	},
	move: moveTeleport,
	hydrate: hydrateTeleport
};
function updateCssVars(vnode, isDisabled) {
	const ctx = vnode.ctx;
	if (ctx && ctx.ut) {
		if (isDisabled) ctx.ut(vnode.el, vnode.anchor);
		else ctx.ut(vnode.targetStart, vnode.targetAnchor);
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
var leaveCbKey = /* @__PURE__ */ Symbol("_leaveCb");
var enterCbKey = /* @__PURE__ */ Symbol("_enterCb");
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
var TransitionHookValidator = [Function, Array];
var BaseTransitionPropsValidators = {
	mode: String,
	appear: Boolean,
	persisted: Boolean,
	onBeforeEnter: TransitionHookValidator,
	onEnter: TransitionHookValidator,
	onAfterEnter: TransitionHookValidator,
	onEnterCancelled: TransitionHookValidator,
	onBeforeLeave: TransitionHookValidator,
	onLeave: TransitionHookValidator,
	onAfterLeave: TransitionHookValidator,
	onLeaveCancelled: TransitionHookValidator,
	onBeforeAppear: TransitionHookValidator,
	onAppear: TransitionHookValidator,
	onAfterAppear: TransitionHookValidator,
	onAppearCancelled: TransitionHookValidator
};
function findNonCommentChild(children) {
	let child = children[0];
	if (children.length > 1) {
		for (const c of children) if (c.type !== Comment) {
			child = c;
			break;
		}
	}
	return child;
}
var BaseTransition = {
	name: `BaseTransition`,
	props: BaseTransitionPropsValidators,
	setup(props, { slots }) {
		const instance = getCurrentInstance();
		const state = useTransitionState();
		return () => {
			const children = slots.default && getTransitionRawChildren(slots.default(), true);
			const child = children && children.length ? findNonCommentChild(children) : instance.subTree ? createCommentVNode() : void 0;
			if (!child) return;
			const rawProps = /* @__PURE__ */ toRaw(props);
			const { mode } = rawProps;
			if (state.isLeaving) return emptyPlaceholder(child);
			const innerChild = getInnerChild$1(child);
			if (!innerChild) return emptyPlaceholder(child);
			const enterHooks = resolveTransitionHooks(innerChild, rawProps, state, instance);
			if (innerChild.type !== Comment) setTransitionHooks(innerChild, enterHooks);
			let oldInnerChild = instance.subTree && getInnerChild$1(instance.subTree);
			if (oldInnerChild && oldInnerChild.type !== Comment && !isSameVNodeType(oldInnerChild, innerChild) && getTransitionRoot(instance.subTree)) {
				let leavingHooks = resolveTransitionHooks(oldInnerChild, rawProps, state, instance);
				setTransitionHooks(oldInnerChild, leavingHooks);
				if (mode === "out-in" && innerChild.type !== Comment) {
					state.isLeaving = true;
					leavingHooks.afterLeave = () => {
						state.isLeaving = false;
						if (!(instance.job.flags & 8)) {
							if (instance.effect.flags & 2) {
								const job = () => {
									if (!(instance.job.flags & 8)) instance.update();
								};
								job.i = instance;
								queueJob(job);
							} else instance.update();
						}
						delete leavingHooks.afterLeave;
						oldInnerChild = void 0;
					};
					return emptyPlaceholder(child);
				} else if (mode === "in-out" && innerChild.type !== Comment) leavingHooks.delayLeave = (el, earlyRemove, delayedLeave) => {
					const leavingVNodesCache = getLeavingNodesForType(state, oldInnerChild);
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
				else oldInnerChild = void 0;
			} else if (oldInnerChild) oldInnerChild = void 0;
			return child;
		};
	}
};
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
	const { appear, mode, persisted = false, onBeforeEnter, onEnter, onAfterEnter, onEnterCancelled, onBeforeLeave, onLeave, onAfterLeave, onLeaveCancelled, onBeforeAppear, onAppear, onAfterAppear, onAppearCancelled } = props;
	const key = String(vnode.key);
	const leavingVNodesCache = getLeavingNodesForType(state, vnode);
	const callHook = (hook, args) => {
		hook && callWithAsyncErrorHandling(hook, instance, 9, args);
	};
	const callAsyncHook = (hook, args) => {
		const done = args[1];
		callHook(hook, args);
		if (isArray$1(hook)) {
			if (hook.every((hook2) => hook2.length <= 1)) done();
		} else if (hook.length <= 1) done();
	};
	const hooks = {
		mode,
		persisted,
		beforeEnter(el) {
			let hook = onBeforeEnter;
			if (!state.isMounted) {
				if (appear) hook = onBeforeAppear || onBeforeEnter;
				else return;
			}
			if (el[leaveCbKey]) el[leaveCbKey](true);
			const leavingVNode = leavingVNodesCache[key];
			if (leavingVNode && isSameVNodeType(vnode, leavingVNode)) {
				let leavingCb = leavingVNode.el[leaveCbKey];
				if (!leavingCb) {
					const leavingRoot = getTransitionRoot(leavingVNode);
					leavingCb = leavingRoot && leavingRoot.el[leaveCbKey];
				}
				if (leavingCb) leavingCb();
			}
			callHook(hook, [el]);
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
				} else return;
			}
			let called = false;
			el[enterCbKey] = (cancelled) => {
				if (called) return;
				called = true;
				if (cancelled) callHook(cancelHook, [el]);
				else callHook(afterHook, [el]);
				if (hooks.delayedLeave) hooks.delayedLeave();
				el[enterCbKey] = void 0;
			};
			const done = el[enterCbKey].bind(null, false);
			if (hook) callAsyncHook(hook, [el, done]);
			else done();
		},
		leave(el, remove) {
			const key2 = String(vnode.key);
			if (el[enterCbKey]) el[enterCbKey](true);
			if (state.isUnmounting) return remove();
			callHook(onBeforeLeave, [el]);
			let called = false;
			el[leaveCbKey] = (cancelled) => {
				if (called) return;
				called = true;
				remove();
				if (cancelled) callHook(onLeaveCancelled, [el]);
				else callHook(onAfterLeave, [el]);
				el[leaveCbKey] = void 0;
				if (leavingVNodesCache[key2] === vnode) delete leavingVNodesCache[key2];
			};
			const done = el[leaveCbKey].bind(null, false);
			leavingVNodesCache[key2] = vnode;
			if (onLeave) callAsyncHook(onLeave, [el, done]);
			else done();
		},
		clone(vnode2) {
			const cloned = resolveTransitionHooks(vnode2, props, state, instance);
			cloned.afterLeave = () => {
				if (hooks.afterLeave) hooks.afterLeave();
			};
			cloned.delayLeave = (el, earlyRemove, delayedLeave) => {
				if (hooks.delayLeave) hooks.delayLeave(el, earlyRemove, delayedLeave);
				else delayedLeave();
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
		if (isTeleport(vnode.type) && vnode.children) return findNonCommentChild(vnode.children);
		return vnode;
	}
	if (vnode.component) return vnode.component.subTree;
	const { shapeFlag, children } = vnode;
	if (children) {
		if (shapeFlag & 16) return children[0];
		if (shapeFlag & 32 && isFunction$1(children.default)) return children.default();
	}
}
function setTransitionHooks(vnode, hooks) {
	if (vnode.shapeFlag & 6 && vnode.component) {
		vnode.transition = hooks;
		const subTree = vnode.component.subTree;
		setTransitionHooks(isTeleport(subTree.type) ? getInnerChild$1(subTree) || subTree : subTree, hooks);
	} else if (vnode.shapeFlag & 128) {
		const suspense = vnode.suspense;
		if (suspense) {
			const branch = suspense.isHydrating ? suspense.pendingBranch : suspense.activeBranch;
			if (branch) setTransitionHooks(branch, hooks.clone(branch));
		} else {
			vnode.ssContent.transition = hooks.clone(vnode.ssContent);
			vnode.ssFallback.transition = hooks.clone(vnode.ssFallback);
		}
	} else {
		vnode.transition = hooks;
		if (vnode.type === Fragment && isArray$1(vnode.children)) {
			const child = filterSingleRoot(vnode.children, false);
			if (child) setTransitionHooks(child, hooks);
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
			ret = ret.concat(getTransitionRawChildren(child.children, keepComment, key));
		} else if (keepComment || child.type !== Comment) ret.push(key != null ? cloneVNode(child, { key }) : child);
	}
	if (keyedFragmentCount > 1) for (let i = 0; i < ret.length; i++) ret[i].patchFlag = -2;
	return ret;
}
function getTransitionRoot(vnode) {
	if (vnode.component) return getTransitionRoot(vnode.component.subTree);
	if (vnode.type === Fragment) {
		const child = isArray$1(vnode.children) && filterSingleRoot(vnode.children, false);
		return child ? getTransitionRoot(child) : void 0;
	}
	if (vnode.type !== Comment) return vnode;
}
// @__NO_SIDE_EFFECTS__
function defineComponent(options, extraOptions) {
	return isFunction$1(options) ? /* @__PURE__ */ (() => extend({ name: options.name }, extraOptions, { setup: options }))() : options;
}
function markAsyncBoundary(instance) {
	instance.ids = [
		instance.ids[0] + instance.ids[2]++ + "-",
		0,
		0
	];
}
function isTemplateRefKey(refs, key) {
	let desc;
	return !!((desc = Object.getOwnPropertyDescriptor(refs, key)) && !desc.configurable);
}
var pendingSetRefMap = /* @__PURE__ */ new WeakMap();
function setRef(rawRef, oldRawRef, parentSuspense, vnode, isUnmount = false) {
	if (isArray$1(rawRef)) {
		rawRef.forEach((r, i) => setRef(r, oldRawRef && (isArray$1(oldRawRef) ? oldRawRef[i] : oldRawRef), parentSuspense, vnode, isUnmount));
		return;
	}
	if (isAsyncWrapper(vnode) && !isUnmount) {
		if (vnode.shapeFlag & 512 && vnode.type.__asyncResolved && vnode.component.subTree.component) setRef(rawRef, oldRawRef, parentSuspense, vnode.component.subTree);
		return;
	}
	const refValue = vnode.shapeFlag & 4 ? getComponentPublicInstance(vnode.component) : vnode.el;
	const value = isUnmount ? null : refValue;
	const { i: owner, r: ref } = rawRef;
	const oldRef = oldRawRef && oldRawRef.r;
	const refs = owner.refs === EMPTY_OBJ ? owner.refs = {} : owner.refs;
	const setupState = owner.setupState;
	const rawSetupState = /* @__PURE__ */ toRaw(setupState);
	const canSetSetupRef = setupState === EMPTY_OBJ ? NO : (key) => {
		if (isTemplateRefKey(refs, key)) return false;
		return hasOwn(rawSetupState, key);
	};
	const canSetRef = (ref2, key) => {
		if (key && isTemplateRefKey(refs, key)) return false;
		return true;
	};
	if (oldRef != null && oldRef !== ref) {
		invalidatePendingSetRef(oldRawRef);
		if (isString(oldRef)) {
			refs[oldRef] = null;
			if (canSetSetupRef(oldRef)) setupState[oldRef] = null;
		} else if (/* @__PURE__ */ isRef(oldRef)) {
			const oldRawRefAtom = oldRawRef;
			if (canSetRef(oldRef, oldRawRefAtom.k)) oldRef.value = null;
			if (oldRawRefAtom.k) refs[oldRawRefAtom.k] = null;
		}
	}
	if (isFunction$1(ref)) callWithErrorHandling(ref, owner, 12, [value, refs]);
	else {
		const _isString = isString(ref);
		const _isRef = /* @__PURE__ */ isRef(ref);
		if (_isString || _isRef) {
			const doSet = () => {
				if (rawRef.f) {
					const existing = _isString ? canSetSetupRef(ref) ? setupState[ref] : refs[ref] : canSetRef(ref) || !rawRef.k ? ref.value : refs[rawRef.k];
					if (isUnmount) isArray$1(existing) && remove(existing, refValue);
					else if (!isArray$1(existing)) {
						if (_isString) {
							refs[ref] = [refValue];
							if (canSetSetupRef(ref)) setupState[ref] = refs[ref];
						} else {
							const newVal = [refValue];
							if (canSetRef(ref, rawRef.k)) ref.value = newVal;
							if (rawRef.k) refs[rawRef.k] = newVal;
						}
					} else if (!existing.includes(refValue)) existing.push(refValue);
				} else if (_isString) {
					refs[ref] = value;
					if (canSetSetupRef(ref)) setupState[ref] = value;
				} else if (_isRef) {
					if (canSetRef(ref, rawRef.k)) ref.value = value;
					if (rawRef.k) refs[rawRef.k] = value;
				}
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
var isComment = (node) => node.nodeType === 8;
getGlobalThis().requestIdleCallback;
getGlobalThis().cancelIdleCallback;
function forEachElement(node, cb) {
	if (isComment(node) && node.data === "[") {
		let depth = 1;
		let next = node.nextSibling;
		while (next) {
			if (next.nodeType === 1) {
				if (cb(next) === false) break;
			} else if (isComment(next)) {
				if (next.data === "]") {
					if (--depth === 0) break;
				} else if (next.data === "[") depth++;
			}
			next = next.nextSibling;
		}
	} else cb(node);
}
var isAsyncWrapper = (i) => !!i.type.__asyncLoader;
// @__NO_SIDE_EFFECTS__
function defineAsyncComponent(source) {
	if (isFunction$1(source)) source = { loader: source };
	const { loader, loadingComponent, errorComponent, delay = 200, hydrate: hydrateStrategy, timeout, suspensible = true, onError: userOnError } = source;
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
			if (userOnError) return new Promise((resolve, reject) => {
				const userRetry = () => resolve(retry());
				const userFail = () => reject(err);
				userOnError(err, userRetry, userFail, retries + 1);
			});
			else throw err;
		}).then((comp) => {
			if (thisRequest !== pendingRequest && pendingRequest) return pendingRequest;
			if (comp && (comp.__esModule || comp[Symbol.toStringTag] === "Module")) comp = comp.default;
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
				if (patched) return;
				if (!el.parentNode || wasConnected && !el.isConnected) return;
				hydrate();
			};
			const doHydrate = hydrateStrategy ? () => {
				const teardown = hydrateStrategy(performHydrate, (cb) => forEachElement(el, cb));
				if (teardown) (instance.bum || (instance.bum = [])).push(teardown);
			} : performHydrate;
			if (resolvedComp) doHydrate();
			else load().then(() => !instance.isUnmounted && doHydrate());
		},
		get __asyncResolved() {
			return resolvedComp;
		},
		setup() {
			const instance = currentInstance;
			markAsyncBoundary(instance);
			if (resolvedComp) return () => createInnerComp(resolvedComp, instance);
			const onError = (err) => {
				pendingRequest = null;
				handleError(err, instance, 13, !errorComponent, true);
			};
			if (suspensible && instance.suspense || isInSSRComponentSetup) return load().then((comp) => {
				return () => createInnerComp(comp, instance);
			}).catch((err) => {
				onError(err);
				return () => errorComponent ? createVNode(errorComponent, { error: err }) : null;
			});
			const loaded = /* @__PURE__ */ ref(false);
			const error = /* @__PURE__ */ ref();
			const delayed = /* @__PURE__ */ ref(!!delay);
			let timeoutTimer;
			let delayTimer;
			onScopeDispose(() => {
				if (timeoutTimer != null) clearTimeout(timeoutTimer);
				if (delayTimer != null) clearTimeout(delayTimer);
			});
			if (delay) delayTimer = setTimeout(() => {
				if (instance.isUnmounted) return;
				delayed.value = false;
			}, delay);
			if (timeout != null) timeoutTimer = setTimeout(() => {
				if (instance.isUnmounted) return;
				if (!loaded.value && !error.value) {
					const err = /* @__PURE__ */ new Error(`Async component timed out after ${timeout}ms.`);
					onError(err);
					error.value = err;
				}
			}, timeout);
			load().then(() => {
				if (instance.isUnmounted) return;
				loaded.value = true;
				if (instance.parent && isKeepAlive(instance.parent.vnode)) instance.parent.update();
			}).catch((err) => {
				if (instance.isUnmounted) {
					pendingRequest = null;
					return;
				}
				onError(err);
				error.value = err;
			});
			return () => {
				if (loaded.value && resolvedComp) return createInnerComp(resolvedComp, instance);
				else if (error.value && errorComponent) return createVNode(errorComponent, { error: error.value });
				else if (loadingComponent && !delayed.value) return createInnerComp(loadingComponent, instance);
			};
		}
	});
}
function createInnerComp(comp, parent) {
	const { ref: ref2, props, children, ce } = parent.vnode;
	const vnode = createVNode(comp, props, children);
	vnode.ref = ref2;
	vnode.ce = ce;
	delete parent.vnode.ce;
	return vnode;
}
var isKeepAlive = (vnode) => vnode.type.__isKeepAlive;
var KeepAlive = {
	name: `KeepAlive`,
	__isKeepAlive: true,
	props: {
		include: [
			String,
			RegExp,
			Array
		],
		exclude: [
			String,
			RegExp,
			Array
		],
		max: [String, Number]
	},
	setup(props, { slots }) {
		const instance = getCurrentInstance();
		const sharedContext = instance.ctx;
		if (!sharedContext.renderer) return () => {
			const children = slots.default && slots.default();
			return children && children.length === 1 ? children[0] : children;
		};
		const cache = /* @__PURE__ */ new Map();
		const keys = /* @__PURE__ */ new Set();
		let current = null;
		const parentSuspense = instance.suspense;
		const { renderer: { p: patch, m: move, um: _unmount, o: { createElement } } } = sharedContext;
		const storageContainer = createElement("div");
		sharedContext.activate = (vnode, container, anchor, namespace, optimized) => {
			const instance2 = vnode.component;
			move(vnode, container, anchor, 0, parentSuspense);
			patch(instance2.vnode, vnode, container, anchor, instance2, parentSuspense, namespace, vnode.slotScopeIds, optimized);
			queuePostRenderEffect(() => {
				instance2.isDeactivated = false;
				if (instance2.a) invokeArrayFns(instance2.a);
				const vnodeHook = vnode.props && vnode.props.onVnodeMounted;
				if (vnodeHook) invokeVNodeHook(vnodeHook, instance2.parent, vnode);
			}, parentSuspense);
		};
		sharedContext.deactivate = (vnode) => {
			const cached = cache.get(vnode.key == null ? vnode.type : vnode.key);
			if (!cached || cached.component !== vnode.component) return false;
			const instance2 = vnode.component;
			invalidateMount(instance2.m);
			invalidateMount(instance2.a);
			move(vnode, storageContainer, null, 1, parentSuspense);
			queuePostRenderEffect(() => {
				if (instance2.da) invokeArrayFns(instance2.da);
				const vnodeHook = vnode.props && vnode.props.onVnodeUnmounted;
				if (vnodeHook) invokeVNodeHook(vnodeHook, instance2.parent, vnode);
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
				const name = getComponentName(isAsyncWrapper(vnode) ? vnode.type.__asyncResolved || {} : vnode.type);
				if (name && !filter(name)) pruneCacheEntry(key);
			});
		}
		function pruneCacheEntry(key) {
			const cached = cache.get(key);
			if (cached && (!current || !isSameVNodeType(cached, current))) unmount(cached);
			else if (current && (current.key == null ? current.type : current.key) === key) {
				resetShapeFlag(current);
				if (cached) resetShapeFlag(cached);
			}
			cache.delete(key);
			keys.delete(key);
		}
		watch(() => [props.include, props.exclude], ([include, exclude]) => {
			include && pruneCache((name) => matches(include, name));
			exclude && pruneCache((name) => !matches(exclude, name));
		}, {
			flush: "post",
			deep: true
		});
		let pendingCacheKey = null;
		const cacheSubtree = () => {
			if (pendingCacheKey != null) {
				if (isSuspense(instance.subTree.type)) {
					const cacheInnerChild = () => {
						const vnode = getInnerChild(instance.subTree);
						if (vnode.component) cache.set(pendingCacheKey, vnode);
					};
					if (instance.subTree.suspense.pendingBranch) queuePostRenderEffect(cacheInnerChild, instance.subTree.suspense);
					else cacheInnerChild();
				} else cache.set(pendingCacheKey, getInnerChild(instance.subTree));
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
			if (!slots.default) return current = null;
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
			const name = getComponentName(isAsyncWrapper(vnode) ? vnode.type.__asyncResolved || {} : comp);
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
				if (rawVNode.shapeFlag & 128) rawVNode.ssContent = vnode;
			}
			pendingCacheKey = key;
			if (cachedVNode) {
				vnode.el = cachedVNode.el;
				vnode.component = cachedVNode.component;
				if (vnode.transition) setTransitionHooks(vnode, vnode.transition);
				vnode.shapeFlag |= 512;
				keys.delete(key);
				keys.add(key);
			} else {
				keys.add(key);
				if (max && keys.size > parseInt(max, 10)) pruneCacheEntry(keys.values().next().value);
			}
			vnode.shapeFlag |= 256;
			current = vnode;
			return isSuspense(rawVNode.type) ? rawVNode : vnode;
		};
	}
};
function matches(pattern, name) {
	if (isArray$1(pattern)) return pattern.some((p) => matches(p, name));
	else if (isString(pattern)) return pattern.split(",").includes(name);
	else if (isRegExp(pattern)) {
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
			if (current.isDeactivated) return;
			current = current.parent;
		}
		return hook();
	});
	injectHook(type, wrappedHook, target);
	if (target) {
		let current = target.parent;
		while (current && current.parent) {
			if (isKeepAlive(current.parent.vnode)) injectToKeepAliveRoot(wrappedHook, type, target, current);
			current = current.parent;
		}
	}
}
function injectToKeepAliveRoot(hook, type, target, keepAliveRoot) {
	const injected = injectHook(type, hook, keepAliveRoot, true);
	const removal = injectHook("um", () => remove(keepAliveRoot[type], injected), target);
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
		if (prepend) hooks.unshift(wrappedHook);
		else hooks.push(wrappedHook);
		return wrappedHook;
	}
}
var createHook = (lifecycle) => (hook, target = currentInstance) => {
	if (!isInSSRComponentSetup || lifecycle === "sp") injectHook(lifecycle, (...args) => hook(...args), target);
};
var onBeforeMount = createHook("bm");
var onMounted = createHook("m");
var onBeforeUpdate = createHook("bu");
var onUpdated = createHook("u");
var onBeforeUnmount = createHook("bum");
var onUnmounted = createHook("um");
var onServerPrefetch = createHook("sp");
var onRenderTriggered = createHook("rtg");
var onRenderTracked = createHook("rtc");
function onErrorCaptured(hook, target = currentInstance) {
	injectHook("ec", hook, target);
}
var COMPONENTS = "components";
var DIRECTIVES = "directives";
function resolveComponent(name, maybeSelfReference) {
	return resolveAsset(COMPONENTS, name, true, maybeSelfReference) || name;
}
var NULL_DYNAMIC_COMPONENT = /* @__PURE__ */ Symbol.for("v-ndc");
function resolveDynamicComponent(component) {
	if (isString(component)) return resolveAsset(COMPONENTS, component, false) || component;
	else return component || NULL_DYNAMIC_COMPONENT;
}
function resolveDirective(name) {
	return resolveAsset(DIRECTIVES, name);
}
function resolveAsset(type, name, warnMissing = true, maybeSelfReference = false) {
	const instance = currentRenderingInstance || currentInstance;
	if (instance) {
		const Component = instance.type;
		if (type === COMPONENTS) {
			const selfName = getComponentName(Component, false);
			if (selfName && (selfName === name || selfName === camelize$1(name) || selfName === capitalize(camelize$1(name)))) return Component;
		}
		const res = resolve(instance[type] || Component[type], name) || resolve(instance.appContext[type], name);
		if (!res && maybeSelfReference) return Component;
		return res;
	}
}
function resolve(registry, name) {
	return registry && (registry[name] || registry[camelize$1(name)] || registry[capitalize(camelize$1(name))]);
}
function renderList(source, renderItem, cache, index) {
	let ret;
	const cached = cache && cache[index];
	const sourceIsArray = isArray$1(source);
	if (sourceIsArray || isString(source)) {
		const sourceIsReactiveArray = sourceIsArray && /* @__PURE__ */ isReactive(source);
		let needsWrap = false;
		let isReadonlySource = false;
		if (sourceIsReactiveArray) {
			needsWrap = !/* @__PURE__ */ isShallow(source);
			isReadonlySource = /* @__PURE__ */ isReadonly(source);
			source = shallowReadArray(source);
		}
		ret = new Array(source.length);
		for (let i = 0, l = source.length; i < l; i++) ret[i] = renderItem(needsWrap ? isReadonlySource ? toReadonly(toReactive(source[i])) : toReactive(source[i]) : source[i], i, void 0, cached && cached[i]);
	} else if (typeof source === "number") {
		if (!Number.isInteger(source) || source < 0) ret = [];
		else {
			ret = new Array(source);
			for (let i = 0; i < source; i++) ret[i] = renderItem(i + 1, i, void 0, cached && cached[i]);
		}
	} else if (isObject$2(source)) {
		if (source[Symbol.iterator]) ret = Array.from(source, (item, i) => renderItem(item, i, void 0, cached && cached[i]));
		else {
			const keys = Object.keys(source);
			ret = new Array(keys.length);
			for (let i = 0, l = keys.length; i < l; i++) {
				const key = keys[i];
				ret[i] = renderItem(source[key], key, i, cached && cached[i]);
			}
		}
	} else ret = [];
	if (cache) cache[index] = ret;
	return ret;
}
function createSlots(slots, dynamicSlots) {
	for (let i = 0; i < dynamicSlots.length; i++) {
		const slot = dynamicSlots[i];
		if (isArray$1(slot)) for (let j = 0; j < slot.length; j++) slots[slot[j].name] = slot[j].fn;
		else if (slot) slots[slot.name] = slot.key ? (...args) => {
			const res = slot.fn(...args);
			if (res) res.key = slot.key;
			return res;
		} : slot.fn;
	}
	return slots;
}
function renderSlot(slots, name, props, fallback, noSlotted, branchKey) {
	if (props == null) props = {};
	if (currentRenderingInstance.ce || currentRenderingInstance.parent && isAsyncWrapper(currentRenderingInstance.parent) && currentRenderingInstance.parent.ce) {
		const slotProps = branchKey != null && props.key == null ? extend({}, props, { key: branchKey }) : props;
		const hasProps = Object.keys(slotProps).length > 0;
		if (name !== "default") slotProps.name = name;
		return openBlock(), createBlock(Fragment, null, [createVNode("slot", slotProps, fallback && fallback())], hasProps ? -2 : 64);
	}
	let slot = slots[name];
	if (slot && slot._c) slot._d = false;
	const prevStackSize = blockStack.length;
	openBlock();
	let rendered;
	try {
		const validSlotContent = slot && ensureValidVNode(slot(props));
		const slotKey = props.key || branchKey || validSlotContent && validSlotContent.key;
		rendered = createBlock(Fragment, { key: (slotKey && !isSymbol$1(slotKey) ? slotKey : `_${name}`) + (!validSlotContent && fallback ? "_fb" : "") }, validSlotContent || (fallback ? fallback() : []), validSlotContent && slots._ === 1 ? 64 : -2);
	} catch (err) {
		for (let i = blockStack.length; i > prevStackSize; i--) closeBlock();
		throw err;
	} finally {
		if (slot && slot._c) slot._d = true;
	}
	if (!noSlotted && rendered.scopeId) rendered.slotScopeIds = [rendered.scopeId + "-s"];
	return rendered;
}
function ensureValidVNode(vnodes) {
	return vnodes.some((child) => {
		if (!isVNode(child)) return true;
		if (child.type === Comment) return false;
		if (child.type === Fragment && !ensureValidVNode(child.children)) return false;
		return true;
	}) ? vnodes : null;
}
var getPublicInstance = (i) => {
	if (!i) return null;
	if (isStatefulComponent(i)) return getComponentPublicInstance(i);
	return getPublicInstance(i.parent);
};
var publicPropertiesMap = /* @__PURE__ */ extend(/* @__PURE__ */ Object.create(null), {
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
});
var hasSetupBinding = (state, key) => state !== EMPTY_OBJ && !state.__isScriptSetup && hasOwn(state, key);
var PublicInstanceProxyHandlers = {
	get({ _: instance }, key) {
		if (key === "__v_skip") return true;
		const { ctx, setupState, data, props, accessCache, type, appContext } = instance;
		if (key[0] !== "$") {
			const n = accessCache[key];
			if (n !== void 0) switch (n) {
				case 1: return setupState[key];
				case 2: return data[key];
				case 4: return ctx[key];
				case 3: return props[key];
			}
			else if (hasSetupBinding(setupState, key)) {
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
			} else if (shouldCacheAccess) accessCache[key] = 0;
		}
		const publicGetter = publicPropertiesMap[key];
		let cssModule, globalProperties;
		if (publicGetter) {
			if (key === "$attrs") track(instance.attrs, "get", "");
			return publicGetter(instance);
		} else if ((cssModule = type.__cssModules) && (cssModule = cssModule[key])) return cssModule;
		else if (ctx !== EMPTY_OBJ && hasOwn(ctx, key)) {
			accessCache[key] = 4;
			return ctx[key];
		} else if (globalProperties = appContext.config.globalProperties, hasOwn(globalProperties, key)) return globalProperties[key];
	},
	set({ _: instance }, key, value) {
		const { data, setupState, ctx } = instance;
		if (hasSetupBinding(setupState, key)) {
			setupState[key] = value;
			return true;
		} else if (data !== EMPTY_OBJ && hasOwn(data, key)) {
			data[key] = value;
			return true;
		} else if (hasOwn(instance.props, key)) return false;
		if (key[0] === "$" && key.slice(1) in instance) return false;
		else ctx[key] = value;
		return true;
	},
	has({ _: { data, setupState, accessCache, ctx, appContext, props, type } }, key) {
		let cssModules;
		return !!(accessCache[key] || data !== EMPTY_OBJ && key[0] !== "$" && hasOwn(data, key) || hasSetupBinding(setupState, key) || hasOwn(props, key) || hasOwn(ctx, key) || hasOwn(publicPropertiesMap, key) || hasOwn(appContext.config.globalProperties, key) || (cssModules = type.__cssModules) && cssModules[key]);
	},
	defineProperty(target, key, descriptor) {
		if (descriptor.get != null) target._.accessCache[key] = 0;
		else if (hasOwn(descriptor, "value")) this.set(target, key, descriptor.value, null);
		return Reflect.defineProperty(target, key, descriptor);
	}
};
function useSlots() {
	return getContext("useSlots").slots;
}
function useAttrs$1() {
	return getContext("useAttrs").attrs;
}
function getContext(calledFunctionName) {
	const i = getCurrentInstance();
	return i.setupContext || (i.setupContext = createSetupContext(i));
}
function normalizePropsOrEmits(props) {
	return isArray$1(props) ? props.reduce((normalized, p) => (normalized[p] = null, normalized), {}) : props;
}
var shouldCacheAccess = true;
function applyOptions(instance) {
	const options = resolveMergedOptions(instance);
	const publicThis = instance.proxy;
	const ctx = instance.ctx;
	shouldCacheAccess = false;
	if (options.beforeCreate) callHook$1(options.beforeCreate, instance, "bc");
	const { data: dataOptions, computed: computedOptions, methods, watch: watchOptions, provide: provideOptions, inject: injectOptions, created, beforeMount, mounted, beforeUpdate, updated, activated, deactivated, beforeDestroy, beforeUnmount, destroyed, unmounted, render, renderTracked, renderTriggered, errorCaptured, serverPrefetch, expose, inheritAttrs, components, directives, filters } = options;
	const checkDuplicateProperties = null;
	if (injectOptions) resolveInjections(injectOptions, ctx, checkDuplicateProperties);
	if (methods) for (const key in methods) {
		const methodHandler = methods[key];
		if (isFunction$1(methodHandler)) ctx[key] = methodHandler.bind(publicThis);
	}
	if (dataOptions) {
		const data = dataOptions.call(publicThis, publicThis);
		if (!isObject$2(data)) {} else instance.data = /* @__PURE__ */ reactive(data);
	}
	shouldCacheAccess = true;
	if (computedOptions) for (const key in computedOptions) {
		const opt = computedOptions[key];
		const c = computed({
			get: isFunction$1(opt) ? opt.bind(publicThis, publicThis) : isFunction$1(opt.get) ? opt.get.bind(publicThis, publicThis) : NOOP,
			set: !isFunction$1(opt) && isFunction$1(opt.set) ? opt.set.bind(publicThis) : NOOP
		});
		Object.defineProperty(ctx, key, {
			enumerable: true,
			configurable: true,
			get: () => c.value,
			set: (v) => c.value = v
		});
	}
	if (watchOptions) for (const key in watchOptions) createWatcher(watchOptions[key], ctx, publicThis, key);
	if (provideOptions) {
		const provides = isFunction$1(provideOptions) ? provideOptions.call(publicThis) : provideOptions;
		Reflect.ownKeys(provides).forEach((key) => {
			provide(key, provides[key]);
		});
	}
	if (created) callHook$1(created, instance, "c");
	function registerLifecycleHook(register, hook) {
		if (isArray$1(hook)) hook.forEach((_hook) => register(_hook.bind(publicThis)));
		else if (hook) register(hook.bind(publicThis));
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
		} else if (!instance.exposed) instance.exposed = {};
	}
	if (render && instance.render === NOOP) instance.render = render;
	if (inheritAttrs != null) instance.inheritAttrs = inheritAttrs;
	if (components) instance.components = components;
	if (directives) instance.directives = directives;
	if (serverPrefetch) markAsyncBoundary(instance);
}
function resolveInjections(injectOptions, ctx, checkDuplicateProperties = NOOP) {
	if (isArray$1(injectOptions)) injectOptions = normalizeInject(injectOptions);
	for (const key in injectOptions) {
		const opt = injectOptions[key];
		let injected;
		if (isObject$2(opt)) {
			if ("default" in opt) injected = inject(opt.from || key, opt.default, true);
			else injected = inject(opt.from || key);
		} else injected = inject(opt);
		if (/* @__PURE__ */ isRef(injected)) Object.defineProperty(ctx, key, {
			enumerable: true,
			configurable: true,
			get: () => injected.value,
			set: (v) => injected.value = v
		});
		else ctx[key] = injected;
	}
}
function callHook$1(hook, instance, type) {
	callWithAsyncErrorHandling(isArray$1(hook) ? hook.map((h) => h.bind(instance.proxy)) : hook.bind(instance.proxy), instance, type);
}
function createWatcher(raw, ctx, publicThis, key) {
	let getter = key.includes(".") ? createPathGetter(publicThis, key) : () => publicThis[key];
	if (isString(raw)) {
		const handler = ctx[raw];
		if (isFunction$1(handler)) watch(getter, handler);
	} else if (isFunction$1(raw)) watch(getter, raw.bind(publicThis));
	else if (isObject$2(raw)) {
		if (isArray$1(raw)) raw.forEach((r) => createWatcher(r, ctx, publicThis, key));
		else {
			const handler = isFunction$1(raw.handler) ? raw.handler.bind(publicThis) : ctx[raw.handler];
			if (isFunction$1(handler)) watch(getter, handler, raw);
		}
	}
}
function resolveMergedOptions(instance) {
	const base = instance.type;
	const { mixins, extends: extendsOptions } = base;
	const { mixins: globalMixins, optionsCache: cache, config: { optionMergeStrategies } } = instance.appContext;
	const cached = cache.get(base);
	let resolved;
	if (cached) resolved = cached;
	else if (!globalMixins.length && !mixins && !extendsOptions) resolved = base;
	else {
		resolved = {};
		if (globalMixins.length) globalMixins.forEach((m) => mergeOptions(resolved, m, optionMergeStrategies, true));
		mergeOptions(resolved, base, optionMergeStrategies);
	}
	if (isObject$2(base)) cache.set(base, resolved);
	return resolved;
}
function mergeOptions(to, from, strats, asMixin = false) {
	const { mixins, extends: extendsOptions } = from;
	if (extendsOptions) mergeOptions(to, extendsOptions, strats, true);
	if (mixins) mixins.forEach((m) => mergeOptions(to, m, strats, true));
	for (const key in from) if (asMixin && key === "expose") {} else {
		const strat = internalOptionMergeStrats[key] || strats && strats[key];
		to[key] = strat ? strat(to[key], from[key]) : from[key];
	}
	return to;
}
var internalOptionMergeStrats = {
	data: mergeDataFn,
	props: mergeEmitsOrPropsOptions,
	emits: mergeEmitsOrPropsOptions,
	methods: mergeObjectOptions,
	computed: mergeObjectOptions,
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
	components: mergeObjectOptions,
	directives: mergeObjectOptions,
	watch: mergeWatchOptions,
	provide: mergeDataFn,
	inject: mergeInject
};
function mergeDataFn(to, from) {
	if (!from) return to;
	if (!to) return from;
	return function mergedDataFn() {
		return extend(isFunction$1(to) ? to.call(this, this) : to, isFunction$1(from) ? from.call(this, this) : from);
	};
}
function mergeInject(to, from) {
	return mergeObjectOptions(normalizeInject(to), normalizeInject(from));
}
function normalizeInject(raw) {
	if (isArray$1(raw)) {
		const res = {};
		for (let i = 0; i < raw.length; i++) res[raw[i]] = raw[i];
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
		if (isArray$1(to) && isArray$1(from)) return [.../* @__PURE__ */ new Set([...to, ...from])];
		return extend(/* @__PURE__ */ Object.create(null), normalizePropsOrEmits(to), normalizePropsOrEmits(from != null ? from : {}));
	} else return from;
}
function mergeWatchOptions(to, from) {
	if (!to) return from;
	if (!from) return to;
	const merged = extend(/* @__PURE__ */ Object.create(null), to);
	for (const key in from) merged[key] = mergeAsArray(to[key], from[key]);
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
var uid$1 = 0;
function createAppAPI(render, hydrate) {
	return function createApp(rootComponent, rootProps = null) {
		if (!isFunction$1(rootComponent)) rootComponent = extend({}, rootComponent);
		if (rootProps != null && !isObject$2(rootProps)) rootProps = null;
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
			set config(v) {},
			use(plugin, ...options) {
				if (installedPlugins.has(plugin)) {} else if (plugin && isFunction$1(plugin.install)) {
					installedPlugins.add(plugin);
					plugin.install(app, ...options);
				} else if (isFunction$1(plugin)) {
					installedPlugins.add(plugin);
					plugin(app, ...options);
				}
				return app;
			},
			mixin(mixin) {
				if (!context.mixins.includes(mixin)) context.mixins.push(mixin);
				return app;
			},
			component(name, component) {
				if (!component) return context.components[name];
				context.components[name] = component;
				return app;
			},
			directive(name, directive) {
				if (!directive) return context.directives[name];
				context.directives[name] = directive;
				return app;
			},
			mount(rootContainer, isHydrate, namespace) {
				if (!isMounted) {
					const vnode = app._ceVNode || createVNode(rootComponent, rootProps);
					vnode.appContext = context;
					if (namespace === true) namespace = "svg";
					else if (namespace === false) namespace = void 0;
					if (isHydrate && hydrate) hydrate(vnode, rootContainer);
					else render(vnode, rootContainer, namespace);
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
					callWithAsyncErrorHandling(pluginCleanupFns, app._instance, 16);
					render(null, app._container);
					delete app._container.__vue_app__;
				}
			},
			provide(key, value) {
				context.provides[key] = value;
				return app;
			},
			runWithContext(fn) {
				const lastApp = currentApp;
				currentApp = app;
				try {
					return fn();
				} finally {
					currentApp = lastApp;
				}
			}
		};
		return app;
	};
}
var currentApp = null;
var getModelModifiers = (props, modelName) => {
	return modelName === "modelValue" || modelName === "model-value" ? props.modelModifiers : props[`${modelName}Modifiers`] || props[`${camelize$1(modelName)}Modifiers`] || props[`${hyphenate$1(modelName)}Modifiers`];
};
function emit(instance, event, ...rawArgs) {
	if (instance.isUnmounted) return;
	const props = instance.vnode.props || EMPTY_OBJ;
	let args = rawArgs;
	const isModelListener = event.startsWith("update:");
	const modifiers = isModelListener && getModelModifiers(props, event.slice(7));
	if (modifiers) {
		if (modifiers.trim) args = rawArgs.map((a) => isString(a) ? a.trim() : a);
		if (modifiers.number) args = args.map(looseToNumber$1);
	}
	let handlerName;
	let handler = props[handlerName = toHandlerKey(event)] || props[handlerName = toHandlerKey(camelize$1(event))];
	if (!handler && isModelListener) handler = props[handlerName = toHandlerKey(hyphenate$1(event))];
	if (handler) callWithAsyncErrorHandling(handler, instance, 6, args);
	const onceHandler = props[handlerName + `Once`];
	if (onceHandler) {
		if (!instance.emitted) instance.emitted = {};
		else if (instance.emitted[handlerName]) return;
		instance.emitted[handlerName] = true;
		callWithAsyncErrorHandling(onceHandler, instance, 6, args);
	}
}
var mixinEmitsCache = /* @__PURE__ */ new WeakMap();
function normalizeEmitsOptions(comp, appContext, asMixin = false) {
	const cache = asMixin ? mixinEmitsCache : appContext.emitsCache;
	const cached = cache.get(comp);
	if (cached !== void 0) return cached;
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
		if (!asMixin && appContext.mixins.length) appContext.mixins.forEach(extendEmits);
		if (comp.extends) extendEmits(comp.extends);
		if (comp.mixins) comp.mixins.forEach(extendEmits);
	}
	if (!raw && !hasExtends) {
		if (isObject$2(comp)) cache.set(comp, null);
		return null;
	}
	if (isArray$1(raw)) raw.forEach((key) => normalized[key] = null);
	else extend(normalized, raw);
	if (isObject$2(comp)) cache.set(comp, normalized);
	return normalized;
}
function isEmitListener(options, key) {
	if (!options || !isOn(key)) return false;
	key = key.slice(2);
	key = key === "Once" ? key : key.replace(/Once$/, "");
	return hasOwn(options, key[0].toLowerCase() + key.slice(1)) || hasOwn(options, hyphenate$1(key)) || hasOwn(options, key);
}
function renderComponentRoot(instance) {
	const { type: Component, vnode, proxy, withProxy, propsOptions: [propsOptions], slots, attrs, emit, render, renderCache, props, data, setupState, ctx, inheritAttrs } = instance;
	const prev = setCurrentRenderingInstance(instance);
	let result;
	let fallthroughAttrs;
	try {
		if (vnode.shapeFlag & 4) {
			const proxyToUse = withProxy || proxy;
			const thisProxy = proxyToUse;
			result = normalizeVNode(render.call(thisProxy, proxyToUse, renderCache, props, setupState, data, ctx));
			fallthroughAttrs = attrs;
		} else {
			const render2 = Component;
			result = normalizeVNode(render2.length > 1 ? render2(props, {
				attrs,
				slots,
				emit
			}) : render2(props, null));
			fallthroughAttrs = Component.props ? attrs : getFunctionalFallthrough(attrs);
		}
	} catch (err) {
		blockStack.length = 0;
		handleError(err, instance, 1);
		result = createVNode(Comment);
	}
	let root = result;
	if (fallthroughAttrs && inheritAttrs !== false) {
		const keys = Object.keys(fallthroughAttrs);
		const { shapeFlag } = root;
		if (keys.length) {
			if (shapeFlag & 7) {
				if (propsOptions && keys.some(isModelListener)) fallthroughAttrs = filterModelListeners(fallthroughAttrs, propsOptions);
				root = cloneVNode(root, fallthroughAttrs, false, true);
			}
		}
	}
	if (vnode.dirs) {
		root = cloneVNode(root, null, false, true);
		root.dirs = root.dirs ? root.dirs.concat(vnode.dirs) : vnode.dirs;
	}
	if (vnode.transition) setTransitionHooks(isTeleport(root.type) ? getInnerChild$1(root) || root : root, vnode.transition);
	result = root;
	setCurrentRenderingInstance(prev);
	return result;
}
function filterSingleRoot(children, recurse = true) {
	let singleRoot;
	for (let i = 0; i < children.length; i++) {
		const child = children[i];
		if (isVNode(child)) {
			if (child.type !== Comment || child.children === "v-if") {
				if (singleRoot) return;
				else singleRoot = child;
			}
		} else return;
	}
	return singleRoot;
}
var getFunctionalFallthrough = (attrs) => {
	let res;
	for (const key in attrs) if (key === "class" || key === "style" || isOn(key)) (res || (res = {}))[key] = attrs[key];
	return res;
};
var filterModelListeners = (attrs, props) => {
	const res = {};
	for (const key in attrs) if (!isModelListener(key) || !(key.slice(9) in props)) res[key] = attrs[key];
	return res;
};
function shouldUpdateComponent(prevVNode, nextVNode, optimized) {
	const { props: prevProps, children: prevChildren, component } = prevVNode;
	const { props: nextProps, children: nextChildren, patchFlag } = nextVNode;
	const emits = component.emitsOptions;
	if (nextVNode.dirs || nextVNode.transition) return true;
	if (optimized && patchFlag >= 0) {
		if (patchFlag & 1024) return true;
		if (patchFlag & 16) {
			if (!prevProps) return !!nextProps;
			return hasPropsChanged(prevProps, nextProps, emits);
		} else if (patchFlag & 8) {
			const dynamicProps = nextVNode.dynamicProps;
			for (let i = 0; i < dynamicProps.length; i++) {
				const key = dynamicProps[i];
				if (hasPropValueChanged(nextProps, prevProps, key) && !isEmitListener(emits, key)) return true;
			}
		}
	} else {
		if (prevChildren || nextChildren) {
			if (!nextChildren || !nextChildren.$stable) return true;
		}
		if (prevProps === nextProps) return false;
		if (!prevProps) return !!nextProps;
		if (!nextProps) return true;
		return hasPropsChanged(prevProps, nextProps, emits);
	}
	return false;
}
function hasPropsChanged(prevProps, nextProps, emitsOptions) {
	const nextKeys = Object.keys(nextProps);
	if (nextKeys.length !== Object.keys(prevProps).length) return true;
	for (let i = 0; i < nextKeys.length; i++) {
		const key = nextKeys[i];
		if (!hasOwn(prevProps, key) || hasPropValueChanged(nextProps, prevProps, key) && !isEmitListener(emitsOptions, key)) return true;
	}
	return false;
}
function hasPropValueChanged(nextProps, prevProps, key) {
	const nextProp = nextProps[key];
	const prevProp = prevProps[key];
	if (key === "style" && isObject$2(nextProp) && isObject$2(prevProp)) return !looseEqual(nextProp, prevProp);
	return nextProp !== prevProp;
}
function updateHOCHostEl({ vnode, parent, suspense }, el) {
	while (parent) {
		const root = parent.subTree;
		if (root.suspense && root.suspense.activeBranch === vnode) {
			root.suspense.vnode.el = root.el = el;
			vnode = root;
		}
		if (root === vnode) {
			(vnode = parent.vnode).el = el;
			parent = parent.parent;
		} else break;
	}
	if (suspense && suspense.activeBranch === vnode) suspense.vnode.el = el;
}
var internalObjectProto = {};
var createInternalObject = () => Object.create(internalObjectProto);
var isInternalObject = (obj) => Object.getPrototypeOf(obj) === internalObjectProto;
function initProps(instance, rawProps, isStateful, isSSR = false) {
	const props = {};
	const attrs = createInternalObject();
	instance.propsDefaults = /* @__PURE__ */ Object.create(null);
	setFullProps(instance, rawProps, props, attrs);
	for (const key in instance.propsOptions[0]) if (!(key in props)) props[key] = void 0;
	if (isStateful) instance.props = isSSR ? props : /* @__PURE__ */ shallowReactive(props);
	else if (!instance.type.props) instance.props = attrs;
	else instance.props = props;
	instance.attrs = attrs;
}
function updateProps(instance, rawProps, rawPrevProps, optimized) {
	const { props, attrs, vnode: { patchFlag } } = instance;
	const rawCurrentProps = /* @__PURE__ */ toRaw(props);
	const [options] = instance.propsOptions;
	let hasAttrsChanged = false;
	if ((optimized || patchFlag > 0) && !(patchFlag & 16) && true) {
		if (patchFlag & 8) {
			const propsToUpdate = instance.vnode.dynamicProps;
			for (let i = 0; i < propsToUpdate.length; i++) {
				let key = propsToUpdate[i];
				if (isEmitListener(instance.emitsOptions, key)) continue;
				const value = rawProps[key];
				if (options) {
					if (hasOwn(attrs, key)) {
						if (value !== attrs[key]) {
							attrs[key] = value;
							hasAttrsChanged = true;
						}
					} else {
						const camelizedKey = camelize$1(key);
						props[camelizedKey] = resolvePropValue(options, rawCurrentProps, camelizedKey, value, instance, false);
					}
				} else if (value !== attrs[key]) {
					attrs[key] = value;
					hasAttrsChanged = true;
				}
			}
		}
	} else {
		if (setFullProps(instance, rawProps, props, attrs)) hasAttrsChanged = true;
		let kebabKey;
		for (const key in rawCurrentProps) if (!rawProps || !hasOwn(rawProps, key) && ((kebabKey = hyphenate$1(key)) === key || !hasOwn(rawProps, kebabKey))) {
			if (options) {
				if (rawPrevProps && (rawPrevProps[key] !== void 0 || rawPrevProps[kebabKey] !== void 0)) props[key] = resolvePropValue(options, rawCurrentProps, key, void 0, instance, true);
			} else delete props[key];
		}
		if (attrs !== rawCurrentProps) {
			for (const key in attrs) if (!rawProps || !hasOwn(rawProps, key)) {
				delete attrs[key];
				hasAttrsChanged = true;
			}
		}
	}
	if (hasAttrsChanged) trigger(instance.attrs, "set", "");
}
function setFullProps(instance, rawProps, props, attrs) {
	const [options, needCastKeys] = instance.propsOptions;
	let hasAttrsChanged = false;
	let rawCastValues;
	if (rawProps) for (let key in rawProps) {
		if (isReservedProp(key)) continue;
		const value = rawProps[key];
		let camelKey;
		if (options && hasOwn(options, camelKey = camelize$1(key))) {
			if (!needCastKeys || !needCastKeys.includes(camelKey)) props[camelKey] = value;
			else (rawCastValues || (rawCastValues = {}))[camelKey] = value;
		} else if (!isEmitListener(instance.emitsOptions, key)) {
			if (!(key in attrs) || value !== attrs[key]) {
				attrs[key] = value;
				hasAttrsChanged = true;
			}
		}
	}
	if (needCastKeys) {
		const rawCurrentProps = /* @__PURE__ */ toRaw(props);
		const castValues = rawCastValues || EMPTY_OBJ;
		for (let i = 0; i < needCastKeys.length; i++) {
			const key = needCastKeys[i];
			props[key] = resolvePropValue(options, rawCurrentProps, key, castValues[key], instance, !hasOwn(castValues, key));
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
				if (key in propsDefaults) value = propsDefaults[key];
				else {
					const reset = setCurrentInstance(instance);
					value = propsDefaults[key] = defaultValue.call(null, props);
					reset();
				}
			} else value = defaultValue;
			if (instance.ce) instance.ce._setProp(key, value);
		}
		if (opt[0]) {
			if (isAbsent && !hasDefault) value = false;
			else if (opt[1] && (value === "" || value === hyphenate$1(key))) value = true;
		}
	}
	return value;
}
var mixinPropsCache = /* @__PURE__ */ new WeakMap();
function normalizePropsOptions(comp, appContext, asMixin = false) {
	const cache = asMixin ? mixinPropsCache : appContext.propsCache;
	const cached = cache.get(comp);
	if (cached) return cached;
	const raw = comp.props;
	const normalized = {};
	const needCastKeys = [];
	let hasExtends = false;
	if (!isFunction$1(comp)) {
		const extendProps = (raw2) => {
			hasExtends = true;
			const [props, keys] = normalizePropsOptions(raw2, appContext, true);
			extend(normalized, props);
			if (keys) needCastKeys.push(...keys);
		};
		if (!asMixin && appContext.mixins.length) appContext.mixins.forEach(extendProps);
		if (comp.extends) extendProps(comp.extends);
		if (comp.mixins) comp.mixins.forEach(extendProps);
	}
	if (!raw && !hasExtends) {
		if (isObject$2(comp)) cache.set(comp, EMPTY_ARR);
		return EMPTY_ARR;
	}
	if (isArray$1(raw)) for (let i = 0; i < raw.length; i++) {
		const normalizedKey = camelize$1(raw[i]);
		if (validatePropName(normalizedKey)) normalized[normalizedKey] = EMPTY_OBJ;
	}
	else if (raw) for (const key in raw) {
		const normalizedKey = camelize$1(key);
		if (validatePropName(normalizedKey)) {
			const opt = raw[key];
			const prop = normalized[normalizedKey] = isArray$1(opt) || isFunction$1(opt) ? { type: opt } : extend({}, opt);
			const propType = prop.type;
			let shouldCast = false;
			let shouldCastTrue = true;
			if (isArray$1(propType)) for (let index = 0; index < propType.length; ++index) {
				const type = propType[index];
				const typeName = isFunction$1(type) && type.name;
				if (typeName === "Boolean") {
					shouldCast = true;
					break;
				} else if (typeName === "String") shouldCastTrue = false;
			}
			else shouldCast = isFunction$1(propType) && propType.name === "Boolean";
			prop[0] = shouldCast;
			prop[1] = shouldCastTrue;
			if (shouldCast || hasOwn(prop, "default")) needCastKeys.push(normalizedKey);
		}
	}
	const res = [normalized, needCastKeys];
	if (isObject$2(comp)) cache.set(comp, res);
	return res;
}
function validatePropName(key) {
	if (key[0] !== "$" && !isReservedProp(key)) return true;
	return false;
}
var isInternalKey = (key) => key === "_" || key === "_ctx" || key === "$stable";
var normalizeSlotValue = (value) => isArray$1(value) ? value.map(normalizeVNode) : [normalizeVNode(value)];
var normalizeSlot = (key, rawSlot, ctx) => {
	if (rawSlot._n) return rawSlot;
	const normalized = withCtx((...args) => {
		return normalizeSlotValue(rawSlot(...args));
	}, ctx);
	normalized._c = false;
	return normalized;
};
var normalizeObjectSlots = (rawSlots, slots, instance) => {
	const ctx = rawSlots._ctx;
	for (const key in rawSlots) {
		if (isInternalKey(key)) continue;
		const value = rawSlots[key];
		if (isFunction$1(value)) slots[key] = normalizeSlot(key, value, ctx);
		else if (value != null) {
			const normalized = normalizeSlotValue(value);
			slots[key] = () => normalized;
		}
	}
};
var normalizeVNodeSlots = (instance, children) => {
	const normalized = normalizeSlotValue(children);
	instance.slots.default = () => normalized;
};
var assignSlots = (slots, children, optimized) => {
	for (const key in children) if (optimized || !isInternalKey(key)) slots[key] = children[key];
};
var initSlots = (instance, children, optimized) => {
	const slots = instance.slots = createInternalObject();
	if (instance.vnode.shapeFlag & 32) {
		const type = children._;
		if (type) {
			assignSlots(slots, children, optimized);
			if (optimized) def(slots, "_", type, true);
		} else normalizeObjectSlots(children, slots);
	} else if (children) normalizeVNodeSlots(instance, children);
};
var updateSlots = (instance, children, optimized) => {
	const { vnode, slots } = instance;
	let needDeletionCheck = true;
	let deletionComparisonTarget = EMPTY_OBJ;
	if (vnode.shapeFlag & 32) {
		const type = children._;
		if (type) {
			if (optimized && type === 1) needDeletionCheck = false;
			else assignSlots(slots, children, optimized);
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
		for (const key in slots) if (!isInternalKey(key) && deletionComparisonTarget[key] == null) delete slots[key];
	}
};
var queuePostRenderEffect = queueEffectWithSuspense;
function createRenderer(options) {
	return baseCreateRenderer(options);
}
function baseCreateRenderer(options, createHydrationFns) {
	const target = getGlobalThis();
	target.__VUE__ = true;
	const { insert: hostInsert, remove: hostRemove, patchProp: hostPatchProp, createElement: hostCreateElement, createText: hostCreateText, createComment: hostCreateComment, setText: hostSetText, setElementText: hostSetElementText, parentNode: hostParentNode, nextSibling: hostNextSibling, setScopeId: hostSetScopeId = NOOP, insertStaticContent: hostInsertStaticContent } = options;
	const patch = (n1, n2, container, anchor = null, parentComponent = null, parentSuspense = null, namespace = void 0, slotScopeIds = null, optimized = !!n2.dynamicChildren) => {
		if (n1 === n2) return;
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
			if (n2.dynamicChildren === EMPTY_ARR) n2.dynamicChildren = [];
			n2.dynamicChildren.hasOnce = true;
		}
		const { type, ref, shapeFlag } = n2;
		switch (type) {
			case Text:
				processText(n1, n2, container, anchor);
				break;
			case Comment:
				processCommentNode(n1, n2, container, anchor);
				break;
			case Static:
				if (n1 == null) mountStaticNode(n2, container, anchor, namespace);
				break;
			case Fragment:
				processFragment(n1, n2, container, anchor, parentComponent, parentSuspense, namespace, slotScopeIds, optimized);
				break;
			default: if (shapeFlag & 1) processElement(n1, n2, container, anchor, parentComponent, parentSuspense, namespace, slotScopeIds, optimized);
			else if (shapeFlag & 6) processComponent(n1, n2, container, anchor, parentComponent, parentSuspense, namespace, slotScopeIds, optimized);
			else if (shapeFlag & 64) type.process(n1, n2, container, anchor, parentComponent, parentSuspense, namespace, slotScopeIds, optimized, internals);
			else if (shapeFlag & 128) type.process(n1, n2, container, anchor, parentComponent, parentSuspense, namespace, slotScopeIds, optimized, internals);
		}
		if (ref != null && parentComponent) setRef(ref, n1 && n1.ref, parentSuspense, n2 || n1, !n2);
		else if (ref == null && n1 && n1.ref != null) setRef(n1.ref, null, parentSuspense, n1, true);
	};
	const processText = (n1, n2, container, anchor) => {
		if (n1 == null) hostInsert(n2.el = hostCreateText(n2.children), container, anchor);
		else {
			const el = n2.el = n1.el;
			if (n2.children !== n1.children) hostSetText(el, n2.children);
		}
	};
	const processCommentNode = (n1, n2, container, anchor) => {
		if (n1 == null) hostInsert(n2.el = hostCreateComment(n2.children || ""), container, anchor);
		else n2.el = n1.el;
	};
	const mountStaticNode = (n2, container, anchor, namespace) => {
		[n2.el, n2.anchor] = hostInsertStaticContent(n2.children, container, anchor, namespace, n2.el, n2.anchor);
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
		if (n2.type === "svg") namespace = "svg";
		else if (n2.type === "math") namespace = "mathml";
		if (n1 == null) mountElement(n2, container, anchor, parentComponent, parentSuspense, namespace, slotScopeIds, optimized);
		else {
			const customElement = n1.el && n1.el._isVueCE ? n1.el : null;
			try {
				if (customElement) customElement._beginPatch();
				patchElement(n1, n2, parentComponent, parentSuspense, namespace, slotScopeIds, optimized);
			} finally {
				if (customElement) customElement._endPatch();
			}
		}
	};
	const mountElement = (vnode, container, anchor, parentComponent, parentSuspense, namespace, slotScopeIds, optimized) => {
		let el;
		let vnodeHook;
		const { props, shapeFlag, transition, dirs } = vnode;
		el = vnode.el = hostCreateElement(vnode.type, namespace, props && props.is, props);
		if (shapeFlag & 8) hostSetElementText(el, vnode.children);
		else if (shapeFlag & 16) mountChildren(vnode.children, el, null, parentComponent, parentSuspense, resolveChildrenNamespace(vnode, namespace), slotScopeIds, optimized);
		if (dirs) invokeDirectiveHook(vnode, null, parentComponent, "created");
		setScopeId(el, vnode, vnode.scopeId, slotScopeIds, parentComponent);
		if (props) {
			for (const key in props) if (key !== "value" && !isReservedProp(key)) hostPatchProp(el, key, null, props[key], namespace, parentComponent);
			if ("value" in props) hostPatchProp(el, "value", null, props.value, namespace);
			if (vnodeHook = props.onVnodeBeforeMount) invokeVNodeHook(vnodeHook, parentComponent, vnode);
		}
		if (dirs) invokeDirectiveHook(vnode, null, parentComponent, "beforeMount");
		const needCallTransitionHooks = needTransition(parentSuspense, transition);
		if (needCallTransitionHooks) transition.beforeEnter(el);
		else if (transition && !transition.persisted) el[deferredEnterKey] = true;
		hostInsert(el, container, anchor);
		if ((vnodeHook = props && props.onVnodeMounted) || needCallTransitionHooks || dirs) queuePostRenderEffect(() => {
			vnodeHook && invokeVNodeHook(vnodeHook, parentComponent, vnode);
			needCallTransitionHooks && transition.enter(el);
			dirs && invokeDirectiveHook(vnode, null, parentComponent, "mounted");
		}, parentSuspense);
	};
	const setScopeId = (el, vnode, scopeId, slotScopeIds, parentComponent) => {
		if (scopeId) hostSetScopeId(el, scopeId);
		if (slotScopeIds) for (let i = 0; i < slotScopeIds.length; i++) hostSetScopeId(el, slotScopeIds[i]);
		if (parentComponent) {
			let subTree = parentComponent.subTree;
			if (vnode === subTree || isSuspense(subTree.type) && (subTree.ssContent === vnode || subTree.ssFallback === vnode)) {
				const parentVNode = parentComponent.vnode;
				setScopeId(el, parentVNode, parentVNode.scopeId, parentVNode.slotScopeIds, parentComponent.parent);
			}
		}
	};
	const mountChildren = (children, container, anchor, parentComponent, parentSuspense, namespace, slotScopeIds, optimized, start = 0) => {
		for (let i = start; i < children.length; i++) {
			const child = children[i] = optimized ? cloneIfMounted(children[i]) : normalizeVNode(children[i]);
			patch(null, child, container, anchor, parentComponent, parentSuspense, namespace, slotScopeIds, optimized);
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
		if (vnodeHook = newProps.onVnodeBeforeUpdate) invokeVNodeHook(vnodeHook, parentComponent, n2, n1);
		if (dirs) invokeDirectiveHook(n2, n1, parentComponent, "beforeUpdate");
		parentComponent && toggleRecurse(parentComponent, true);
		if (dynamicChildren && (!n1.dynamicChildren || n1.dynamicChildren.length !== dynamicChildren.length)) {
			patchFlag = 0;
			optimized = false;
			dynamicChildren = null;
		}
		if (oldProps.innerHTML && newProps.innerHTML == null || oldProps.textContent && newProps.textContent == null) hostSetElementText(el, "");
		if (dynamicChildren) patchBlockChildren(n1.dynamicChildren, dynamicChildren, el, parentComponent, parentSuspense, resolveChildrenNamespace(n2, namespace), slotScopeIds);
		else if (!optimized) patchChildren(n1, n2, el, null, parentComponent, parentSuspense, resolveChildrenNamespace(n2, namespace), slotScopeIds, false);
		if (patchFlag > 0) {
			if (patchFlag & 16) patchProps(el, oldProps, newProps, parentComponent, namespace);
			else {
				if (patchFlag & 2) {
					if (oldProps.class !== newProps.class) hostPatchProp(el, "class", null, newProps.class, namespace);
				}
				if (patchFlag & 4) hostPatchProp(el, "style", oldProps.style, newProps.style, namespace);
				if (patchFlag & 8) {
					const propsToUpdate = n2.dynamicProps;
					for (let i = 0; i < propsToUpdate.length; i++) {
						const key = propsToUpdate[i];
						const prev = oldProps[key];
						const next = newProps[key];
						if (next !== prev || key === "value") hostPatchProp(el, key, prev, next, namespace, parentComponent);
					}
				}
			}
			if (patchFlag & 1) {
				if (n1.children !== n2.children) hostSetElementText(el, n2.children);
			}
		} else if (!optimized && dynamicChildren == null) patchProps(el, oldProps, newProps, parentComponent, namespace);
		if ((vnodeHook = newProps.onVnodeUpdated) || dirs) queuePostRenderEffect(() => {
			vnodeHook && invokeVNodeHook(vnodeHook, parentComponent, n2, n1);
			dirs && invokeDirectiveHook(n2, n1, parentComponent, "updated");
		}, parentSuspense);
	};
	const patchBlockChildren = (oldChildren, newChildren, fallbackContainer, parentComponent, parentSuspense, namespace, slotScopeIds) => {
		for (let i = 0; i < newChildren.length; i++) {
			const oldVNode = oldChildren[i];
			const newVNode = newChildren[i];
			const oldEl = oldVNode.el || resolveAsyncComponentPlaceholder(oldVNode);
			const container = oldEl && (oldVNode.type === Fragment || !isSameVNodeType(oldVNode, newVNode) || oldVNode.shapeFlag & 198) ? hostParentNode(oldEl) : fallbackContainer;
			patch(oldVNode, newVNode, container, null, parentComponent, parentSuspense, namespace, slotScopeIds, true);
		}
	};
	const patchProps = (el, oldProps, newProps, parentComponent, namespace) => {
		if (oldProps !== newProps) {
			if (oldProps !== EMPTY_OBJ) {
				for (const key in oldProps) if (!isReservedProp(key) && !(key in newProps)) hostPatchProp(el, key, oldProps[key], null, namespace, parentComponent);
			}
			for (const key in newProps) {
				if (isReservedProp(key)) continue;
				const next = newProps[key];
				const prev = oldProps[key];
				if (next !== prev && key !== "value") hostPatchProp(el, key, prev, next, namespace, parentComponent);
			}
			if ("value" in newProps) hostPatchProp(el, "value", oldProps.value, newProps.value, namespace);
		}
	};
	const processFragment = (n1, n2, container, anchor, parentComponent, parentSuspense, namespace, slotScopeIds, optimized) => {
		const fragmentStartAnchor = n2.el = n1 ? n1.el : hostCreateText("");
		const fragmentEndAnchor = n2.anchor = n1 ? n1.anchor : hostCreateText("");
		let { patchFlag, dynamicChildren, slotScopeIds: fragmentSlotScopeIds } = n2;
		if (fragmentSlotScopeIds) slotScopeIds = slotScopeIds ? slotScopeIds.concat(fragmentSlotScopeIds) : fragmentSlotScopeIds;
		if (n1 == null) {
			hostInsert(fragmentStartAnchor, container, anchor);
			hostInsert(fragmentEndAnchor, container, anchor);
			mountChildren(n2.children || [], container, fragmentEndAnchor, parentComponent, parentSuspense, namespace, slotScopeIds, optimized);
		} else if (patchFlag > 0 && patchFlag & 64 && dynamicChildren && n1.dynamicChildren && n1.dynamicChildren.length === dynamicChildren.length) {
			patchBlockChildren(n1.dynamicChildren, dynamicChildren, container, parentComponent, parentSuspense, namespace, slotScopeIds);
			if (n2.key != null || parentComponent && n2 === parentComponent.subTree) traverseStaticChildren(n1, n2, true);
		} else patchChildren(n1, n2, container, fragmentEndAnchor, parentComponent, parentSuspense, namespace, slotScopeIds, optimized);
	};
	const processComponent = (n1, n2, container, anchor, parentComponent, parentSuspense, namespace, slotScopeIds, optimized) => {
		n2.slotScopeIds = slotScopeIds;
		if (n1 == null) {
			if (n2.shapeFlag & 512) parentComponent.ctx.activate(n2, container, anchor, namespace, optimized);
			else mountComponent(n2, container, anchor, parentComponent, parentSuspense, namespace, optimized);
		} else updateComponent(n1, n2, optimized);
	};
	const mountComponent = (initialVNode, container, anchor, parentComponent, parentSuspense, namespace, optimized) => {
		const instance = initialVNode.component = createComponentInstance(initialVNode, parentComponent, parentSuspense);
		if (isKeepAlive(initialVNode)) instance.ctx.renderer = internals;
		setupComponent(instance, false, optimized);
		if (instance.asyncDep) {
			parentSuspense && parentSuspense.registerDep(instance, setupRenderEffect, optimized, namespace);
			if (!initialVNode.el) {
				const placeholder = instance.subTree = createVNode(Comment);
				processCommentNode(null, placeholder, container, anchor);
				initialVNode.placeholder = placeholder.el;
			}
		} else setupRenderEffect(instance, initialVNode, container, anchor, parentSuspense, namespace, optimized);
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
				const { bm, m, parent, root, type } = instance;
				const isAsyncWrapperVNode = isAsyncWrapper(initialVNode);
				toggleRecurse(instance, false);
				if (bm) invokeArrayFns(bm);
				if (!isAsyncWrapperVNode && (vnodeHook = props && props.onVnodeBeforeMount)) invokeVNodeHook(vnodeHook, parent, initialVNode);
				toggleRecurse(instance, true);
				if (el && hydrateNode) {
					const hydrateSubTree = () => {
						instance.subTree = renderComponentRoot(instance);
						hydrateNode(el, instance.subTree, instance, parentSuspense, null);
					};
					if (isAsyncWrapperVNode && type.__asyncHydrate) type.__asyncHydrate(el, instance, hydrateSubTree);
					else hydrateSubTree();
				} else {
					if (root.ce && root.ce._hasShadowRoot()) root.ce._injectChildStyle(type, instance.parent ? instance.parent.type : void 0);
					const subTree = instance.subTree = renderComponentRoot(instance);
					patch(null, subTree, container, anchor, instance, parentSuspense, namespace);
					initialVNode.el = subTree.el;
				}
				if (m) queuePostRenderEffect(m, parentSuspense);
				if (!isAsyncWrapperVNode && (vnodeHook = props && props.onVnodeMounted)) {
					const scopedInitialVNode = initialVNode;
					queuePostRenderEffect(() => invokeVNodeHook(vnodeHook, parent, scopedInitialVNode), parentSuspense);
				}
				if (initialVNode.shapeFlag & 256 || parent && isAsyncWrapper(parent.vnode) && parent.vnode.shapeFlag & 256) instance.a && queuePostRenderEffect(instance.a, parentSuspense);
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
								if (parentSuspense && parentSuspense.pendingBranch) queuePostRenderEffect(retry, parentSuspense);
								else update();
							};
							retry.flags = 48;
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
				} else next = vnode;
				if (bu) invokeArrayFns(bu);
				if (vnodeHook = next.props && next.props.onVnodeBeforeUpdate) invokeVNodeHook(vnodeHook, parent, next, vnode);
				toggleRecurse(instance, true);
				const nextTree = renderComponentRoot(instance);
				const prevTree = instance.subTree;
				instance.subTree = nextTree;
				patch(prevTree, nextTree, hostParentNode(prevTree.el || resolveAsyncComponentPlaceholder(prevTree)), getNextHostNode(prevTree), instance, parentSuspense, namespace);
				next.el = nextTree.el;
				if (originNext === null) updateHOCHostEl(instance, nextTree.el);
				if (u) queuePostRenderEffect(u, parentSuspense);
				if (vnodeHook = next.props && next.props.onVnodeUpdated) queuePostRenderEffect(() => invokeVNodeHook(vnodeHook, parent, next, vnode), parentSuspense);
			}
		};
		instance.scope.on();
		const effect = instance.effect = new ReactiveEffect(componentUpdateFn);
		instance.scope.off();
		const update = instance.update = effect.run.bind(effect);
		const job = instance.job = effect.runIfDirty.bind(effect);
		job.i = instance;
		job.id = instance.uid;
		effect.scheduler = () => queueJob(job);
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
				patchKeyedChildren(c1, c2, container, anchor, parentComponent, parentSuspense, namespace, slotScopeIds, optimized);
				return;
			} else if (patchFlag & 256) {
				patchUnkeyedChildren(c1, c2, container, anchor, parentComponent, parentSuspense, namespace, slotScopeIds, optimized);
				return;
			}
		}
		if (shapeFlag & 8) {
			if (prevShapeFlag & 16) unmountChildren(c1, parentComponent, parentSuspense);
			if (c2 !== c1) hostSetElementText(container, c2);
		} else if (prevShapeFlag & 16) {
			if (shapeFlag & 16) patchKeyedChildren(c1, c2, container, anchor, parentComponent, parentSuspense, namespace, slotScopeIds, optimized);
			else unmountChildren(c1, parentComponent, parentSuspense, true);
		} else {
			if (prevShapeFlag & 8) hostSetElementText(container, "");
			if (shapeFlag & 16) mountChildren(c2, container, anchor, parentComponent, parentSuspense, namespace, slotScopeIds, optimized);
		}
	};
	const patchUnkeyedChildren = (c1, c2, container, anchor, parentComponent, parentSuspense, namespace, slotScopeIds, optimized) => {
		c1 = c1 || EMPTY_ARR;
		c2 = c2 || EMPTY_ARR;
		const oldLength = c1.length;
		const newLength = c2.length;
		const commonLength = Math.min(oldLength, newLength);
		let i = 0;
		for (; i < commonLength; i++) {
			const nextChild = c2[i] = optimized ? cloneIfMounted(c2[i]) : normalizeVNode(c2[i]);
			patch(c1[i], nextChild, container, null, parentComponent, parentSuspense, namespace, slotScopeIds, optimized);
		}
		if (oldLength > newLength) unmountChildren(c1, parentComponent, parentSuspense, true, false, commonLength);
		else mountChildren(c2, container, anchor, parentComponent, parentSuspense, namespace, slotScopeIds, optimized, commonLength);
	};
	const patchKeyedChildren = (c1, c2, container, parentAnchor, parentComponent, parentSuspense, namespace, slotScopeIds, optimized) => {
		let i = 0;
		const l2 = c2.length;
		let e1 = c1.length - 1;
		let e2 = l2 - 1;
		while (i <= e1 && i <= e2) {
			const n1 = c1[i];
			const n2 = c2[i] = optimized ? cloneIfMounted(c2[i]) : normalizeVNode(c2[i]);
			if (isSameVNodeType(n1, n2)) patch(n1, n2, container, null, parentComponent, parentSuspense, namespace, slotScopeIds, optimized);
			else break;
			i++;
		}
		while (i <= e1 && i <= e2) {
			const n1 = c1[e1];
			const n2 = c2[e2] = optimized ? cloneIfMounted(c2[e2]) : normalizeVNode(c2[e2]);
			if (isSameVNodeType(n1, n2)) patch(n1, n2, container, null, parentComponent, parentSuspense, namespace, slotScopeIds, optimized);
			else break;
			e1--;
			e2--;
		}
		if (i > e1) {
			if (i <= e2) {
				const nextPos = e2 + 1;
				const anchor = nextPos < l2 ? c2[nextPos].el : parentAnchor;
				while (i <= e2) {
					patch(null, c2[i] = optimized ? cloneIfMounted(c2[i]) : normalizeVNode(c2[i]), container, anchor, parentComponent, parentSuspense, namespace, slotScopeIds, optimized);
					i++;
				}
			}
		} else if (i > e2) while (i <= e1) {
			unmount(c1[i], parentComponent, parentSuspense, true);
			i++;
		}
		else {
			const s1 = i;
			const s2 = i;
			const keyToNewIndexMap = /* @__PURE__ */ new Map();
			for (i = s2; i <= e2; i++) {
				const nextChild = c2[i] = optimized ? cloneIfMounted(c2[i]) : normalizeVNode(c2[i]);
				if (nextChild.key != null) keyToNewIndexMap.set(nextChild.key, i);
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
				if (prevChild.key != null) newIndex = keyToNewIndexMap.get(prevChild.key);
				else for (j = s2; j <= e2; j++) if (newIndexToOldIndexMap[j - s2] === 0 && isSameVNodeType(prevChild, c2[j])) {
					newIndex = j;
					break;
				}
				if (newIndex === void 0) unmount(prevChild, parentComponent, parentSuspense, true);
				else {
					newIndexToOldIndexMap[newIndex - s2] = i + 1;
					if (newIndex >= maxNewIndexSoFar) maxNewIndexSoFar = newIndex;
					else moved = true;
					patch(prevChild, c2[newIndex], container, null, parentComponent, parentSuspense, namespace, slotScopeIds, optimized);
					patched++;
				}
			}
			const increasingNewIndexSequence = moved ? getSequence(newIndexToOldIndexMap) : EMPTY_ARR;
			j = increasingNewIndexSequence.length - 1;
			for (i = toBePatched - 1; i >= 0; i--) {
				const nextIndex = s2 + i;
				const nextChild = c2[nextIndex];
				const anchorVNode = c2[nextIndex + 1];
				const anchor = nextIndex + 1 < l2 ? anchorVNode.el || resolveAsyncComponentPlaceholder(anchorVNode) : parentAnchor;
				if (newIndexToOldIndexMap[i] === 0) patch(null, nextChild, container, anchor, parentComponent, parentSuspense, namespace, slotScopeIds, optimized);
				else if (moved) {
					if (j < 0 || i !== increasingNewIndexSequence[j]) move(nextChild, container, anchor, 2);
					else j--;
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
			for (let i = 0; i < children.length; i++) move(children[i], container, anchor, moveType);
			hostInsert(vnode.anchor, container, anchor);
			return;
		}
		if (type === Static) {
			moveStaticNode(vnode, container, anchor);
			return;
		}
		if (moveType !== 2 && shapeFlag & 1 && transition) {
			if (moveType === 0) {
				if (transition.persisted && !el[leaveCbKey]) hostInsert(el, container, anchor);
				else {
					transition.beforeEnter(el);
					hostInsert(el, container, anchor);
					queuePostRenderEffect(() => transition.enter(el), parentSuspense);
				}
			} else {
				const { leave, delayLeave, afterLeave } = transition;
				const remove2 = () => {
					if (vnode.ctx.isUnmounted) hostRemove(el);
					else hostInsert(el, container, anchor);
				};
				const performLeave = () => {
					const wasLeaving = el._isLeaving || !!el[leaveCbKey];
					if (el._isLeaving) el[leaveCbKey](true);
					if (transition.persisted && !wasLeaving) remove2();
					else leave(el, () => {
						remove2();
						afterLeave && afterLeave();
					});
				};
				if (delayLeave) delayLeave(el, remove2, performLeave);
				else performLeave();
			}
		} else hostInsert(el, container, anchor);
	};
	const unmount = (vnode, parentComponent, parentSuspense, doRemove = false, optimized = false) => {
		const { type, props, ref, children, dynamicChildren, shapeFlag, patchFlag, dirs, cacheIndex, memo } = vnode;
		if (patchFlag === -2 || dynamicChildren && dynamicChildren.hasOnce) optimized = false;
		if (ref != null) {
			pauseTracking();
			setRef(ref, null, parentSuspense, vnode, true);
			resetTracking();
		}
		if (cacheIndex != null && (!vnode.ctx || vnode.ctx === parentComponent)) parentComponent.renderCache[cacheIndex] = void 0;
		if (shapeFlag & 256 && parentComponent.ctx.deactivate(vnode)) return;
		const shouldInvokeDirs = shapeFlag & 1 && dirs;
		const shouldInvokeVnodeHook = !isAsyncWrapper(vnode);
		let vnodeHook;
		if (shouldInvokeVnodeHook && (vnodeHook = props && props.onVnodeBeforeUnmount)) invokeVNodeHook(vnodeHook, parentComponent, vnode);
		if (shapeFlag & 6) unmountComponent(vnode.component, parentSuspense, doRemove);
		else {
			if (shapeFlag & 128) {
				vnode.suspense.unmount(parentSuspense, doRemove);
				return;
			}
			if (shouldInvokeDirs) invokeDirectiveHook(vnode, null, parentComponent, "beforeUnmount");
			if (shapeFlag & 64) vnode.type.remove(vnode, parentComponent, parentSuspense, internals, doRemove);
			else if (dynamicChildren && !dynamicChildren.hasOnce && (type !== Fragment || patchFlag > 0 && patchFlag & 64)) unmountChildren(dynamicChildren, parentComponent, parentSuspense, false, true);
			else if (type === Fragment && patchFlag & 384 || !optimized && shapeFlag & 16) unmountChildren(children, parentComponent, parentSuspense);
			if (doRemove) remove(vnode);
		}
		const shouldInvalidateMemo = memo != null && cacheIndex == null;
		if (shouldInvokeVnodeHook && (vnodeHook = props && props.onVnodeUnmounted) || shouldInvokeDirs || shouldInvalidateMemo) queuePostRenderEffect(() => {
			vnodeHook && invokeVNodeHook(vnodeHook, parentComponent, vnode);
			shouldInvokeDirs && invokeDirectiveHook(vnode, null, parentComponent, "unmounted");
			if (shouldInvalidateMemo) vnode.el = null;
		}, parentSuspense);
	};
	const remove = (vnode) => {
		const { type, el, anchor, transition } = vnode;
		const isFragment = type === Fragment;
		if (isFragment && !transition) {
			removeFragment(el, anchor);
			return;
		}
		if (type === Static) {
			removeStaticNode(vnode);
			if (transition && !transition.persisted && transition.afterLeave) transition.afterLeave();
			return;
		}
		const leavingNode = isFragment ? getTransitionRoot(vnode) : vnode;
		const performRemove = () => {
			if (isFragment) {
				if (hostParentNode(el)) removeFragment(el, anchor);
			} else hostRemove(el);
			if (transition && !transition.persisted && transition.afterLeave) transition.afterLeave();
		};
		if (leavingNode && leavingNode.shapeFlag & 1 && transition && !transition.persisted) {
			const { leave, delayLeave } = transition;
			const leavingEl = leavingNode.el;
			const performLeave = () => leave(leavingEl, performRemove);
			if (delayLeave) delayLeave(leavingEl, performRemove, performLeave);
			else performLeave();
		} else performRemove();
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
		if (bum) invokeArrayFns(bum);
		scope.stop();
		if (job) {
			job.flags |= 8;
			unmount(subTree, instance, parentSuspense, doRemove);
		} else if (subTree) {
			subTree.transition = instance.vnode.transition;
			unmount(subTree, instance, parentSuspense, doRemove);
		}
		if (um) queuePostRenderEffect(um, parentSuspense);
		const markUnmounted = () => {
			instance.isUnmounted = true;
		};
		markUnmounted.flags = 16;
		queuePostRenderEffect(markUnmounted, parentSuspense);
	};
	const unmountChildren = (children, parentComponent, parentSuspense, doRemove = false, optimized = false, start = 0) => {
		for (let i = start; i < children.length; i++) unmount(children[i], parentComponent, parentSuspense, doRemove, optimized);
	};
	const getNextHostNode = (vnode) => {
		if (vnode.shapeFlag & 6) return getNextHostNode(vnode.component.subTree);
		if (vnode.shapeFlag & 128) return vnode.suspense.next();
		const el = hostNextSibling(vnode.anchor || vnode.el);
		const teleportEnd = el && el[TeleportEndKey];
		return teleportEnd ? hostNextSibling(teleportEnd) : el;
	};
	const render = (vnode, container, namespace) => {
		flushOnAppMount(() => {
			if (vnode == null) {
				if (container._vnode) unmount(container._vnode, null, null, true);
			} else patch(container._vnode || null, vnode, container, null, null, null, namespace);
			container._vnode = vnode;
		}, vnode && container._vnode ? void 0 : vnode && vnode.component ? vnode.component.uid : getNextUid());
	};
	const internals = {
		p: patch,
		um: unmount,
		m: move,
		r: remove,
		mt: mountComponent,
		mc: mountChildren,
		pc: patchChildren,
		pbc: patchBlockChildren,
		n: getNextHostNode,
		o: options
	};
	let hydrate;
	let hydrateNode;
	if (createHydrationFns) [hydrate, hydrateNode] = createHydrationFns(internals);
	return {
		render,
		hydrate,
		createApp: createAppAPI(render, hydrate)
	};
}
function resolveChildrenNamespace({ type, props }, currentNamespace) {
	return currentNamespace === "svg" && type === "foreignObject" || currentNamespace === "mathml" && type === "annotation-xml" && props && props.encoding && props.encoding.includes("html") ? void 0 : currentNamespace;
}
function toggleRecurse({ effect, job }, allowed) {
	if (allowed) {
		effect.flags |= 32;
		job.flags |= 4;
	} else {
		effect.flags &= -33;
		job.flags &= -5;
	}
}
function needTransition(parentSuspense, transition) {
	return (!parentSuspense || parentSuspense && !parentSuspense.pendingBranch) && transition && !transition.persisted;
}
function traverseStaticChildren(n1, n2, shallow = false) {
	const ch1 = n1.children;
	const ch2 = n2.children;
	if (isArray$1(ch1) && isArray$1(ch2)) for (let i = 0; i < ch1.length; i++) {
		const c1 = ch1[i];
		let c2 = ch2[i];
		if (c2.shapeFlag & 1 && !c2.dynamicChildren) {
			if (c2.patchFlag <= 0 || c2.patchFlag === 32) {
				c2 = ch2[i] = cloneIfMounted(ch2[i]);
				c2.el = c1.el;
			}
			if (!shallow && c2.patchFlag !== -2) traverseStaticChildren(c1, c2);
		}
		if (c2.type === Text) {
			if (c2.patchFlag === -1) c2 = ch2[i] = cloneIfMounted(c2);
			c2.el = c1.el;
		}
		if (c2.type === Static) {
			c2 = ch2[i] = cloneIfMounted(c2);
			c2.el = c1.el;
			c2.anchor = c1.anchor;
		}
		if (c2.type === Comment && !c2.el) c2.el = c1.el;
	}
}
function getSequence(arr) {
	const p = arr.slice();
	const result = [0];
	let i, j, u, v, c;
	const len = arr.length;
	for (i = 0; i < len; i++) {
		const arrI = arr[i];
		if (arrI !== 0) {
			j = result[result.length - 1];
			if (arr[j] < arrI) {
				p[i] = j;
				result.push(i);
				continue;
			}
			u = 0;
			v = result.length - 1;
			while (u < v) {
				c = u + v >> 1;
				if (arr[result[c]] < arrI) u = c + 1;
				else v = c;
			}
			if (arrI < arr[result[u]]) {
				if (u > 0) p[i] = result[u - 1];
				result[u] = i;
			}
		}
	}
	u = result.length;
	v = result[u - 1];
	while (u-- > 0) {
		result[u] = v;
		v = p[v];
	}
	return result;
}
function locateUnresolvedAsyncRoot(instance) {
	const subComponent = instance.subTree.component;
	if (subComponent) {
		if (subComponent.asyncDep && !subComponent.asyncResolved) return subComponent;
		else return locateUnresolvedAsyncRoot(subComponent);
	}
}
function invalidateMount(hooks) {
	if (hooks) for (let i = 0; i < hooks.length; i++) hooks[i].flags |= 8;
}
function resolveAsyncComponentPlaceholder(anchorVnode) {
	if (anchorVnode.placeholder) return anchorVnode.placeholder;
	const instance = anchorVnode.component;
	if (instance) return resolveAsyncComponentPlaceholder(instance.subTree);
	const suspense = anchorVnode.suspense;
	if (suspense && suspense.activeBranch) return resolveAsyncComponentPlaceholder(suspense.activeBranch);
	return null;
}
var isSuspense = (type) => type.__isSuspense;
var deferredEnterKey = /* @__PURE__ */ Symbol("_deferredEnter");
function queueEffectWithSuspense(fn, suspense) {
	if (suspense && suspense.pendingBranch) {
		if (isArray$1(fn)) suspense.effects.push(...fn);
		else suspense.effects.push(fn);
	} else queuePostFlushCb(fn);
}
var Fragment = /* @__PURE__ */ Symbol.for("v-fgt");
var Text = /* @__PURE__ */ Symbol.for("v-txt");
var Comment = /* @__PURE__ */ Symbol.for("v-cmt");
var Static = /* @__PURE__ */ Symbol.for("v-stc");
var blockStack = [];
var currentBlock = null;
function openBlock(disableTracking = false) {
	blockStack.push(currentBlock = disableTracking ? null : []);
}
function closeBlock() {
	blockStack.pop();
	currentBlock = blockStack[blockStack.length - 1] || null;
}
var isBlockTreeEnabled = 1;
function setBlockTracking(value, inVOnce = false) {
	isBlockTreeEnabled += value;
	if (value < 0 && currentBlock && inVOnce) currentBlock.hasOnce = true;
}
function setupBlock(vnode) {
	vnode.dynamicChildren = isBlockTreeEnabled > 0 ? currentBlock || EMPTY_ARR : null;
	closeBlock();
	if (isBlockTreeEnabled > 0 && currentBlock) currentBlock.push(vnode);
	return vnode;
}
function createElementBlock(type, props, children, patchFlag, dynamicProps, shapeFlag) {
	return setupBlock(createBaseVNode(type, props, children, patchFlag, dynamicProps, shapeFlag, true));
}
function createBlock(type, props, children, patchFlag, dynamicProps) {
	return setupBlock(createVNode(type, props, children, patchFlag, dynamicProps, true));
}
function isVNode(value) {
	return value ? value.__v_isVNode === true : false;
}
function isSameVNodeType(n1, n2) {
	return n1.type === n2.type && n1.key === n2.key;
}
var normalizeKey = ({ key }) => key != null ? key : null;
var normalizeRef = ({ ref, ref_key, ref_for }) => {
	if (typeof ref === "number") ref = "" + ref;
	return ref != null ? isString(ref) || /* @__PURE__ */ isRef(ref) || isFunction$1(ref) ? {
		i: currentRenderingInstance,
		r: ref,
		k: ref_key,
		f: !!ref_for
	} : ref : null;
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
		if (shapeFlag & 128) type.normalize(vnode);
	} else if (children) vnode.shapeFlag |= isString(children) ? 8 : 16;
	if (isBlockTreeEnabled > 0 && !isBlockNode && currentBlock && (vnode.patchFlag > 0 || shapeFlag & 6) && vnode.patchFlag !== 32) currentBlock.push(vnode);
	return vnode;
}
var createVNode = _createVNode;
function _createVNode(type, props = null, children = null, patchFlag = 0, dynamicProps = null, isBlockNode = false) {
	if (!type || type === NULL_DYNAMIC_COMPONENT) type = Comment;
	if (isVNode(type)) {
		const cloned = cloneVNode(type, props, true);
		if (children) normalizeChildren(cloned, children);
		if (isBlockTreeEnabled > 0 && !isBlockNode && currentBlock) {
			const index = cloned.shapeFlag & 6 ? currentBlock.indexOf(type) : -1;
			if (index > -1) currentBlock[index] = cloned;
			else currentBlock.push(cloned);
		}
		cloned.patchFlag = -2;
		return cloned;
	}
	if (isClassComponent(type)) type = type.__vccOpts;
	if (props) {
		props = guardReactiveProps(props);
		let { class: klass, style } = props;
		if (klass && !isString(klass)) props.class = normalizeClass(klass);
		if (isObject$2(style)) {
			if (/* @__PURE__ */ isProxy(style) && !isArray$1(style)) style = extend({}, style);
			props.style = normalizeStyle(style);
		}
	}
	const shapeFlag = isString(type) ? 1 : isSuspense(type) ? 128 : isTeleport(type) ? 64 : isObject$2(type) ? 4 : isFunction$1(type) ? 2 : 0;
	return createBaseVNode(type, props, children, patchFlag, dynamicProps, shapeFlag, isBlockNode, true);
}
function guardReactiveProps(props) {
	if (!props) return null;
	if (/* @__PURE__ */ isProxy(props)) return extend({}, props);
	return isInternalObject(props) ? extend({}, props[rawAttrsKey] || props) : props;
}
function cloneVNode(vnode, extraProps, mergeRef = false, cloneTransition = false) {
	const { props, ref, patchFlag, children, transition } = vnode;
	const mergedProps = extraProps ? mergeProps(props || {}, extraProps) : props;
	const cloned = {
		__v_isVNode: true,
		__v_skip: true,
		type: vnode.type,
		props: mergedProps,
		key: mergedProps && normalizeKey(mergedProps),
		ref: extraProps && extraProps.ref ? mergeRef && ref ? isArray$1(ref) ? ref.concat(normalizeRef(extraProps)) : [ref, normalizeRef(extraProps)] : normalizeRef(extraProps) : ref,
		scopeId: vnode.scopeId,
		slotScopeIds: vnode.slotScopeIds,
		children,
		target: vnode.target,
		targetStart: vnode.targetStart,
		targetAnchor: vnode.targetAnchor,
		staticCount: vnode.staticCount,
		shapeFlag: vnode.shapeFlag,
		patchFlag: extraProps && vnode.type !== Fragment ? patchFlag === -1 ? 16 : patchFlag | 16 : patchFlag,
		dynamicProps: vnode.dynamicProps,
		dynamicChildren: vnode.dynamicChildren,
		appContext: vnode.appContext,
		dirs: vnode.dirs,
		transition,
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
	if (transition && cloneTransition) setTransitionHooks(cloned, transition.clone(cloned));
	return cloned;
}
function createTextVNode(text = " ", flag = 0) {
	return createVNode(Text, null, text, flag);
}
function createCommentVNode(text = "", asBlock = false) {
	return asBlock ? (openBlock(), createBlock(Comment, null, text)) : createVNode(Comment, null, text);
}
function normalizeVNode(child) {
	if (child == null || typeof child === "boolean") return createVNode(Comment);
	else if (isArray$1(child)) return createVNode(Fragment, null, child.slice());
	else if (isVNode(child)) return cloneIfMounted(child);
	else return createVNode(Text, null, String(child));
}
function cloneIfMounted(child) {
	return child.el === null && child.patchFlag !== -1 || child.memo ? child : cloneVNode(child);
}
function normalizeChildren(vnode, children) {
	let type = 0;
	const { shapeFlag } = vnode;
	if (children == null) children = null;
	else if (isArray$1(children)) type = 16;
	else if (typeof children === "object") {
		if (shapeFlag & 65) {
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
			if (!slotFlag && !isInternalObject(children)) children._ctx = currentRenderingInstance;
			else if (slotFlag === 3 && currentRenderingInstance) {
				if (currentRenderingInstance.slots._ === 1) children._ = 1;
				else {
					children._ = 2;
					vnode.patchFlag |= 1024;
				}
			}
		}
	} else if (isFunction$1(children)) {
		if (shapeFlag & 65) {
			normalizeChildren(vnode, { default: children });
			return;
		}
		children = {
			default: children,
			_ctx: currentRenderingInstance
		};
		type = 32;
	} else {
		children = String(children);
		if (shapeFlag & 64) {
			type = 16;
			children = [createTextVNode(children)];
		} else type = 8;
	}
	vnode.children = children;
	vnode.shapeFlag |= type;
}
function mergeProps(...args) {
	const ret = {};
	for (let i = 0; i < args.length; i++) {
		const toMerge = args[i];
		for (const key in toMerge) if (key === "class") {
			if (ret.class !== toMerge.class) ret.class = normalizeClass([ret.class, toMerge.class]);
		} else if (key === "style") ret.style = normalizeStyle([ret.style, toMerge.style]);
		else if (isOn(key)) {
			const existing = ret[key];
			const incoming = toMerge[key];
			if (incoming && existing !== incoming && !(isArray$1(existing) && existing.includes(incoming))) ret[key] = existing ? [].concat(existing, incoming) : incoming;
			else if (incoming == null && existing == null && !isModelListener(key)) ret[key] = incoming;
		} else if (key !== "") ret[key] = toMerge[key];
	}
	return ret;
}
function invokeVNodeHook(hook, instance, vnode, prevVNode = null) {
	callWithAsyncErrorHandling(hook, instance, 7, [vnode, prevVNode]);
}
var emptyAppContext = /* @__PURE__ */ createAppContext();
var uid = 0;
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
		next: null,
		subTree: null,
		effect: null,
		update: null,
		job: null,
		scope: new EffectScope(true),
		render: null,
		proxy: null,
		exposed: null,
		exposeProxy: null,
		withProxy: null,
		provides: parent ? parent.provides : Object.create(appContext.provides),
		ids: parent ? parent.ids : [
			"",
			0,
			0
		],
		accessCache: null,
		renderCache: [],
		components: null,
		directives: null,
		propsOptions: normalizePropsOptions(type, appContext),
		emitsOptions: normalizeEmitsOptions(type, appContext),
		emit: null,
		emitted: null,
		propsDefaults: EMPTY_OBJ,
		inheritAttrs: type.inheritAttrs,
		ctx: EMPTY_OBJ,
		data: EMPTY_OBJ,
		props: EMPTY_OBJ,
		attrs: EMPTY_OBJ,
		slots: EMPTY_OBJ,
		refs: EMPTY_OBJ,
		setupState: EMPTY_OBJ,
		setupContext: null,
		suspense,
		suspenseId: suspense ? suspense.pendingId : 0,
		asyncDep: null,
		asyncResolved: false,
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
	instance.ctx = { _: instance };
	instance.root = parent ? parent.root : instance;
	instance.emit = emit.bind(null, instance);
	if (vnode.ce) vnode.ce(instance);
	return instance;
}
var currentInstance = null;
var getCurrentInstance = () => currentInstance || currentRenderingInstance;
var internalSetCurrentInstance;
var setInSSRSetupState;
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
	internalSetCurrentInstance = registerGlobalSetter(`__VUE_INSTANCE_SETTERS__`, (v) => currentInstance = v);
	setInSSRSetupState = registerGlobalSetter(`__VUE_SSR_SETTERS__`, (v) => isInSSRComponentSetup = v);
}
var setCurrentInstance = (instance) => {
	const prev = currentInstance;
	internalSetCurrentInstance(instance);
	instance.scope.on();
	return () => {
		instance.scope.off();
		internalSetCurrentInstance(prev);
	};
};
var unsetCurrentInstance = () => {
	currentInstance && currentInstance.scope.off();
	internalSetCurrentInstance(null);
};
function isStatefulComponent(instance) {
	return instance.vnode.shapeFlag & 4;
}
var isInSSRComponentSetup = false;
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
		const setupResult = callWithErrorHandling(setup, instance, 0, [instance.props, setupContext]);
		const isAsyncSetup = isPromise(setupResult);
		resetTracking();
		reset();
		if ((isAsyncSetup || instance.sp) && !isAsyncWrapper(instance)) markAsyncBoundary(instance);
		if (isAsyncSetup) {
			setupResult.then(unsetCurrentInstance, unsetCurrentInstance);
			if (isSSR) return setupResult.then((resolvedResult) => {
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
			else instance.asyncDep = setupResult;
		} else handleSetupResult(instance, setupResult, isSSR);
	} else finishComponentSetup(instance, isSSR);
}
function handleSetupResult(instance, setupResult, isSSR) {
	if (isFunction$1(setupResult)) {
		if (instance.type.__ssrInlineRender) instance.ssrRender = setupResult;
		else instance.render = setupResult;
	} else if (isObject$2(setupResult)) instance.setupState = proxyRefs(setupResult);
	finishComponentSetup(instance, isSSR);
}
function finishComponentSetup(instance, isSSR, skipOptions) {
	const Component = instance.type;
	if (!instance.render) instance.render = Component.render || NOOP;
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
var rawAttrsKey = /* @__PURE__ */ Symbol();
var attrsProxyHandlers = { get(target, key) {
	track(target, "get", "");
	return key === rawAttrsKey ? target : target[key];
} };
function createSetupContext(instance) {
	const expose = (exposed) => {
		instance.exposed = exposed || {};
	};
	return {
		attrs: new Proxy(instance.attrs, attrsProxyHandlers),
		slots: instance.slots,
		emit: instance.emit,
		expose
	};
}
function getComponentPublicInstance(instance) {
	if (instance.exposed) return instance.exposeProxy || (instance.exposeProxy = new Proxy(proxyRefs(markRaw(instance.exposed)), {
		get(target, key) {
			if (key in target) return target[key];
			else if (key in publicPropertiesMap) return publicPropertiesMap[key](instance);
		},
		has(target, key) {
			return key in target || key in publicPropertiesMap;
		}
	}));
	else return instance.proxy;
}
function getComponentName(Component, includeInferred = true) {
	return isFunction$1(Component) ? Component.displayName || Component.name : Component.name || includeInferred && Component.__name;
}
function isClassComponent(value) {
	return isFunction$1(value) && "__vccOpts" in value;
}
var computed = (getterOrOptions, debugOptions) => {
	return /* @__PURE__ */ computed$1(getterOrOptions, debugOptions, isInSSRComponentSetup);
};
function h(type, propsOrChildren, children) {
	try {
		setBlockTracking(-1);
		const l = arguments.length;
		if (l === 2) {
			if (isObject$2(propsOrChildren) && !isArray$1(propsOrChildren)) {
				if (isVNode(propsOrChildren)) return createVNode(type, null, [propsOrChildren]);
				return createVNode(type, propsOrChildren);
			} else return createVNode(type, null, propsOrChildren);
		} else {
			if (l > 3) children = Array.prototype.slice.call(arguments, 2);
			else if (l === 3 && isVNode(children)) children = [children];
			return createVNode(type, propsOrChildren, children);
		}
	} finally {
		setBlockTracking(1);
	}
}
var version = "3.5.48";
var warn = NOOP;
// node_modules/@vue/runtime-dom/dist/runtime-dom.esm-bundler.js
/**
* @vue/runtime-dom v3.5.48
* (c) 2018-present Yuxi (Evan) You and Vue contributors
* @license MIT
**/
var policy = void 0;
var tt$1 = typeof window !== "undefined" && window.trustedTypes;
if (tt$1) try {
	policy = /* @__PURE__ */ tt$1.createPolicy("vue", { createHTML: (val) => val });
} catch (e) {}
var unsafeToTrustedHTML = policy ? (val) => policy.createHTML(val) : (val) => val;
var svgNS = "http://www.w3.org/2000/svg";
var mathmlNS = "http://www.w3.org/1998/Math/MathML";
var doc = typeof document !== "undefined" ? document : null;
var templateContainer = doc && /* @__PURE__ */ doc.createElement("template");
var nodeOps = {
	insert: (child, parent, anchor) => {
		parent.insertBefore(child, anchor || null);
	},
	remove: (child) => {
		const parent = child.parentNode;
		if (parent) parent.removeChild(child);
	},
	createElement: (tag, namespace, is, props) => {
		const el = namespace === "svg" ? doc.createElementNS(svgNS, tag) : namespace === "mathml" ? doc.createElementNS(mathmlNS, tag) : is ? doc.createElement(tag, { is }) : doc.createElement(tag);
		if (tag === "select" && props && props.multiple != null) el.setAttribute("multiple", props.multiple);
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
	insertStaticContent(content, parent, anchor, namespace, start, end) {
		const before = anchor ? anchor.previousSibling : parent.lastChild;
		if (start && (start === end || start.nextSibling)) while (true) {
			parent.insertBefore(start.cloneNode(true), anchor);
			if (start === end || !(start = start.nextSibling)) break;
		}
		else {
			templateContainer.innerHTML = unsafeToTrustedHTML(namespace === "svg" ? `<svg>${content}</svg>` : namespace === "mathml" ? `<math>${content}</math>` : content);
			const template = templateContainer.content;
			if (namespace === "svg" || namespace === "mathml") {
				const wrapper = template.firstChild;
				while (wrapper.firstChild) template.appendChild(wrapper.firstChild);
				template.removeChild(wrapper);
			}
			parent.insertBefore(template, anchor);
		}
		return [before ? before.nextSibling : parent.firstChild, anchor ? anchor.previousSibling : parent.lastChild];
	}
};
var TRANSITION = "transition";
var ANIMATION = "animation";
var vtcKey = /* @__PURE__ */ Symbol("_vtc");
var DOMTransitionPropsValidators = {
	name: String,
	type: String,
	css: {
		type: Boolean,
		default: true
	},
	duration: [
		String,
		Number,
		Object
	],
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
var TransitionPropsValidators = /* @__PURE__ */ extend({}, BaseTransitionPropsValidators, DOMTransitionPropsValidators);
var decorate$1 = (t) => {
	t.displayName = "Transition";
	t.props = TransitionPropsValidators;
	return t;
};
var Transition = /* @__PURE__ */ decorate$1((props, { slots }) => h(BaseTransition, resolveTransitionProps(props), slots));
var callHook = (hook, args = []) => {
	if (isArray$1(hook)) hook.forEach((h2) => h2(...args));
	else if (hook) hook(...args);
};
var hasExplicitCallback = (hook) => {
	return hook ? isArray$1(hook) ? hook.some((h2) => h2.length > 1) : hook.length > 1 : false;
};
function resolveTransitionProps(rawProps) {
	const baseProps = {};
	for (const key in rawProps) if (!(key in DOMTransitionPropsValidators)) baseProps[key] = rawProps[key];
	if (rawProps.css === false) return baseProps;
	const { name = "v", type, duration, enterFromClass = `${name}-enter-from`, enterActiveClass = `${name}-enter-active`, enterToClass = `${name}-enter-to`, appearFromClass = enterFromClass, appearActiveClass = enterActiveClass, appearToClass = enterToClass, leaveFromClass = `${name}-leave-from`, leaveActiveClass = `${name}-leave-active`, leaveToClass = `${name}-leave-to` } = rawProps;
	const durations = normalizeDuration(duration);
	const enterDuration = durations && durations[0];
	const leaveDuration = durations && durations[1];
	const { onBeforeEnter, onEnter, onEnterCancelled, onLeave, onLeaveCancelled, onBeforeAppear = onBeforeEnter, onAppear = onEnter, onAppearCancelled = onEnterCancelled } = baseProps;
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
			const resolve = () => {
				if (el._enterResolve === resolve) finishEnter(el, isAppear, done);
			};
			el._enterResolve = resolve;
			callHook(hook, [el, resolve]);
			nextFrame(() => {
				removeTransitionClass(el, isAppear ? appearFromClass : enterFromClass);
				if (el._enterResolve !== resolve) return;
				addTransitionClass(el, isAppear ? appearToClass : enterToClass);
				if (!hasExplicitCallback(hook)) whenTransitionEnds(el, type, enterDuration, resolve);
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
			const resolve = () => {
				if (el._leaveResolve === resolve) finishLeave(el, done);
			};
			el._leaveResolve = resolve;
			addTransitionClass(el, leaveFromClass);
			if (!el._enterCancelled) {
				forceReflow(el);
				addTransitionClass(el, leaveActiveClass);
			} else {
				addTransitionClass(el, leaveActiveClass);
				forceReflow(el);
			}
			nextFrame(() => {
				if (el._leaveResolve !== resolve) return;
				removeTransitionClass(el, leaveFromClass);
				addTransitionClass(el, leaveToClass);
				if (!hasExplicitCallback(onLeave)) whenTransitionEnds(el, type, leaveDuration, resolve);
			});
			callHook(onLeave, [el, resolve]);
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
	if (duration == null) return null;
	else if (isObject$2(duration)) return [NumberOf(duration.enter), NumberOf(duration.leave)];
	else {
		const n = NumberOf(duration);
		return [n, n];
	}
}
function NumberOf(val) {
	return toNumber$1(val);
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
		if (!_vtc.size) el[vtcKey] = void 0;
	}
}
function nextFrame(cb) {
	requestAnimationFrame(() => {
		requestAnimationFrame(cb);
	});
}
var endId = 0;
function whenTransitionEnds(el, expectedType, explicitTimeout, resolve) {
	const id = el._endId = ++endId;
	const resolveIfNotStale = () => {
		if (id === el._endId) resolve();
	};
	if (explicitTimeout != null) return setTimeout(resolveIfNotStale, explicitTimeout);
	const { type, timeout, propCount } = getTransitionInfo(el, expectedType);
	if (!type) return resolve();
	const endEvent = type + "end";
	let ended = 0;
	const end = () => {
		el.removeEventListener(endEvent, onEnd);
		resolveIfNotStale();
	};
	const onEnd = (e) => {
		if (e.target === el && ++ended >= propCount) end();
	};
	setTimeout(() => {
		if (ended < propCount) end();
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
	const hasTransform = type === TRANSITION && /\b(?:transform|all)(?:,|$)/.test(getStyleProperties(`${TRANSITION}Property`).toString());
	return {
		type,
		timeout,
		propCount,
		hasTransform
	};
}
function getTimeout(delays, durations) {
	while (delays.length < durations.length) delays = delays.concat(delays);
	return Math.max(...durations.map((d, i) => toMs(d) + toMs(delays[i])));
}
function toMs(s) {
	if (s === "auto") return 0;
	return Number(s.slice(0, -1).replace(",", ".")) * 1e3;
}
function forceReflow(el) {
	return (el ? el.ownerDocument : document).body.offsetHeight;
}
function patchClass(el, value, isSVG) {
	const transitionClasses = el[vtcKey];
	if (transitionClasses) value = (value ? [value, ...transitionClasses] : [...transitionClasses]).join(" ");
	if (value == null) el.removeAttribute("class");
	else if (isSVG) el.setAttribute("class", value);
	else el.className = value;
}
var vShowOriginalDisplay = /* @__PURE__ */ Symbol("_vod");
var vShowHidden = /* @__PURE__ */ Symbol("_vsh");
var vShow = {
	name: "show",
	beforeMount(el, { value }, vnode) {
		el[vShowOriginalDisplay] = resolveOriginalDisplay(el, vnode);
		const { transition } = vnode;
		if (transition && value) transition.beforeEnter(el);
		else setDisplay(el, value);
	},
	mounted(el, { value }, { transition }) {
		if (transition && value) transition.enter(el);
	},
	updated(el, { value, oldValue }, { transition }) {
		if (!value === !oldValue) return;
		if (transition) {
			if (value) {
				transition.beforeEnter(el);
				setDisplay(el, true);
				transition.enter(el);
			} else transition.leave(el, () => {
				setDisplay(el, false);
			});
		} else setDisplay(el, value);
	},
	beforeUnmount(el, { value }) {
		setDisplay(el, value);
	}
};
function setDisplay(el, value) {
	el.style.display = value ? el[vShowOriginalDisplay] : "none";
	el[vShowHidden] = !value;
}
var scratch;
function resolveOriginalDisplay(el, { props }) {
	let display = el.style.display;
	const style = props && props.style;
	if (display === "none" && style) {
		patchStyle(scratch || (scratch = document.createElement("div")), null, style);
		display = scratch.style.display;
		scratch.style.cssText = "";
	}
	return display === "none" ? "" : display;
}
var CSS_VAR_TEXT = /* @__PURE__ */ Symbol("");
var displayRE = /(?:^|;)\s*display\s*:/;
function patchStyle(el, prev, next) {
	const style = el.style;
	const isCssString = isString(next);
	let hasControlledDisplay = false;
	if (next && !isCssString) {
		if (prev) {
			if (!isString(prev)) {
				for (const key in prev) if (next[key] == null) setStyle(style, key, "");
			} else for (const prevStyle of prev.split(";")) {
				const key = prevStyle.slice(0, prevStyle.indexOf(":")).trim();
				if (next[key] == null) setStyle(style, key, "");
			}
		}
		for (const key in next) {
			if (key === "display") hasControlledDisplay = true;
			const value = next[key];
			if (value != null) {
				if (!shouldPreserveTextareaResizeStyle(el, key, !isString(prev) && prev ? prev[key] : void 0, value)) setStyle(style, key, value);
			} else setStyle(style, key, "");
		}
	} else if (isCssString) {
		if (prev !== next) {
			const cssVarText = style[CSS_VAR_TEXT];
			if (cssVarText) next += ";" + cssVarText;
			style.cssText = next;
			hasControlledDisplay = displayRE.test(next);
		}
	} else if (prev) el.removeAttribute("style");
	if (vShowOriginalDisplay in el) {
		if (!isCssString || prev !== next) el[vShowOriginalDisplay] = hasControlledDisplay ? style.display : "";
		if (el[vShowHidden]) style.display = "none";
	}
}
var importantRE = /\s*!important$/;
function setStyle(style, name, val) {
	if (isArray$1(val)) val.forEach((v) => setStyle(style, name, v));
	else {
		if (val == null) val = "";
		if (name.startsWith("--")) {
			if (importantRE.test(val)) style.setProperty(name, val.replace(importantRE, ""), "important");
			else style.setProperty(name, val);
		} else {
			const prefixed = autoPrefix(style, name);
			if (importantRE.test(val)) style.setProperty(hyphenate$1(prefixed), val.replace(importantRE, ""), "important");
			else style[prefixed] = val;
		}
	}
}
var prefixes = [
	"Webkit",
	"Moz",
	"ms"
];
var prefixCache = {};
function autoPrefix(style, rawName) {
	const cached = prefixCache[rawName];
	if (cached) return cached;
	let name = camelize$1(rawName);
	if (name !== "filter" && name in style) return prefixCache[rawName] = name;
	name = capitalize(name);
	for (let i = 0; i < prefixes.length; i++) {
		const prefixed = prefixes[i] + name;
		if (prefixed in style) return prefixCache[rawName] = prefixed;
	}
	return rawName;
}
function shouldPreserveTextareaResizeStyle(el, key, prev, next) {
	return el.tagName === "TEXTAREA" && (key === "width" || key === "height") && isString(next) && prev === next;
}
var xlinkNS = "http://www.w3.org/1999/xlink";
function patchAttr(el, key, value, isSVG, instance, isBoolean = isSpecialBooleanAttr(key)) {
	if (isSVG && key.startsWith("xlink:")) {
		if (value == null) el.removeAttributeNS(xlinkNS, key.slice(6, key.length));
		else el.setAttributeNS(xlinkNS, key, value);
	} else if (value == null || isBoolean && !includeBooleanAttr(value)) el.removeAttribute(key);
	else el.setAttribute(key, isBoolean ? "" : isSymbol$1(value) ? String(value) : value);
}
function patchDOMProp(el, key, value, parentComponent, attrName) {
	if (key === "innerHTML" || key === "textContent") {
		if (value != null) el[key] = key === "innerHTML" ? unsafeToTrustedHTML(value) : value;
		return;
	}
	const tag = el.tagName;
	if (key === "value" && tag !== "PROGRESS" && !tag.includes("-")) {
		const oldValue = tag === "OPTION" ? el.getAttribute("value") || "" : el.value;
		const newValue = value == null ? el.type === "checkbox" ? "on" : "" : String(value);
		if (oldValue !== newValue || !("_value" in el)) el.value = newValue;
		if (value == null) el.removeAttribute(key);
		el._value = value;
		return;
	}
	let needRemove = false;
	if (value === "" || value == null) {
		const type = typeof el[key];
		if (type === "boolean") value = includeBooleanAttr(value);
		else if (value == null && type === "string") {
			value = "";
			needRemove = true;
		} else if (type === "number") {
			value = 0;
			needRemove = true;
		}
	}
	try {
		el[key] = value;
	} catch (e) {}
	needRemove && el.removeAttribute(attrName || key);
}
function addEventListener(el, event, handler, options) {
	el.addEventListener(event, handler, options);
}
function removeEventListener(el, event, handler, options) {
	el.removeEventListener(event, handler, options);
}
var veiKey = /* @__PURE__ */ Symbol("_vei");
function patchEvent(el, rawName, prevValue, nextValue, instance = null) {
	const invokers = el[veiKey] || (el[veiKey] = {});
	const existingInvoker = invokers[rawName];
	if (nextValue && existingInvoker) existingInvoker.value = nextValue;
	else {
		const [name, options] = parseName(rawName);
		if (nextValue) addEventListener(el, name, invokers[rawName] = createInvoker(nextValue, instance), options);
		else if (existingInvoker) {
			removeEventListener(el, name, existingInvoker, options);
			invokers[rawName] = void 0;
		}
	}
}
var optionsModifierRE = /(Once|Passive|Capture)$/;
var optionsModifierEventRE = /^on:?(?:Once|Passive|Capture)$/;
function parseName(name) {
	let options;
	let m;
	while ((m = name.match(optionsModifierRE)) && !optionsModifierEventRE.test(name)) {
		if (!options) options = {};
		name = name.slice(0, name.length - m[1].length);
		options[m[1].toLowerCase()] = true;
	}
	return [name[2] === ":" ? name.slice(3) : hyphenate$1(name.slice(2)), options];
}
var cachedNow = 0;
var p = /* @__PURE__ */ Promise.resolve();
var getNow = () => cachedNow || (p.then(() => cachedNow = 0), cachedNow = Date.now());
function createInvoker(initialValue, instance) {
	const invoker = (e) => {
		if (!e._vts) e._vts = Date.now();
		else if (e._vts <= invoker.attached) return;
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
				if (e._stopped) break;
				const handler = handlers[i];
				if (handler) callWithAsyncErrorHandling(handler, instance, 5, args);
			}
		} else callWithAsyncErrorHandling(value, instance, 5, [e]);
	};
	invoker.value = initialValue;
	invoker.attached = getNow();
	return invoker;
}
var isNativeOn = (key) => key.charCodeAt(0) === 111 && key.charCodeAt(1) === 110 && key.charCodeAt(2) > 96 && key.charCodeAt(2) < 123;
var patchProp = (el, key, prevValue, nextValue, namespace, parentComponent) => {
	const isSVG = namespace === "svg";
	if (key === "class") patchClass(el, nextValue, isSVG);
	else if (key === "style") patchStyle(el, prevValue, nextValue);
	else if (isOn(key)) {
		if (!isModelListener(key)) patchEvent(el, key, prevValue, nextValue, parentComponent);
	} else if (key[0] === "." ? (key = key.slice(1), true) : key[0] === "^" ? (key = key.slice(1), false) : shouldSetAsProp(el, key, nextValue, isSVG)) {
		patchDOMProp(el, key, nextValue);
		if (!el.tagName.includes("-") && (key === "value" || key === "checked" || key === "selected")) patchAttr(el, key, nextValue, isSVG, parentComponent, key !== "value");
	} else if (el._isVueCE && (shouldSetAsPropForVueCE(el, key) || el._def.__asyncLoader && (/[A-Z]/.test(key) || !isString(nextValue)))) patchDOMProp(el, camelize$1(key), nextValue, parentComponent, key);
	else {
		if (key === "true-value") el._trueValue = nextValue;
		else if (key === "false-value") el._falseValue = nextValue;
		patchAttr(el, key, nextValue, isSVG);
	}
};
function shouldSetAsProp(el, key, value, isSVG) {
	if (isSVG) {
		if (key === "innerHTML" || key === "textContent") return true;
		if (key in el && isNativeOn(key) && isFunction$1(value)) return true;
		return false;
	}
	if (key === "spellcheck" || key === "draggable" || key === "translate" || key === "autocorrect") return false;
	if (key === "sandbox" && el.tagName === "IFRAME") return false;
	if (key === "form") return false;
	if (key === "list" && el.tagName === "INPUT") return false;
	if (key === "type" && el.tagName === "TEXTAREA") return false;
	if (key === "width" || key === "height") {
		const tag = el.tagName;
		if (tag === "IMG" || tag === "VIDEO" || tag === "CANVAS" || tag === "SOURCE") return false;
	}
	if (isNativeOn(key) && isString(value)) return false;
	return key in el;
}
function shouldSetAsPropForVueCE(el, key) {
	const props = el._def.props;
	if (!props) return false;
	const camelKey = camelize$1(key);
	return Array.isArray(props) ? props.some((prop) => camelize$1(prop) === camelKey) : Object.keys(props).some((prop) => camelize$1(prop) === camelKey);
}
var getModelAssigner = (vnode) => {
	const fn = vnode.props["onUpdate:modelValue"] || false;
	return isArray$1(fn) ? (value) => invokeArrayFns(fn, value) : fn;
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
var assignKey = /* @__PURE__ */ Symbol("_assign");
var initialValueKey = /* @__PURE__ */ Symbol("_initialValue");
function castValue(value, trim, number) {
	if (trim) value = value.trim();
	if (number) value = looseToNumber$1(value);
	return value;
}
var vModelText = {
	created(el, { modifiers: { lazy, trim, number } }, vnode) {
		if (el.parentNode) {
			if (el.type === "text") el[initialValueKey] = el.defaultValue.replace(/[\r\n]/g, "");
			else if (el.type === "textarea") el[initialValueKey] = el.defaultValue.replace(/\r\n?/g, "\n");
		}
		el[assignKey] = getModelAssigner(vnode);
		const castToNumber = number || vnode.props && vnode.props.type === "number";
		addEventListener(el, lazy ? "change" : "input", (e) => {
			if (e.target.composing) return;
			el[assignKey](castValue(el.value, trim, castToNumber));
		});
		if (trim || castToNumber) addEventListener(el, "change", () => {
			el.value = castValue(el.value, trim, castToNumber);
		});
		if (!lazy) {
			addEventListener(el, "compositionstart", onCompositionStart);
			addEventListener(el, "compositionend", onCompositionEnd);
			addEventListener(el, "change", onCompositionEnd);
		}
	},
	mounted(el, { value, modifiers: { trim, number } }) {
		const newValue = value == null ? "" : value;
		const initialValue = el[initialValueKey];
		delete el[initialValueKey];
		if (initialValue !== void 0 && (el.type === "text" || el.type === "textarea") && el.value !== initialValue) el[assignKey](castValue(el.value, trim, number));
		else el.value = newValue;
	},
	beforeUpdate(el, { value, oldValue, modifiers: { lazy, trim, number } }, vnode) {
		el[assignKey] = getModelAssigner(vnode);
		if (el.composing) return;
		const elValue = (number || el.type === "number") && !/^0\d/.test(el.value) ? looseToNumber$1(el.value) : el.value;
		const newValue = value == null ? "" : value;
		if (elValue === newValue) return;
		const rootNode = el.getRootNode();
		if ((rootNode instanceof Document || rootNode instanceof ShadowRoot) && rootNode.activeElement === el && el.type !== "range") {
			if (lazy && value === oldValue) return;
			if (trim && el.value.trim() === newValue) return;
		}
		el.value = newValue;
	}
};
var vModelCheckbox = {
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
				if (checked && !found) assign(modelValue.concat(elementValue));
				else if (!checked && found) {
					const filtered = [...modelValue];
					filtered.splice(index, 1);
					assign(filtered);
				}
			} else if (isSet(modelValue)) {
				const cloned = new Set(modelValue);
				if (checked) cloned.add(elementValue);
				else cloned.delete(elementValue);
				assign(cloned);
			} else assign(getCheckboxValue(el, checked));
		});
	},
	mounted: setChecked,
	beforeUpdate(el, binding, vnode) {
		el[assignKey] = getModelAssigner(vnode);
		setChecked(el, binding, vnode);
	}
};
function setChecked(el, { value, oldValue }, vnode) {
	el._modelValue = value;
	let checked;
	if (isArray$1(value)) checked = looseIndexOf(value, vnode.props.value) > -1;
	else if (isSet(value)) checked = value.has(vnode.props.value);
	else {
		if (value === oldValue) return;
		checked = looseEqual(value, getCheckboxValue(el, true));
	}
	if (el.checked !== checked) el.checked = checked;
}
var vModelSelect = {
	deep: true,
	created(el, { value, modifiers: { number } }, vnode) {
		el._modelValue = value;
		addEventListener(el, "change", () => {
			const selectedVal = Array.prototype.filter.call(el.options, (o) => o.selected).map((o) => number ? looseToNumber$1(getValue$1(o)) : getValue$1(o));
			const multiple = el.multiple;
			const assignedValue = multiple ? isSet(el._modelValue) ? new Set(selectedVal) : selectedVal : selectedVal[0];
			const pending = el._pendingValue = [multiple, multiple ? isArray$1(assignedValue) ? selectedVal.slice() : selectedVal : assignedValue];
			try {
				el[assignKey](assignedValue);
			} finally {
				nextTick(() => {
					if (el._pendingValue === pending) el._pendingValue = void 0;
				});
			}
		});
		el[assignKey] = getModelAssigner(vnode);
	},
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
		if (!pending || pending[0] !== el.multiple || !isSameSelectValue(value, pending[1], pending[0])) setSelected(el, value, number);
	}
};
function isSameSelectValue(value, assignedValue, multiple) {
	if (!multiple) return looseEqual(value, assignedValue);
	if (isArray$1(value)) return looseEqual(value, assignedValue);
	if (isSet(value)) {
		if (value.size !== assignedValue.length) return false;
		for (const item of assignedValue) if (!value.has(item)) return false;
		return true;
	}
	return false;
}
function setSelected(el, value, number = false) {
	const isMultiple = el.multiple;
	const isArrayValue = isArray$1(value);
	if (isMultiple && !isArrayValue && !isSet(value)) return;
	for (let i = 0, l = el.options.length; i < l; i++) {
		const option = el.options[i];
		const optionValue = getValue$1(option);
		if (isMultiple) {
			if (isArrayValue) {
				const optionType = typeof optionValue;
				if (optionType === "string" || optionType === "number") option.selected = value.some((v) => String(v) === String(optionValue));
				else option.selected = looseIndexOf(value, optionValue) > -1;
			} else option.selected = value.has(optionValue) || number && typeof optionValue === "string" && value.has(looseToNumber$1(optionValue));
		} else if (looseEqual(getValue$1(option), value)) {
			if (el.selectedIndex !== i) el.selectedIndex = i;
			return;
		}
	}
	if (!isMultiple && el.selectedIndex !== -1) el.selectedIndex = -1;
}
function getValue$1(el) {
	return "_value" in el ? el._value : el.value;
}
function getCheckboxValue(el, checked) {
	const key = checked ? "_trueValue" : "_falseValue";
	return key in el ? el[key] : checked;
}
var systemModifiers = [
	"ctrl",
	"shift",
	"alt",
	"meta"
];
var modifierGuards = {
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
var withModifiers = (fn, modifiers) => {
	if (!fn) return fn;
	const cache = fn._withMods || (fn._withMods = {});
	const cacheKey = modifiers.join(".");
	return cache[cacheKey] || (cache[cacheKey] = ((event, ...args) => {
		for (let i = 0; i < modifiers.length; i++) {
			const guard = modifierGuards[modifiers[i]];
			if (guard && guard(event, modifiers)) return;
		}
		return fn(event, ...args);
	}));
};
var keyNames = {
	esc: "escape",
	space: " ",
	up: "arrow-up",
	left: "arrow-left",
	right: "arrow-right",
	down: "arrow-down",
	delete: "backspace"
};
var withKeys = (fn, modifiers) => {
	const cache = fn._withKeys || (fn._withKeys = {});
	const cacheKey = modifiers.join(".");
	const cached = cache[cacheKey];
	if (cached) return cached;
	const hasButtonModifier = modifiers.some((m) => m === "left" || m === "right");
	return cache[cacheKey] = ((event) => {
		if (!("key" in event)) {
			if (hasButtonModifier) return fn(event);
			return;
		}
		const eventKey = hyphenate$1(event.key);
		if (modifiers.some((k) => k === eventKey || keyNames[k] === eventKey)) return fn(event);
	});
};
var rendererOptions = /* @__PURE__ */ extend({ patchProp }, nodeOps);
var renderer;
function ensureRenderer() {
	return renderer || (renderer = createRenderer(rendererOptions));
}
var createApp = ((...args) => {
	const app = ensureRenderer().createApp(...args);
	const { mount } = app;
	app.mount = (containerOrSelector) => {
		const container = normalizeContainer(containerOrSelector);
		if (!container) return;
		const component = app._component;
		if (!isFunction$1(component) && !component.render && !component.template) component.template = container.innerHTML;
		if (container.nodeType === 1) container.textContent = "";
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
	if (container instanceof SVGElement) return "svg";
	if (typeof MathMLElement === "function" && container instanceof MathMLElement) return "mathml";
}
function normalizeContainer(container) {
	if (isString(container)) return document.querySelector(container);
	return container;
}
// node_modules/lodash-es/_freeGlobal.js
/** Detect free variable `global` from Node.js. */
var freeGlobal = typeof global == "object" && global && global.Object === Object && global;
// node_modules/lodash-es/_root.js
/** Detect free variable `self`. */
var freeSelf = typeof self == "object" && self && self.Object === Object && self;
/** Used as a reference to the global object. */
var root = freeGlobal || freeSelf || Function("return this")();
// node_modules/lodash-es/_Symbol.js
/** Built-in value references. */
var Symbol$1 = root.Symbol;
// node_modules/lodash-es/_getRawTag.js
/** Used for built-in method references. */
var objectProto$4 = Object.prototype;
/** Used to check objects for own properties. */
var hasOwnProperty$10 = objectProto$4.hasOwnProperty;
/**
* Used to resolve the
* [`toStringTag`](http://ecma-international.org/ecma-262/7.0/#sec-object.prototype.tostring)
* of values.
*/
var nativeObjectToString$1 = objectProto$4.toString;
/** Built-in value references. */
var symToStringTag$1 = Symbol$1 ? Symbol$1.toStringTag : void 0;
/**
* A specialized version of `baseGetTag` which ignores `Symbol.toStringTag` values.
*
* @private
* @param {*} value The value to query.
* @returns {string} Returns the raw `toStringTag`.
*/
function getRawTag(value) {
	var isOwn = hasOwnProperty$10.call(value, symToStringTag$1), tag = value[symToStringTag$1];
	try {
		value[symToStringTag$1] = void 0;
		var unmasked = true;
	} catch (e) {}
	var result = nativeObjectToString$1.call(value);
	if (unmasked) {
		if (isOwn) value[symToStringTag$1] = tag;
		else delete value[symToStringTag$1];
	}
	return result;
}
// node_modules/lodash-es/_objectToString.js
/**
* Used to resolve the
* [`toStringTag`](http://ecma-international.org/ecma-262/7.0/#sec-object.prototype.tostring)
* of values.
*/
var nativeObjectToString = Object.prototype.toString;
/**
* Converts `value` to a string using `Object.prototype.toString`.
*
* @private
* @param {*} value The value to convert.
* @returns {string} Returns the converted string.
*/
function objectToString(value) {
	return nativeObjectToString.call(value);
}
// node_modules/lodash-es/_baseGetTag.js
/** `Object#toString` result references. */
var nullTag = "[object Null]", undefinedTag = "[object Undefined]";
/** Built-in value references. */
var symToStringTag = Symbol$1 ? Symbol$1.toStringTag : void 0;
/**
* The base implementation of `getTag` without fallbacks for buggy environments.
*
* @private
* @param {*} value The value to query.
* @returns {string} Returns the `toStringTag`.
*/
function baseGetTag(value) {
	if (value == null) return value === void 0 ? undefinedTag : nullTag;
	return symToStringTag && symToStringTag in Object(value) ? getRawTag(value) : objectToString(value);
}
// node_modules/lodash-es/isObjectLike.js
/**
* Checks if `value` is object-like. A value is object-like if it's not `null`
* and has a `typeof` result of "object".
*
* @static
* @memberOf _
* @since 4.0.0
* @category Lang
* @param {*} value The value to check.
* @returns {boolean} Returns `true` if `value` is object-like, else `false`.
* @example
*
* _.isObjectLike({});
* // => true
*
* _.isObjectLike([1, 2, 3]);
* // => true
*
* _.isObjectLike(_.noop);
* // => false
*
* _.isObjectLike(null);
* // => false
*/
function isObjectLike(value) {
	return value != null && typeof value == "object";
}
// node_modules/lodash-es/isSymbol.js
/** `Object#toString` result references. */
var symbolTag$1 = "[object Symbol]";
/**
* Checks if `value` is classified as a `Symbol` primitive or object.
*
* @static
* @memberOf _
* @since 4.0.0
* @category Lang
* @param {*} value The value to check.
* @returns {boolean} Returns `true` if `value` is a symbol, else `false`.
* @example
*
* _.isSymbol(Symbol.iterator);
* // => true
*
* _.isSymbol('abc');
* // => false
*/
function isSymbol(value) {
	return typeof value == "symbol" || isObjectLike(value) && baseGetTag(value) == symbolTag$1;
}
// node_modules/lodash-es/_arrayMap.js
/**
* A specialized version of `_.map` for arrays without support for iteratee
* shorthands.
*
* @private
* @param {Array} [array] The array to iterate over.
* @param {Function} iteratee The function invoked per iteration.
* @returns {Array} Returns the new mapped array.
*/
function arrayMap(array, iteratee) {
	var index = -1, length = array == null ? 0 : array.length, result = Array(length);
	while (++index < length) result[index] = iteratee(array[index], index, array);
	return result;
}
// node_modules/lodash-es/isArray.js
/**
* Checks if `value` is classified as an `Array` object.
*
* @static
* @memberOf _
* @since 0.1.0
* @category Lang
* @param {*} value The value to check.
* @returns {boolean} Returns `true` if `value` is an array, else `false`.
* @example
*
* _.isArray([1, 2, 3]);
* // => true
*
* _.isArray(document.body.children);
* // => false
*
* _.isArray('abc');
* // => false
*
* _.isArray(_.noop);
* // => false
*/
var isArray = Array.isArray;
// node_modules/lodash-es/_baseToString.js
/** Used to convert symbols to primitives and strings. */
var symbolProto$1 = Symbol$1 ? Symbol$1.prototype : void 0, symbolToString = symbolProto$1 ? symbolProto$1.toString : void 0;
/**
* The base implementation of `_.toString` which doesn't convert nullish
* values to empty strings.
*
* @private
* @param {*} value The value to process.
* @returns {string} Returns the string.
*/
function baseToString(value) {
	if (typeof value == "string") return value;
	if (isArray(value)) return arrayMap(value, baseToString) + "";
	if (isSymbol(value)) return symbolToString ? symbolToString.call(value) : "";
	var result = value + "";
	return result == "0" && 1 / value == -1e400 ? "-0" : result;
}
// node_modules/lodash-es/_trimmedEndIndex.js
/** Used to match a single whitespace character. */
var reWhitespace = /\s/;
/**
* Used by `_.trim` and `_.trimEnd` to get the index of the last non-whitespace
* character of `string`.
*
* @private
* @param {string} string The string to inspect.
* @returns {number} Returns the index of the last non-whitespace character.
*/
function trimmedEndIndex(string) {
	var index = string.length;
	while (index-- && reWhitespace.test(string.charAt(index)));
	return index;
}
// node_modules/lodash-es/_baseTrim.js
/** Used to match leading whitespace. */
var reTrimStart = /^\s+/;
/**
* The base implementation of `_.trim`.
*
* @private
* @param {string} string The string to trim.
* @returns {string} Returns the trimmed string.
*/
function baseTrim(string) {
	return string ? string.slice(0, trimmedEndIndex(string) + 1).replace(reTrimStart, "") : string;
}
// node_modules/lodash-es/isObject.js
/**
* Checks if `value` is the
* [language type](http://www.ecma-international.org/ecma-262/7.0/#sec-ecmascript-language-types)
* of `Object`. (e.g. arrays, functions, objects, regexes, `new Number(0)`, and `new String('')`)
*
* @static
* @memberOf _
* @since 0.1.0
* @category Lang
* @param {*} value The value to check.
* @returns {boolean} Returns `true` if `value` is an object, else `false`.
* @example
*
* _.isObject({});
* // => true
*
* _.isObject([1, 2, 3]);
* // => true
*
* _.isObject(_.noop);
* // => true
*
* _.isObject(null);
* // => false
*/
function isObject$1(value) {
	var type = typeof value;
	return value != null && (type == "object" || type == "function");
}
// node_modules/lodash-es/toNumber.js
/** Used as references for various `Number` constants. */
var NAN = NaN;
/** Used to detect bad signed hexadecimal string values. */
var reIsBadHex = /^[-+]0x[0-9a-f]+$/i;
/** Used to detect binary string values. */
var reIsBinary = /^0b[01]+$/i;
/** Used to detect octal string values. */
var reIsOctal = /^0o[0-7]+$/i;
/** Built-in method references without a dependency on `root`. */
var freeParseInt = parseInt;
/**
* Converts `value` to a number.
*
* @static
* @memberOf _
* @since 4.0.0
* @category Lang
* @param {*} value The value to process.
* @returns {number} Returns the number.
* @example
*
* _.toNumber(3.2);
* // => 3.2
*
* _.toNumber(Number.MIN_VALUE);
* // => 5e-324
*
* _.toNumber(Infinity);
* // => Infinity
*
* _.toNumber('3.2');
* // => 3.2
*/
function toNumber(value) {
	if (typeof value == "number") return value;
	if (isSymbol(value)) return NAN;
	if (isObject$1(value)) {
		var other = typeof value.valueOf == "function" ? value.valueOf() : value;
		value = isObject$1(other) ? other + "" : other;
	}
	if (typeof value != "string") return value === 0 ? value : +value;
	value = baseTrim(value);
	var isBinary = reIsBinary.test(value);
	return isBinary || reIsOctal.test(value) ? freeParseInt(value.slice(2), isBinary ? 2 : 8) : reIsBadHex.test(value) ? NAN : +value;
}
// node_modules/lodash-es/toFinite.js
/** Used as references for various `Number` constants. */
var INFINITY = 1 / 0, MAX_INTEGER = 17976931348623157e292;
/**
* Converts `value` to a finite number.
*
* @static
* @memberOf _
* @since 4.12.0
* @category Lang
* @param {*} value The value to convert.
* @returns {number} Returns the converted number.
* @example
*
* _.toFinite(3.2);
* // => 3.2
*
* _.toFinite(Number.MIN_VALUE);
* // => 5e-324
*
* _.toFinite(Infinity);
* // => 1.7976931348623157e+308
*
* _.toFinite('3.2');
* // => 3.2
*/
function toFinite(value) {
	if (!value) return value === 0 ? value : 0;
	value = toNumber(value);
	if (value === INFINITY || value === -INFINITY) return (value < 0 ? -1 : 1) * MAX_INTEGER;
	return value === value ? value : 0;
}
// node_modules/lodash-es/toInteger.js
/**
* Converts `value` to an integer.
*
* **Note:** This method is loosely based on
* [`ToInteger`](http://www.ecma-international.org/ecma-262/7.0/#sec-tointeger).
*
* @static
* @memberOf _
* @since 4.0.0
* @category Lang
* @param {*} value The value to convert.
* @returns {number} Returns the converted integer.
* @example
*
* _.toInteger(3.2);
* // => 3
*
* _.toInteger(Number.MIN_VALUE);
* // => 0
*
* _.toInteger(Infinity);
* // => 1.7976931348623157e+308
*
* _.toInteger('3.2');
* // => 3
*/
function toInteger(value) {
	var result = toFinite(value), remainder = result % 1;
	return result === result ? remainder ? result - remainder : result : 0;
}
// node_modules/lodash-es/identity.js
/**
* This method returns the first argument it receives.
*
* @static
* @since 0.1.0
* @memberOf _
* @category Util
* @param {*} value Any value.
* @returns {*} Returns `value`.
* @example
*
* var object = { 'a': 1 };
*
* console.log(_.identity(object) === object);
* // => true
*/
function identity(value) {
	return value;
}
// node_modules/lodash-es/isFunction.js
/** `Object#toString` result references. */
var asyncTag = "[object AsyncFunction]", funcTag$1 = "[object Function]", genTag = "[object GeneratorFunction]", proxyTag = "[object Proxy]";
/**
* Checks if `value` is classified as a `Function` object.
*
* @static
* @memberOf _
* @since 0.1.0
* @category Lang
* @param {*} value The value to check.
* @returns {boolean} Returns `true` if `value` is a function, else `false`.
* @example
*
* _.isFunction(_);
* // => true
*
* _.isFunction(/abc/);
* // => false
*/
function isFunction(value) {
	if (!isObject$1(value)) return false;
	var tag = baseGetTag(value);
	return tag == funcTag$1 || tag == genTag || tag == asyncTag || tag == proxyTag;
}
// node_modules/lodash-es/_coreJsData.js
/** Used to detect overreaching core-js shims. */
var coreJsData = root["__core-js_shared__"];
// node_modules/lodash-es/_isMasked.js
/** Used to detect methods masquerading as native. */
var maskSrcKey = function() {
	var uid = /[^.]+$/.exec(coreJsData && coreJsData.keys && coreJsData.keys.IE_PROTO || "");
	return uid ? "Symbol(src)_1." + uid : "";
}();
/**
* Checks if `func` has its source masked.
*
* @private
* @param {Function} func The function to check.
* @returns {boolean} Returns `true` if `func` is masked, else `false`.
*/
function isMasked(func) {
	return !!maskSrcKey && maskSrcKey in func;
}
// node_modules/lodash-es/_toSource.js
/** Used to resolve the decompiled source of functions. */
var funcToString$2 = Function.prototype.toString;
/**
* Converts `func` to its source code.
*
* @private
* @param {Function} func The function to convert.
* @returns {string} Returns the source code.
*/
function toSource(func) {
	if (func != null) {
		try {
			return funcToString$2.call(func);
		} catch (e) {}
		try {
			return func + "";
		} catch (e) {}
	}
	return "";
}
// node_modules/lodash-es/_baseIsNative.js
/**
* Used to match `RegExp`
* [syntax characters](http://ecma-international.org/ecma-262/7.0/#sec-patterns).
*/
var reRegExpChar = /[\\^$.*+?()[\]{}|]/g;
/** Used to detect host constructors (Safari). */
var reIsHostCtor = /^\[object .+?Constructor\]$/;
/** Used for built-in method references. */
var funcProto$1 = Function.prototype, objectProto$3 = Object.prototype;
/** Used to resolve the decompiled source of functions. */
var funcToString$1 = funcProto$1.toString;
/** Used to check objects for own properties. */
var hasOwnProperty$9 = objectProto$3.hasOwnProperty;
/** Used to detect if a method is native. */
var reIsNative = RegExp("^" + funcToString$1.call(hasOwnProperty$9).replace(reRegExpChar, "\\$&").replace(/hasOwnProperty|(function).*?(?=\\\()| for .+?(?=\\\])/g, "$1.*?") + "$");
/**
* The base implementation of `_.isNative` without bad shim checks.
*
* @private
* @param {*} value The value to check.
* @returns {boolean} Returns `true` if `value` is a native function,
*  else `false`.
*/
function baseIsNative(value) {
	if (!isObject$1(value) || isMasked(value)) return false;
	return (isFunction(value) ? reIsNative : reIsHostCtor).test(toSource(value));
}
// node_modules/lodash-es/_getValue.js
/**
* Gets the value at `key` of `object`.
*
* @private
* @param {Object} [object] The object to query.
* @param {string} key The key of the property to get.
* @returns {*} Returns the property value.
*/
function getValue(object, key) {
	return object == null ? void 0 : object[key];
}
// node_modules/lodash-es/_getNative.js
/**
* Gets the native function at `key` of `object`.
*
* @private
* @param {Object} object The object to query.
* @param {string} key The key of the method to get.
* @returns {*} Returns the function if it's native, else `undefined`.
*/
function getNative(object, key) {
	var value = getValue(object, key);
	return baseIsNative(value) ? value : void 0;
}
// node_modules/lodash-es/_WeakMap.js
var WeakMap$1 = getNative(root, "WeakMap");
// node_modules/lodash-es/_apply.js
/**
* A faster alternative to `Function#apply`, this function invokes `func`
* with the `this` binding of `thisArg` and the arguments of `args`.
*
* @private
* @param {Function} func The function to invoke.
* @param {*} thisArg The `this` binding of `func`.
* @param {Array} args The arguments to invoke `func` with.
* @returns {*} Returns the result of `func`.
*/
function apply(func, thisArg, args) {
	switch (args.length) {
		case 0: return func.call(thisArg);
		case 1: return func.call(thisArg, args[0]);
		case 2: return func.call(thisArg, args[0], args[1]);
		case 3: return func.call(thisArg, args[0], args[1], args[2]);
	}
	return func.apply(thisArg, args);
}
// node_modules/lodash-es/_shortOut.js
/** Used to detect hot functions by number of calls within a span of milliseconds. */
var HOT_COUNT = 800, HOT_SPAN = 16;
var nativeNow = Date.now;
/**
* Creates a function that'll short out and invoke `identity` instead
* of `func` when it's called `HOT_COUNT` or more times in `HOT_SPAN`
* milliseconds.
*
* @private
* @param {Function} func The function to restrict.
* @returns {Function} Returns the new shortable function.
*/
function shortOut(func) {
	var count = 0, lastCalled = 0;
	return function() {
		var stamp = nativeNow(), remaining = HOT_SPAN - (stamp - lastCalled);
		lastCalled = stamp;
		if (remaining > 0) {
			if (++count >= HOT_COUNT) return arguments[0];
		} else count = 0;
		return func.apply(void 0, arguments);
	};
}
// node_modules/lodash-es/constant.js
/**
* Creates a function that returns `value`.
*
* @static
* @memberOf _
* @since 2.4.0
* @category Util
* @param {*} value The value to return from the new function.
* @returns {Function} Returns the new constant function.
* @example
*
* var objects = _.times(2, _.constant({ 'a': 1 }));
*
* console.log(objects);
* // => [{ 'a': 1 }, { 'a': 1 }]
*
* console.log(objects[0] === objects[1]);
* // => true
*/
function constant(value) {
	return function() {
		return value;
	};
}
// node_modules/lodash-es/_defineProperty.js
var defineProperty = function() {
	try {
		var func = getNative(Object, "defineProperty");
		func({}, "", {});
		return func;
	} catch (e) {}
}();
// node_modules/lodash-es/_setToString.js
/**
* Sets the `toString` method of `func` to return `string`.
*
* @private
* @param {Function} func The function to modify.
* @param {Function} string The `toString` result.
* @returns {Function} Returns `func`.
*/
var setToString = shortOut(!defineProperty ? identity : function(func, string) {
	return defineProperty(func, "toString", {
		"configurable": true,
		"enumerable": false,
		"value": constant(string),
		"writable": true
	});
});
// node_modules/lodash-es/_baseFindIndex.js
/**
* The base implementation of `_.findIndex` and `_.findLastIndex` without
* support for iteratee shorthands.
*
* @private
* @param {Array} array The array to inspect.
* @param {Function} predicate The function invoked per iteration.
* @param {number} fromIndex The index to search from.
* @param {boolean} [fromRight] Specify iterating from right to left.
* @returns {number} Returns the index of the matched value, else `-1`.
*/
function baseFindIndex(array, predicate, fromIndex, fromRight) {
	var length = array.length, index = fromIndex + (fromRight ? 1 : -1);
	while (fromRight ? index-- : ++index < length) if (predicate(array[index], index, array)) return index;
	return -1;
}
// node_modules/lodash-es/_isIndex.js
/** Used as references for various `Number` constants. */
var MAX_SAFE_INTEGER$1 = 0x1fffffffffffff;
/** Used to detect unsigned integer values. */
var reIsUint = /^(?:0|[1-9]\d*)$/;
/**
* Checks if `value` is a valid array-like index.
*
* @private
* @param {*} value The value to check.
* @param {number} [length=MAX_SAFE_INTEGER] The upper bounds of a valid index.
* @returns {boolean} Returns `true` if `value` is a valid index, else `false`.
*/
function isIndex(value, length) {
	var type = typeof value;
	length = length == null ? MAX_SAFE_INTEGER$1 : length;
	return !!length && (type == "number" || type != "symbol" && reIsUint.test(value)) && value > -1 && value % 1 == 0 && value < length;
}
// node_modules/lodash-es/_baseAssignValue.js
/**
* The base implementation of `assignValue` and `assignMergeValue` without
* value checks.
*
* @private
* @param {Object} object The object to modify.
* @param {string} key The key of the property to assign.
* @param {*} value The value to assign.
*/
function baseAssignValue(object, key, value) {
	if (key == "__proto__" && defineProperty) defineProperty(object, key, {
		"configurable": true,
		"enumerable": true,
		"value": value,
		"writable": true
	});
	else object[key] = value;
}
// node_modules/lodash-es/eq.js
/**
* Performs a
* [`SameValueZero`](http://ecma-international.org/ecma-262/7.0/#sec-samevaluezero)
* comparison between two values to determine if they are equivalent.
*
* @static
* @memberOf _
* @since 4.0.0
* @category Lang
* @param {*} value The value to compare.
* @param {*} other The other value to compare.
* @returns {boolean} Returns `true` if the values are equivalent, else `false`.
* @example
*
* var object = { 'a': 1 };
* var other = { 'a': 1 };
*
* _.eq(object, object);
* // => true
*
* _.eq(object, other);
* // => false
*
* _.eq('a', 'a');
* // => true
*
* _.eq('a', Object('a'));
* // => false
*
* _.eq(NaN, NaN);
* // => true
*/
function eq(value, other) {
	return value === other || value !== value && other !== other;
}
// node_modules/lodash-es/_assignValue.js
/** Used to check objects for own properties. */
var hasOwnProperty$8 = Object.prototype.hasOwnProperty;
/**
* Assigns `value` to `key` of `object` if the existing value is not equivalent
* using [`SameValueZero`](http://ecma-international.org/ecma-262/7.0/#sec-samevaluezero)
* for equality comparisons.
*
* @private
* @param {Object} object The object to modify.
* @param {string} key The key of the property to assign.
* @param {*} value The value to assign.
*/
function assignValue(object, key, value) {
	var objValue = object[key];
	if (!(hasOwnProperty$8.call(object, key) && eq(objValue, value)) || value === void 0 && !(key in object)) baseAssignValue(object, key, value);
}
// node_modules/lodash-es/_overRest.js
var nativeMax$1 = Math.max;
/**
* A specialized version of `baseRest` which transforms the rest array.
*
* @private
* @param {Function} func The function to apply a rest parameter to.
* @param {number} [start=func.length-1] The start position of the rest parameter.
* @param {Function} transform The rest array transform.
* @returns {Function} Returns the new function.
*/
function overRest(func, start, transform) {
	start = nativeMax$1(start === void 0 ? func.length - 1 : start, 0);
	return function() {
		var args = arguments, index = -1, length = nativeMax$1(args.length - start, 0), array = Array(length);
		while (++index < length) array[index] = args[start + index];
		index = -1;
		var otherArgs = Array(start + 1);
		while (++index < start) otherArgs[index] = args[index];
		otherArgs[start] = transform(array);
		return apply(func, this, otherArgs);
	};
}
// node_modules/lodash-es/isLength.js
/** Used as references for various `Number` constants. */
var MAX_SAFE_INTEGER = 0x1fffffffffffff;
/**
* Checks if `value` is a valid array-like length.
*
* **Note:** This method is loosely based on
* [`ToLength`](http://ecma-international.org/ecma-262/7.0/#sec-tolength).
*
* @static
* @memberOf _
* @since 4.0.0
* @category Lang
* @param {*} value The value to check.
* @returns {boolean} Returns `true` if `value` is a valid length, else `false`.
* @example
*
* _.isLength(3);
* // => true
*
* _.isLength(Number.MIN_VALUE);
* // => false
*
* _.isLength(Infinity);
* // => false
*
* _.isLength('3');
* // => false
*/
function isLength(value) {
	return typeof value == "number" && value > -1 && value % 1 == 0 && value <= MAX_SAFE_INTEGER;
}
// node_modules/lodash-es/isArrayLike.js
/**
* Checks if `value` is array-like. A value is considered array-like if it's
* not a function and has a `value.length` that's an integer greater than or
* equal to `0` and less than or equal to `Number.MAX_SAFE_INTEGER`.
*
* @static
* @memberOf _
* @since 4.0.0
* @category Lang
* @param {*} value The value to check.
* @returns {boolean} Returns `true` if `value` is array-like, else `false`.
* @example
*
* _.isArrayLike([1, 2, 3]);
* // => true
*
* _.isArrayLike(document.body.children);
* // => true
*
* _.isArrayLike('abc');
* // => true
*
* _.isArrayLike(_.noop);
* // => false
*/
function isArrayLike(value) {
	return value != null && isLength(value.length) && !isFunction(value);
}
// node_modules/lodash-es/_isPrototype.js
/** Used for built-in method references. */
var objectProto$2 = Object.prototype;
/**
* Checks if `value` is likely a prototype object.
*
* @private
* @param {*} value The value to check.
* @returns {boolean} Returns `true` if `value` is a prototype, else `false`.
*/
function isPrototype(value) {
	var Ctor = value && value.constructor;
	return value === (typeof Ctor == "function" && Ctor.prototype || objectProto$2);
}
// node_modules/lodash-es/_baseTimes.js
/**
* The base implementation of `_.times` without support for iteratee shorthands
* or max array length checks.
*
* @private
* @param {number} n The number of times to invoke `iteratee`.
* @param {Function} iteratee The function invoked per iteration.
* @returns {Array} Returns the array of results.
*/
function baseTimes(n, iteratee) {
	var index = -1, result = Array(n);
	while (++index < n) result[index] = iteratee(index);
	return result;
}
// node_modules/lodash-es/_baseIsArguments.js
/** `Object#toString` result references. */
var argsTag$2 = "[object Arguments]";
/**
* The base implementation of `_.isArguments`.
*
* @private
* @param {*} value The value to check.
* @returns {boolean} Returns `true` if `value` is an `arguments` object,
*/
function baseIsArguments(value) {
	return isObjectLike(value) && baseGetTag(value) == argsTag$2;
}
// node_modules/lodash-es/isArguments.js
/** Used for built-in method references. */
var objectProto$1 = Object.prototype;
/** Used to check objects for own properties. */
var hasOwnProperty$7 = objectProto$1.hasOwnProperty;
/** Built-in value references. */
var propertyIsEnumerable$1 = objectProto$1.propertyIsEnumerable;
/**
* Checks if `value` is likely an `arguments` object.
*
* @static
* @memberOf _
* @since 0.1.0
* @category Lang
* @param {*} value The value to check.
* @returns {boolean} Returns `true` if `value` is an `arguments` object,
*  else `false`.
* @example
*
* _.isArguments(function() { return arguments; }());
* // => true
*
* _.isArguments([1, 2, 3]);
* // => false
*/
var isArguments = baseIsArguments(function() {
	return arguments;
}()) ? baseIsArguments : function(value) {
	return isObjectLike(value) && hasOwnProperty$7.call(value, "callee") && !propertyIsEnumerable$1.call(value, "callee");
};
// node_modules/lodash-es/stubFalse.js
/**
* This method returns `false`.
*
* @static
* @memberOf _
* @since 4.13.0
* @category Util
* @returns {boolean} Returns `false`.
* @example
*
* _.times(2, _.stubFalse);
* // => [false, false]
*/
function stubFalse() {
	return false;
}
// node_modules/lodash-es/isBuffer.js
/** Detect free variable `exports`. */
var freeExports$1 = typeof exports == "object" && exports && !exports.nodeType && exports;
/** Detect free variable `module`. */
var freeModule$1 = freeExports$1 && typeof module == "object" && module && !module.nodeType && module;
/** Built-in value references. */
var Buffer = freeModule$1 && freeModule$1.exports === freeExports$1 ? root.Buffer : void 0;
/**
* Checks if `value` is a buffer.
*
* @static
* @memberOf _
* @since 4.3.0
* @category Lang
* @param {*} value The value to check.
* @returns {boolean} Returns `true` if `value` is a buffer, else `false`.
* @example
*
* _.isBuffer(new Buffer(2));
* // => true
*
* _.isBuffer(new Uint8Array(2));
* // => false
*/
var isBuffer = (Buffer ? Buffer.isBuffer : void 0) || stubFalse;
// node_modules/lodash-es/_baseIsTypedArray.js
/** `Object#toString` result references. */
var argsTag$1 = "[object Arguments]", arrayTag$1 = "[object Array]", boolTag$1 = "[object Boolean]", dateTag$1 = "[object Date]", errorTag$1 = "[object Error]", funcTag = "[object Function]", mapTag$2 = "[object Map]", numberTag$1 = "[object Number]", objectTag$3 = "[object Object]", regexpTag$1 = "[object RegExp]", setTag$2 = "[object Set]", stringTag$1 = "[object String]", weakMapTag$1 = "[object WeakMap]";
var arrayBufferTag$1 = "[object ArrayBuffer]", dataViewTag$2 = "[object DataView]", float32Tag = "[object Float32Array]", float64Tag = "[object Float64Array]", int8Tag = "[object Int8Array]", int16Tag = "[object Int16Array]", int32Tag = "[object Int32Array]", uint8Tag = "[object Uint8Array]", uint8ClampedTag = "[object Uint8ClampedArray]", uint16Tag = "[object Uint16Array]", uint32Tag = "[object Uint32Array]";
/** Used to identify `toStringTag` values of typed arrays. */
var typedArrayTags = {};
typedArrayTags[float32Tag] = typedArrayTags[float64Tag] = typedArrayTags[int8Tag] = typedArrayTags[int16Tag] = typedArrayTags[int32Tag] = typedArrayTags[uint8Tag] = typedArrayTags[uint8ClampedTag] = typedArrayTags[uint16Tag] = typedArrayTags[uint32Tag] = true;
typedArrayTags[argsTag$1] = typedArrayTags[arrayTag$1] = typedArrayTags[arrayBufferTag$1] = typedArrayTags[boolTag$1] = typedArrayTags[dataViewTag$2] = typedArrayTags[dateTag$1] = typedArrayTags[errorTag$1] = typedArrayTags[funcTag] = typedArrayTags[mapTag$2] = typedArrayTags[numberTag$1] = typedArrayTags[objectTag$3] = typedArrayTags[regexpTag$1] = typedArrayTags[setTag$2] = typedArrayTags[stringTag$1] = typedArrayTags[weakMapTag$1] = false;
/**
* The base implementation of `_.isTypedArray` without Node.js optimizations.
*
* @private
* @param {*} value The value to check.
* @returns {boolean} Returns `true` if `value` is a typed array, else `false`.
*/
function baseIsTypedArray(value) {
	return isObjectLike(value) && isLength(value.length) && !!typedArrayTags[baseGetTag(value)];
}
// node_modules/lodash-es/_baseUnary.js
/**
* The base implementation of `_.unary` without support for storing metadata.
*
* @private
* @param {Function} func The function to cap arguments for.
* @returns {Function} Returns the new capped function.
*/
function baseUnary(func) {
	return function(value) {
		return func(value);
	};
}
// node_modules/lodash-es/_nodeUtil.js
/** Detect free variable `exports`. */
var freeExports = typeof exports == "object" && exports && !exports.nodeType && exports;
/** Detect free variable `module`. */
var freeModule = freeExports && typeof module == "object" && module && !module.nodeType && module;
/** Detect free variable `process` from Node.js. */
var freeProcess = freeModule && freeModule.exports === freeExports && freeGlobal.process;
/** Used to access faster Node.js helpers. */
var nodeUtil = function() {
	try {
		var types = freeModule && freeModule.require && freeModule.require("util").types;
		if (types) return types;
		return freeProcess && freeProcess.binding && freeProcess.binding("util");
	} catch (e) {}
}();
// node_modules/lodash-es/isTypedArray.js
var nodeIsTypedArray = nodeUtil && nodeUtil.isTypedArray;
/**
* Checks if `value` is classified as a typed array.
*
* @static
* @memberOf _
* @since 3.0.0
* @category Lang
* @param {*} value The value to check.
* @returns {boolean} Returns `true` if `value` is a typed array, else `false`.
* @example
*
* _.isTypedArray(new Uint8Array);
* // => true
*
* _.isTypedArray([]);
* // => false
*/
var isTypedArray = nodeIsTypedArray ? baseUnary(nodeIsTypedArray) : baseIsTypedArray;
// node_modules/lodash-es/_arrayLikeKeys.js
/** Used to check objects for own properties. */
var hasOwnProperty$6 = Object.prototype.hasOwnProperty;
/**
* Creates an array of the enumerable property names of the array-like `value`.
*
* @private
* @param {*} value The value to query.
* @param {boolean} inherited Specify returning inherited property names.
* @returns {Array} Returns the array of property names.
*/
function arrayLikeKeys(value, inherited) {
	var isArr = isArray(value), isArg = !isArr && isArguments(value), isBuff = !isArr && !isArg && isBuffer(value), isType = !isArr && !isArg && !isBuff && isTypedArray(value), skipIndexes = isArr || isArg || isBuff || isType, result = skipIndexes ? baseTimes(value.length, String) : [], length = result.length;
	for (var key in value) if ((inherited || hasOwnProperty$6.call(value, key)) && !(skipIndexes && (key == "length" || isBuff && (key == "offset" || key == "parent") || isType && (key == "buffer" || key == "byteLength" || key == "byteOffset") || isIndex(key, length)))) result.push(key);
	return result;
}
// node_modules/lodash-es/_overArg.js
/**
* Creates a unary function that invokes `func` with its argument transformed.
*
* @private
* @param {Function} func The function to wrap.
* @param {Function} transform The argument transform.
* @returns {Function} Returns the new function.
*/
function overArg(func, transform) {
	return function(arg) {
		return func(transform(arg));
	};
}
// node_modules/lodash-es/_nativeKeys.js
var nativeKeys = overArg(Object.keys, Object);
// node_modules/lodash-es/_baseKeys.js
/** Used to check objects for own properties. */
var hasOwnProperty$5 = Object.prototype.hasOwnProperty;
/**
* The base implementation of `_.keys` which doesn't treat sparse arrays as dense.
*
* @private
* @param {Object} object The object to query.
* @returns {Array} Returns the array of property names.
*/
function baseKeys(object) {
	if (!isPrototype(object)) return nativeKeys(object);
	var result = [];
	for (var key in Object(object)) if (hasOwnProperty$5.call(object, key) && key != "constructor") result.push(key);
	return result;
}
// node_modules/lodash-es/keys.js
/**
* Creates an array of the own enumerable property names of `object`.
*
* **Note:** Non-object values are coerced to objects. See the
* [ES spec](http://ecma-international.org/ecma-262/7.0/#sec-object.keys)
* for more details.
*
* @static
* @since 0.1.0
* @memberOf _
* @category Object
* @param {Object} object The object to query.
* @returns {Array} Returns the array of property names.
* @example
*
* function Foo() {
*   this.a = 1;
*   this.b = 2;
* }
*
* Foo.prototype.c = 3;
*
* _.keys(new Foo);
* // => ['a', 'b'] (iteration order is not guaranteed)
*
* _.keys('hi');
* // => ['0', '1']
*/
function keys(object) {
	return isArrayLike(object) ? arrayLikeKeys(object) : baseKeys(object);
}
// node_modules/lodash-es/_isKey.js
/** Used to match property names within property paths. */
var reIsDeepProp = /\.|\[(?:[^[\]]*|(["'])(?:(?!\1)[^\\]|\\.)*?\1)\]/, reIsPlainProp = /^\w*$/;
/**
* Checks if `value` is a property name and not a property path.
*
* @private
* @param {*} value The value to check.
* @param {Object} [object] The object to query keys on.
* @returns {boolean} Returns `true` if `value` is a property name, else `false`.
*/
function isKey(value, object) {
	if (isArray(value)) return false;
	var type = typeof value;
	if (type == "number" || type == "symbol" || type == "boolean" || value == null || isSymbol(value)) return true;
	return reIsPlainProp.test(value) || !reIsDeepProp.test(value) || object != null && value in Object(object);
}
// node_modules/lodash-es/_nativeCreate.js
var nativeCreate = getNative(Object, "create");
// node_modules/lodash-es/_hashClear.js
/**
* Removes all key-value entries from the hash.
*
* @private
* @name clear
* @memberOf Hash
*/
function hashClear() {
	this.__data__ = nativeCreate ? nativeCreate(null) : {};
	this.size = 0;
}
// node_modules/lodash-es/_hashDelete.js
/**
* Removes `key` and its value from the hash.
*
* @private
* @name delete
* @memberOf Hash
* @param {Object} hash The hash to modify.
* @param {string} key The key of the value to remove.
* @returns {boolean} Returns `true` if the entry was removed, else `false`.
*/
function hashDelete(key) {
	var result = this.has(key) && delete this.__data__[key];
	this.size -= result ? 1 : 0;
	return result;
}
// node_modules/lodash-es/_hashGet.js
/** Used to stand-in for `undefined` hash values. */
var HASH_UNDEFINED$2 = "__lodash_hash_undefined__";
/** Used to check objects for own properties. */
var hasOwnProperty$4 = Object.prototype.hasOwnProperty;
/**
* Gets the hash value for `key`.
*
* @private
* @name get
* @memberOf Hash
* @param {string} key The key of the value to get.
* @returns {*} Returns the entry value.
*/
function hashGet(key) {
	var data = this.__data__;
	if (nativeCreate) {
		var result = data[key];
		return result === HASH_UNDEFINED$2 ? void 0 : result;
	}
	return hasOwnProperty$4.call(data, key) ? data[key] : void 0;
}
// node_modules/lodash-es/_hashHas.js
/** Used to check objects for own properties. */
var hasOwnProperty$3 = Object.prototype.hasOwnProperty;
/**
* Checks if a hash value for `key` exists.
*
* @private
* @name has
* @memberOf Hash
* @param {string} key The key of the entry to check.
* @returns {boolean} Returns `true` if an entry for `key` exists, else `false`.
*/
function hashHas(key) {
	var data = this.__data__;
	return nativeCreate ? data[key] !== void 0 : hasOwnProperty$3.call(data, key);
}
// node_modules/lodash-es/_hashSet.js
/** Used to stand-in for `undefined` hash values. */
var HASH_UNDEFINED$1 = "__lodash_hash_undefined__";
/**
* Sets the hash `key` to `value`.
*
* @private
* @name set
* @memberOf Hash
* @param {string} key The key of the value to set.
* @param {*} value The value to set.
* @returns {Object} Returns the hash instance.
*/
function hashSet(key, value) {
	var data = this.__data__;
	this.size += this.has(key) ? 0 : 1;
	data[key] = nativeCreate && value === void 0 ? HASH_UNDEFINED$1 : value;
	return this;
}
// node_modules/lodash-es/_Hash.js
/**
* Creates a hash object.
*
* @private
* @constructor
* @param {Array} [entries] The key-value pairs to cache.
*/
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
// node_modules/lodash-es/_listCacheClear.js
/**
* Removes all key-value entries from the list cache.
*
* @private
* @name clear
* @memberOf ListCache
*/
function listCacheClear() {
	this.__data__ = [];
	this.size = 0;
}
// node_modules/lodash-es/_assocIndexOf.js
/**
* Gets the index at which the `key` is found in `array` of key-value pairs.
*
* @private
* @param {Array} array The array to inspect.
* @param {*} key The key to search for.
* @returns {number} Returns the index of the matched value, else `-1`.
*/
function assocIndexOf(array, key) {
	var length = array.length;
	while (length--) if (eq(array[length][0], key)) return length;
	return -1;
}
// node_modules/lodash-es/_listCacheDelete.js
/** Built-in value references. */
var splice = Array.prototype.splice;
/**
* Removes `key` and its value from the list cache.
*
* @private
* @name delete
* @memberOf ListCache
* @param {string} key The key of the value to remove.
* @returns {boolean} Returns `true` if the entry was removed, else `false`.
*/
function listCacheDelete(key) {
	var data = this.__data__, index = assocIndexOf(data, key);
	if (index < 0) return false;
	if (index == data.length - 1) data.pop();
	else splice.call(data, index, 1);
	--this.size;
	return true;
}
// node_modules/lodash-es/_listCacheGet.js
/**
* Gets the list cache value for `key`.
*
* @private
* @name get
* @memberOf ListCache
* @param {string} key The key of the value to get.
* @returns {*} Returns the entry value.
*/
function listCacheGet(key) {
	var data = this.__data__, index = assocIndexOf(data, key);
	return index < 0 ? void 0 : data[index][1];
}
// node_modules/lodash-es/_listCacheHas.js
/**
* Checks if a list cache value for `key` exists.
*
* @private
* @name has
* @memberOf ListCache
* @param {string} key The key of the entry to check.
* @returns {boolean} Returns `true` if an entry for `key` exists, else `false`.
*/
function listCacheHas(key) {
	return assocIndexOf(this.__data__, key) > -1;
}
// node_modules/lodash-es/_listCacheSet.js
/**
* Sets the list cache `key` to `value`.
*
* @private
* @name set
* @memberOf ListCache
* @param {string} key The key of the value to set.
* @param {*} value The value to set.
* @returns {Object} Returns the list cache instance.
*/
function listCacheSet(key, value) {
	var data = this.__data__, index = assocIndexOf(data, key);
	if (index < 0) {
		++this.size;
		data.push([key, value]);
	} else data[index][1] = value;
	return this;
}
// node_modules/lodash-es/_ListCache.js
/**
* Creates an list cache object.
*
* @private
* @constructor
* @param {Array} [entries] The key-value pairs to cache.
*/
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
// node_modules/lodash-es/_Map.js
var Map$1 = getNative(root, "Map");
// node_modules/lodash-es/_mapCacheClear.js
/**
* Removes all key-value entries from the map.
*
* @private
* @name clear
* @memberOf MapCache
*/
function mapCacheClear() {
	this.size = 0;
	this.__data__ = {
		"hash": new Hash(),
		"map": new (Map$1 || ListCache)(),
		"string": new Hash()
	};
}
// node_modules/lodash-es/_isKeyable.js
/**
* Checks if `value` is suitable for use as unique object key.
*
* @private
* @param {*} value The value to check.
* @returns {boolean} Returns `true` if `value` is suitable, else `false`.
*/
function isKeyable(value) {
	var type = typeof value;
	return type == "string" || type == "number" || type == "symbol" || type == "boolean" ? value !== "__proto__" : value === null;
}
// node_modules/lodash-es/_getMapData.js
/**
* Gets the data for `map`.
*
* @private
* @param {Object} map The map to query.
* @param {string} key The reference key.
* @returns {*} Returns the map data.
*/
function getMapData(map, key) {
	var data = map.__data__;
	return isKeyable(key) ? data[typeof key == "string" ? "string" : "hash"] : data.map;
}
// node_modules/lodash-es/_mapCacheDelete.js
/**
* Removes `key` and its value from the map.
*
* @private
* @name delete
* @memberOf MapCache
* @param {string} key The key of the value to remove.
* @returns {boolean} Returns `true` if the entry was removed, else `false`.
*/
function mapCacheDelete(key) {
	var result = getMapData(this, key)["delete"](key);
	this.size -= result ? 1 : 0;
	return result;
}
// node_modules/lodash-es/_mapCacheGet.js
/**
* Gets the map value for `key`.
*
* @private
* @name get
* @memberOf MapCache
* @param {string} key The key of the value to get.
* @returns {*} Returns the entry value.
*/
function mapCacheGet(key) {
	return getMapData(this, key).get(key);
}
// node_modules/lodash-es/_mapCacheHas.js
/**
* Checks if a map value for `key` exists.
*
* @private
* @name has
* @memberOf MapCache
* @param {string} key The key of the entry to check.
* @returns {boolean} Returns `true` if an entry for `key` exists, else `false`.
*/
function mapCacheHas(key) {
	return getMapData(this, key).has(key);
}
// node_modules/lodash-es/_mapCacheSet.js
/**
* Sets the map `key` to `value`.
*
* @private
* @name set
* @memberOf MapCache
* @param {string} key The key of the value to set.
* @param {*} value The value to set.
* @returns {Object} Returns the map cache instance.
*/
function mapCacheSet(key, value) {
	var data = getMapData(this, key), size = data.size;
	data.set(key, value);
	this.size += data.size == size ? 0 : 1;
	return this;
}
// node_modules/lodash-es/_MapCache.js
/**
* Creates a map cache object to store key-value pairs.
*
* @private
* @constructor
* @param {Array} [entries] The key-value pairs to cache.
*/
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
// node_modules/lodash-es/memoize.js
/** Error message constants. */
var FUNC_ERROR_TEXT = "Expected a function";
/**
* Creates a function that memoizes the result of `func`. If `resolver` is
* provided, it determines the cache key for storing the result based on the
* arguments provided to the memoized function. By default, the first argument
* provided to the memoized function is used as the map cache key. The `func`
* is invoked with the `this` binding of the memoized function.
*
* **Note:** The cache is exposed as the `cache` property on the memoized
* function. Its creation may be customized by replacing the `_.memoize.Cache`
* constructor with one whose instances implement the
* [`Map`](http://ecma-international.org/ecma-262/7.0/#sec-properties-of-the-map-prototype-object)
* method interface of `clear`, `delete`, `get`, `has`, and `set`.
*
* @static
* @memberOf _
* @since 0.1.0
* @category Function
* @param {Function} func The function to have its output memoized.
* @param {Function} [resolver] The function to resolve the cache key.
* @returns {Function} Returns the new memoized function.
* @example
*
* var object = { 'a': 1, 'b': 2 };
* var other = { 'c': 3, 'd': 4 };
*
* var values = _.memoize(_.values);
* values(object);
* // => [1, 2]
*
* values(other);
* // => [3, 4]
*
* object.a = 2;
* values(object);
* // => [1, 2]
*
* // Modify the result cache.
* values.cache.set(object, ['a', 'b']);
* values(object);
* // => ['a', 'b']
*
* // Replace `_.memoize.Cache`.
* _.memoize.Cache = WeakMap;
*/
function memoize(func, resolver) {
	if (typeof func != "function" || resolver != null && typeof resolver != "function") throw new TypeError(FUNC_ERROR_TEXT);
	var memoized = function() {
		var args = arguments, key = resolver ? resolver.apply(this, args) : args[0], cache = memoized.cache;
		if (cache.has(key)) return cache.get(key);
		var result = func.apply(this, args);
		memoized.cache = cache.set(key, result) || cache;
		return result;
	};
	memoized.cache = new (memoize.Cache || MapCache)();
	return memoized;
}
memoize.Cache = MapCache;
// node_modules/lodash-es/_memoizeCapped.js
/** Used as the maximum memoize cache size. */
var MAX_MEMOIZE_SIZE = 500;
/**
* A specialized version of `_.memoize` which clears the memoized function's
* cache when it exceeds `MAX_MEMOIZE_SIZE`.
*
* @private
* @param {Function} func The function to have its output memoized.
* @returns {Function} Returns the new memoized function.
*/
function memoizeCapped(func) {
	var result = memoize(func, function(key) {
		if (cache.size === MAX_MEMOIZE_SIZE) cache.clear();
		return key;
	});
	var cache = result.cache;
	return result;
}
// node_modules/lodash-es/_stringToPath.js
/** Used to match property names within property paths. */
var rePropName = /[^.[\]]+|\[(?:(-?\d+(?:\.\d+)?)|(["'])((?:(?!\2)[^\\]|\\.)*?)\2)\]|(?=(?:\.|\[\])(?:\.|\[\]|$))/g;
/** Used to match backslashes in property paths. */
var reEscapeChar = /\\(\\)?/g;
/**
* Converts `string` to a property path array.
*
* @private
* @param {string} string The string to convert.
* @returns {Array} Returns the property path array.
*/
var stringToPath = memoizeCapped(function(string) {
	var result = [];
	if (string.charCodeAt(0) === 46) result.push("");
	string.replace(rePropName, function(match, number, quote, subString) {
		result.push(quote ? subString.replace(reEscapeChar, "$1") : number || match);
	});
	return result;
});
// node_modules/lodash-es/toString.js
/**
* Converts `value` to a string. An empty string is returned for `null`
* and `undefined` values. The sign of `-0` is preserved.
*
* @static
* @memberOf _
* @since 4.0.0
* @category Lang
* @param {*} value The value to convert.
* @returns {string} Returns the converted string.
* @example
*
* _.toString(null);
* // => ''
*
* _.toString(-0);
* // => '-0'
*
* _.toString([1, 2, 3]);
* // => '1,2,3'
*/
function toString$1(value) {
	return value == null ? "" : baseToString(value);
}
// node_modules/lodash-es/_castPath.js
/**
* Casts `value` to a path array if it's not one.
*
* @private
* @param {*} value The value to inspect.
* @param {Object} [object] The object to query keys on.
* @returns {Array} Returns the cast property path array.
*/
function castPath(value, object) {
	if (isArray(value)) return value;
	return isKey(value, object) ? [value] : stringToPath(toString$1(value));
}
// node_modules/lodash-es/_toKey.js
/**
* Converts `value` to a string key if it's not a string or symbol.
*
* @private
* @param {*} value The value to inspect.
* @returns {string|symbol} Returns the key.
*/
function toKey(value) {
	if (typeof value == "string" || isSymbol(value)) return value;
	var result = value + "";
	return result == "0" && 1 / value == -1e400 ? "-0" : result;
}
// node_modules/lodash-es/_baseGet.js
/**
* The base implementation of `_.get` without support for default values.
*
* @private
* @param {Object} object The object to query.
* @param {Array|string} path The path of the property to get.
* @returns {*} Returns the resolved value.
*/
function baseGet(object, path) {
	path = castPath(path, object);
	var index = 0, length = path.length;
	while (object != null && index < length) object = object[toKey(path[index++])];
	return index && index == length ? object : void 0;
}
// node_modules/lodash-es/get.js
/**
* Gets the value at `path` of `object`. If the resolved value is
* `undefined`, the `defaultValue` is returned in its place.
*
* @static
* @memberOf _
* @since 3.7.0
* @category Object
* @param {Object} object The object to query.
* @param {Array|string} path The path of the property to get.
* @param {*} [defaultValue] The value returned for `undefined` resolved values.
* @returns {*} Returns the resolved value.
* @example
*
* var object = { 'a': [{ 'b': { 'c': 3 } }] };
*
* _.get(object, 'a[0].b.c');
* // => 3
*
* _.get(object, ['a', '0', 'b', 'c']);
* // => 3
*
* _.get(object, 'a.b.c', 'default');
* // => 'default'
*/
function get(object, path, defaultValue) {
	var result = object == null ? void 0 : baseGet(object, path);
	return result === void 0 ? defaultValue : result;
}
// node_modules/lodash-es/_arrayPush.js
/**
* Appends the elements of `values` to `array`.
*
* @private
* @param {Array} array The array to modify.
* @param {Array} values The values to append.
* @returns {Array} Returns `array`.
*/
function arrayPush(array, values) {
	var index = -1, length = values.length, offset = array.length;
	while (++index < length) array[offset + index] = values[index];
	return array;
}
// node_modules/lodash-es/_isFlattenable.js
/** Built-in value references. */
var spreadableSymbol = Symbol$1 ? Symbol$1.isConcatSpreadable : void 0;
/**
* Checks if `value` is a flattenable `arguments` object or array.
*
* @private
* @param {*} value The value to check.
* @returns {boolean} Returns `true` if `value` is flattenable, else `false`.
*/
function isFlattenable(value) {
	return isArray(value) || isArguments(value) || !!(spreadableSymbol && value && value[spreadableSymbol]);
}
// node_modules/lodash-es/_baseFlatten.js
/**
* The base implementation of `_.flatten` with support for restricting flattening.
*
* @private
* @param {Array} array The array to flatten.
* @param {number} depth The maximum recursion depth.
* @param {boolean} [predicate=isFlattenable] The function invoked per iteration.
* @param {boolean} [isStrict] Restrict to values that pass `predicate` checks.
* @param {Array} [result=[]] The initial result value.
* @returns {Array} Returns the new flattened array.
*/
function baseFlatten(array, depth, predicate, isStrict, result) {
	var index = -1, length = array.length;
	predicate || (predicate = isFlattenable);
	result || (result = []);
	while (++index < length) {
		var value = array[index];
		if (depth > 0 && predicate(value)) {
			if (depth > 1) baseFlatten(value, depth - 1, predicate, isStrict, result);
			else arrayPush(result, value);
		} else if (!isStrict) result[result.length] = value;
	}
	return result;
}
// node_modules/lodash-es/flatten.js
/**
* Flattens `array` a single level deep.
*
* @static
* @memberOf _
* @since 0.1.0
* @category Array
* @param {Array} array The array to flatten.
* @returns {Array} Returns the new flattened array.
* @example
*
* _.flatten([1, [2, [3, [4]], 5]]);
* // => [1, 2, [3, [4]], 5]
*/
function flatten(array) {
	return (array == null ? 0 : array.length) ? baseFlatten(array, 1) : [];
}
// node_modules/lodash-es/_flatRest.js
/**
* A specialized version of `baseRest` which flattens the rest array.
*
* @private
* @param {Function} func The function to apply a rest parameter to.
* @returns {Function} Returns the new function.
*/
function flatRest(func) {
	return setToString(overRest(func, void 0, flatten), func + "");
}
// node_modules/lodash-es/_getPrototype.js
/** Built-in value references. */
var getPrototype = overArg(Object.getPrototypeOf, Object);
// node_modules/lodash-es/isPlainObject.js
/** `Object#toString` result references. */
var objectTag$2 = "[object Object]";
/** Used for built-in method references. */
var funcProto = Function.prototype, objectProto = Object.prototype;
/** Used to resolve the decompiled source of functions. */
var funcToString = funcProto.toString;
/** Used to check objects for own properties. */
var hasOwnProperty$2 = objectProto.hasOwnProperty;
/** Used to infer the `Object` constructor. */
var objectCtorString = funcToString.call(Object);
/**
* Checks if `value` is a plain object, that is, an object created by the
* `Object` constructor or one with a `[[Prototype]]` of `null`.
*
* @static
* @memberOf _
* @since 0.8.0
* @category Lang
* @param {*} value The value to check.
* @returns {boolean} Returns `true` if `value` is a plain object, else `false`.
* @example
*
* function Foo() {
*   this.a = 1;
* }
*
* _.isPlainObject(new Foo);
* // => false
*
* _.isPlainObject([1, 2, 3]);
* // => false
*
* _.isPlainObject({ 'x': 0, 'y': 0 });
* // => true
*
* _.isPlainObject(Object.create(null));
* // => true
*/
function isPlainObject(value) {
	if (!isObjectLike(value) || baseGetTag(value) != objectTag$2) return false;
	var proto = getPrototype(value);
	if (proto === null) return true;
	var Ctor = hasOwnProperty$2.call(proto, "constructor") && proto.constructor;
	return typeof Ctor == "function" && Ctor instanceof Ctor && funcToString.call(Ctor) == objectCtorString;
}
// node_modules/lodash-es/castArray.js
/**
* Casts `value` as an array if it's not one.
*
* @static
* @memberOf _
* @since 4.4.0
* @category Lang
* @param {*} value The value to inspect.
* @returns {Array} Returns the cast array.
* @example
*
* _.castArray(1);
* // => [1]
*
* _.castArray({ 'a': 1 });
* // => [{ 'a': 1 }]
*
* _.castArray('abc');
* // => ['abc']
*
* _.castArray(null);
* // => [null]
*
* _.castArray(undefined);
* // => [undefined]
*
* _.castArray();
* // => []
*
* var array = [1, 2, 3];
* console.log(_.castArray(array) === array);
* // => true
*/
function castArray$1() {
	if (!arguments.length) return [];
	var value = arguments[0];
	return isArray(value) ? value : [value];
}
// node_modules/lodash-es/_baseClamp.js
/**
* The base implementation of `_.clamp` which doesn't coerce arguments.
*
* @private
* @param {number} number The number to clamp.
* @param {number} [lower] The lower bound.
* @param {number} upper The upper bound.
* @returns {number} Returns the clamped number.
*/
function baseClamp(number, lower, upper) {
	if (number === number) {
		if (upper !== void 0) number = number <= upper ? number : upper;
		if (lower !== void 0) number = number >= lower ? number : lower;
	}
	return number;
}
// node_modules/lodash-es/clamp.js
/**
* Clamps `number` within the inclusive `lower` and `upper` bounds.
*
* @static
* @memberOf _
* @since 4.0.0
* @category Number
* @param {number} number The number to clamp.
* @param {number} [lower] The lower bound.
* @param {number} upper The upper bound.
* @returns {number} Returns the clamped number.
* @example
*
* _.clamp(-10, -5, 5);
* // => -5
*
* _.clamp(10, -5, 5);
* // => 5
*/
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
// node_modules/lodash-es/_stackClear.js
/**
* Removes all key-value entries from the stack.
*
* @private
* @name clear
* @memberOf Stack
*/
function stackClear() {
	this.__data__ = new ListCache();
	this.size = 0;
}
// node_modules/lodash-es/_stackDelete.js
/**
* Removes `key` and its value from the stack.
*
* @private
* @name delete
* @memberOf Stack
* @param {string} key The key of the value to remove.
* @returns {boolean} Returns `true` if the entry was removed, else `false`.
*/
function stackDelete(key) {
	var data = this.__data__, result = data["delete"](key);
	this.size = data.size;
	return result;
}
// node_modules/lodash-es/_stackGet.js
/**
* Gets the stack value for `key`.
*
* @private
* @name get
* @memberOf Stack
* @param {string} key The key of the value to get.
* @returns {*} Returns the entry value.
*/
function stackGet(key) {
	return this.__data__.get(key);
}
// node_modules/lodash-es/_stackHas.js
/**
* Checks if a stack value for `key` exists.
*
* @private
* @name has
* @memberOf Stack
* @param {string} key The key of the entry to check.
* @returns {boolean} Returns `true` if an entry for `key` exists, else `false`.
*/
function stackHas(key) {
	return this.__data__.has(key);
}
// node_modules/lodash-es/_stackSet.js
/**
* Sets the stack `key` to `value`.
*
* @private
* @name set
* @memberOf Stack
* @param {string} key The key of the value to set.
* @param {*} value The value to set.
* @returns {Object} Returns the stack cache instance.
*/
function stackSet(key, value) {
	var data = this.__data__;
	if (data instanceof ListCache) {
		var pairs = data.__data__;
		if (!Map$1 || pairs.length < 199) {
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
// node_modules/lodash-es/_Stack.js
/**
* Creates a stack cache object to store key-value pairs.
*
* @private
* @constructor
* @param {Array} [entries] The key-value pairs to cache.
*/
function Stack(entries) {
	var data = this.__data__ = new ListCache(entries);
	this.size = data.size;
}
Stack.prototype.clear = stackClear;
Stack.prototype["delete"] = stackDelete;
Stack.prototype.get = stackGet;
Stack.prototype.has = stackHas;
Stack.prototype.set = stackSet;
// node_modules/lodash-es/_arrayFilter.js
/**
* A specialized version of `_.filter` for arrays without support for
* iteratee shorthands.
*
* @private
* @param {Array} [array] The array to iterate over.
* @param {Function} predicate The function invoked per iteration.
* @returns {Array} Returns the new filtered array.
*/
function arrayFilter(array, predicate) {
	var index = -1, length = array == null ? 0 : array.length, resIndex = 0, result = [];
	while (++index < length) {
		var value = array[index];
		if (predicate(value, index, array)) result[resIndex++] = value;
	}
	return result;
}
// node_modules/lodash-es/stubArray.js
/**
* This method returns a new empty array.
*
* @static
* @memberOf _
* @since 4.13.0
* @category Util
* @returns {Array} Returns the new empty array.
* @example
*
* var arrays = _.times(2, _.stubArray);
*
* console.log(arrays);
* // => [[], []]
*
* console.log(arrays[0] === arrays[1]);
* // => false
*/
function stubArray() {
	return [];
}
// node_modules/lodash-es/_getSymbols.js
/** Built-in value references. */
var propertyIsEnumerable = Object.prototype.propertyIsEnumerable;
var nativeGetSymbols = Object.getOwnPropertySymbols;
/**
* Creates an array of the own enumerable symbols of `object`.
*
* @private
* @param {Object} object The object to query.
* @returns {Array} Returns the array of symbols.
*/
var getSymbols = !nativeGetSymbols ? stubArray : function(object) {
	if (object == null) return [];
	object = Object(object);
	return arrayFilter(nativeGetSymbols(object), function(symbol) {
		return propertyIsEnumerable.call(object, symbol);
	});
};
// node_modules/lodash-es/_baseGetAllKeys.js
/**
* The base implementation of `getAllKeys` and `getAllKeysIn` which uses
* `keysFunc` and `symbolsFunc` to get the enumerable property names and
* symbols of `object`.
*
* @private
* @param {Object} object The object to query.
* @param {Function} keysFunc The function to get the keys of `object`.
* @param {Function} symbolsFunc The function to get the symbols of `object`.
* @returns {Array} Returns the array of property names and symbols.
*/
function baseGetAllKeys(object, keysFunc, symbolsFunc) {
	var result = keysFunc(object);
	return isArray(object) ? result : arrayPush(result, symbolsFunc(object));
}
// node_modules/lodash-es/_getAllKeys.js
/**
* Creates an array of own enumerable property names and symbols of `object`.
*
* @private
* @param {Object} object The object to query.
* @returns {Array} Returns the array of property names and symbols.
*/
function getAllKeys(object) {
	return baseGetAllKeys(object, keys, getSymbols);
}
// node_modules/lodash-es/_DataView.js
var DataView = getNative(root, "DataView");
// node_modules/lodash-es/_Promise.js
var Promise$1 = getNative(root, "Promise");
// node_modules/lodash-es/_Set.js
var Set$1 = getNative(root, "Set");
// node_modules/lodash-es/_getTag.js
/** `Object#toString` result references. */
var mapTag$1 = "[object Map]", objectTag$1 = "[object Object]", promiseTag = "[object Promise]", setTag$1 = "[object Set]", weakMapTag = "[object WeakMap]";
var dataViewTag$1 = "[object DataView]";
/** Used to detect maps, sets, and weakmaps. */
var dataViewCtorString = toSource(DataView), mapCtorString = toSource(Map$1), promiseCtorString = toSource(Promise$1), setCtorString = toSource(Set$1), weakMapCtorString = toSource(WeakMap$1);
/**
* Gets the `toStringTag` of `value`.
*
* @private
* @param {*} value The value to query.
* @returns {string} Returns the `toStringTag`.
*/
var getTag = baseGetTag;
if (DataView && getTag(new DataView(/* @__PURE__ */ new ArrayBuffer(1))) != dataViewTag$1 || Map$1 && getTag(new Map$1()) != mapTag$1 || Promise$1 && getTag(Promise$1.resolve()) != promiseTag || Set$1 && getTag(new Set$1()) != setTag$1 || WeakMap$1 && getTag(new WeakMap$1()) != weakMapTag) getTag = function(value) {
	var result = baseGetTag(value), Ctor = result == objectTag$1 ? value.constructor : void 0, ctorString = Ctor ? toSource(Ctor) : "";
	if (ctorString) switch (ctorString) {
		case dataViewCtorString: return dataViewTag$1;
		case mapCtorString: return mapTag$1;
		case promiseCtorString: return promiseTag;
		case setCtorString: return setTag$1;
		case weakMapCtorString: return weakMapTag;
	}
	return result;
};
var _getTag_default = getTag;
// node_modules/lodash-es/_Uint8Array.js
/** Built-in value references. */
var Uint8Array$1 = root.Uint8Array;
// node_modules/lodash-es/_setCacheAdd.js
/** Used to stand-in for `undefined` hash values. */
var HASH_UNDEFINED = "__lodash_hash_undefined__";
/**
* Adds `value` to the array cache.
*
* @private
* @name add
* @memberOf SetCache
* @alias push
* @param {*} value The value to cache.
* @returns {Object} Returns the cache instance.
*/
function setCacheAdd(value) {
	this.__data__.set(value, HASH_UNDEFINED);
	return this;
}
// node_modules/lodash-es/_setCacheHas.js
/**
* Checks if `value` is in the array cache.
*
* @private
* @name has
* @memberOf SetCache
* @param {*} value The value to search for.
* @returns {boolean} Returns `true` if `value` is found, else `false`.
*/
function setCacheHas(value) {
	return this.__data__.has(value);
}
// node_modules/lodash-es/_SetCache.js
/**
*
* Creates an array cache object to store unique values.
*
* @private
* @constructor
* @param {Array} [values] The values to cache.
*/
function SetCache(values) {
	var index = -1, length = values == null ? 0 : values.length;
	this.__data__ = new MapCache();
	while (++index < length) this.add(values[index]);
}
SetCache.prototype.add = SetCache.prototype.push = setCacheAdd;
SetCache.prototype.has = setCacheHas;
// node_modules/lodash-es/_arraySome.js
/**
* A specialized version of `_.some` for arrays without support for iteratee
* shorthands.
*
* @private
* @param {Array} [array] The array to iterate over.
* @param {Function} predicate The function invoked per iteration.
* @returns {boolean} Returns `true` if any element passes the predicate check,
*  else `false`.
*/
function arraySome(array, predicate) {
	var index = -1, length = array == null ? 0 : array.length;
	while (++index < length) if (predicate(array[index], index, array)) return true;
	return false;
}
// node_modules/lodash-es/_cacheHas.js
/**
* Checks if a `cache` value for `key` exists.
*
* @private
* @param {Object} cache The cache to query.
* @param {string} key The key of the entry to check.
* @returns {boolean} Returns `true` if an entry for `key` exists, else `false`.
*/
function cacheHas(cache, key) {
	return cache.has(key);
}
// node_modules/lodash-es/_equalArrays.js
/** Used to compose bitmasks for value comparisons. */
var COMPARE_PARTIAL_FLAG$3 = 1, COMPARE_UNORDERED_FLAG$1 = 2;
/**
* A specialized version of `baseIsEqualDeep` for arrays with support for
* partial deep comparisons.
*
* @private
* @param {Array} array The array to compare.
* @param {Array} other The other array to compare.
* @param {number} bitmask The bitmask flags. See `baseIsEqual` for more details.
* @param {Function} customizer The function to customize comparisons.
* @param {Function} equalFunc The function to determine equivalents of values.
* @param {Object} stack Tracks traversed `array` and `other` objects.
* @returns {boolean} Returns `true` if the arrays are equivalent, else `false`.
*/
function equalArrays(array, other, bitmask, customizer, equalFunc, stack) {
	var isPartial = bitmask & COMPARE_PARTIAL_FLAG$3, arrLength = array.length, othLength = other.length;
	if (arrLength != othLength && !(isPartial && othLength > arrLength)) return false;
	var arrStacked = stack.get(array);
	var othStacked = stack.get(other);
	if (arrStacked && othStacked) return arrStacked == other && othStacked == array;
	var index = -1, result = true, seen = bitmask & COMPARE_UNORDERED_FLAG$1 ? new SetCache() : void 0;
	stack.set(array, other);
	stack.set(other, array);
	while (++index < arrLength) {
		var arrValue = array[index], othValue = other[index];
		if (customizer) var compared = isPartial ? customizer(othValue, arrValue, index, other, array, stack) : customizer(arrValue, othValue, index, array, other, stack);
		if (compared !== void 0) {
			if (compared) continue;
			result = false;
			break;
		}
		if (seen) {
			if (!arraySome(other, function(othValue, othIndex) {
				if (!cacheHas(seen, othIndex) && (arrValue === othValue || equalFunc(arrValue, othValue, bitmask, customizer, stack))) return seen.push(othIndex);
			})) {
				result = false;
				break;
			}
		} else if (!(arrValue === othValue || equalFunc(arrValue, othValue, bitmask, customizer, stack))) {
			result = false;
			break;
		}
	}
	stack["delete"](array);
	stack["delete"](other);
	return result;
}
// node_modules/lodash-es/_mapToArray.js
/**
* Converts `map` to its key-value pairs.
*
* @private
* @param {Object} map The map to convert.
* @returns {Array} Returns the key-value pairs.
*/
function mapToArray(map) {
	var index = -1, result = Array(map.size);
	map.forEach(function(value, key) {
		result[++index] = [key, value];
	});
	return result;
}
// node_modules/lodash-es/_setToArray.js
/**
* Converts `set` to an array of its values.
*
* @private
* @param {Object} set The set to convert.
* @returns {Array} Returns the values.
*/
function setToArray(set) {
	var index = -1, result = Array(set.size);
	set.forEach(function(value) {
		result[++index] = value;
	});
	return result;
}
// node_modules/lodash-es/_equalByTag.js
/** Used to compose bitmasks for value comparisons. */
var COMPARE_PARTIAL_FLAG$2 = 1, COMPARE_UNORDERED_FLAG = 2;
/** `Object#toString` result references. */
var boolTag = "[object Boolean]", dateTag = "[object Date]", errorTag = "[object Error]", mapTag = "[object Map]", numberTag = "[object Number]", regexpTag = "[object RegExp]", setTag = "[object Set]", stringTag = "[object String]", symbolTag = "[object Symbol]";
var arrayBufferTag = "[object ArrayBuffer]", dataViewTag = "[object DataView]";
/** Used to convert symbols to primitives and strings. */
var symbolProto = Symbol$1 ? Symbol$1.prototype : void 0, symbolValueOf = symbolProto ? symbolProto.valueOf : void 0;
/**
* A specialized version of `baseIsEqualDeep` for comparing objects of
* the same `toStringTag`.
*
* **Note:** This function only supports comparing values with tags of
* `Boolean`, `Date`, `Error`, `Number`, `RegExp`, or `String`.
*
* @private
* @param {Object} object The object to compare.
* @param {Object} other The other object to compare.
* @param {string} tag The `toStringTag` of the objects to compare.
* @param {number} bitmask The bitmask flags. See `baseIsEqual` for more details.
* @param {Function} customizer The function to customize comparisons.
* @param {Function} equalFunc The function to determine equivalents of values.
* @param {Object} stack Tracks traversed `object` and `other` objects.
* @returns {boolean} Returns `true` if the objects are equivalent, else `false`.
*/
function equalByTag(object, other, tag, bitmask, customizer, equalFunc, stack) {
	switch (tag) {
		case dataViewTag:
			if (object.byteLength != other.byteLength || object.byteOffset != other.byteOffset) return false;
			object = object.buffer;
			other = other.buffer;
		case arrayBufferTag:
			if (object.byteLength != other.byteLength || !equalFunc(new Uint8Array$1(object), new Uint8Array$1(other))) return false;
			return true;
		case boolTag:
		case dateTag:
		case numberTag: return eq(+object, +other);
		case errorTag: return object.name == other.name && object.message == other.message;
		case regexpTag:
		case stringTag: return object == other + "";
		case mapTag: var convert = mapToArray;
		case setTag:
			var isPartial = bitmask & COMPARE_PARTIAL_FLAG$2;
			convert || (convert = setToArray);
			if (object.size != other.size && !isPartial) return false;
			var stacked = stack.get(object);
			if (stacked) return stacked == other;
			bitmask |= COMPARE_UNORDERED_FLAG;
			stack.set(object, other);
			var result = equalArrays(convert(object), convert(other), bitmask, customizer, equalFunc, stack);
			stack["delete"](object);
			return result;
		case symbolTag: if (symbolValueOf) return symbolValueOf.call(object) == symbolValueOf.call(other);
	}
	return false;
}
// node_modules/lodash-es/_equalObjects.js
/** Used to compose bitmasks for value comparisons. */
var COMPARE_PARTIAL_FLAG$1 = 1;
/** Used to check objects for own properties. */
var hasOwnProperty$1 = Object.prototype.hasOwnProperty;
/**
* A specialized version of `baseIsEqualDeep` for objects with support for
* partial deep comparisons.
*
* @private
* @param {Object} object The object to compare.
* @param {Object} other The other object to compare.
* @param {number} bitmask The bitmask flags. See `baseIsEqual` for more details.
* @param {Function} customizer The function to customize comparisons.
* @param {Function} equalFunc The function to determine equivalents of values.
* @param {Object} stack Tracks traversed `object` and `other` objects.
* @returns {boolean} Returns `true` if the objects are equivalent, else `false`.
*/
function equalObjects(object, other, bitmask, customizer, equalFunc, stack) {
	var isPartial = bitmask & COMPARE_PARTIAL_FLAG$1, objProps = getAllKeys(object), objLength = objProps.length;
	if (objLength != getAllKeys(other).length && !isPartial) return false;
	var index = objLength;
	while (index--) {
		var key = objProps[index];
		if (!(isPartial ? key in other : hasOwnProperty$1.call(other, key))) return false;
	}
	var objStacked = stack.get(object);
	var othStacked = stack.get(other);
	if (objStacked && othStacked) return objStacked == other && othStacked == object;
	var result = true;
	stack.set(object, other);
	stack.set(other, object);
	var skipCtor = isPartial;
	while (++index < objLength) {
		key = objProps[index];
		var objValue = object[key], othValue = other[key];
		if (customizer) var compared = isPartial ? customizer(othValue, objValue, key, other, object, stack) : customizer(objValue, othValue, key, object, other, stack);
		if (!(compared === void 0 ? objValue === othValue || equalFunc(objValue, othValue, bitmask, customizer, stack) : compared)) {
			result = false;
			break;
		}
		skipCtor || (skipCtor = key == "constructor");
	}
	if (result && !skipCtor) {
		var objCtor = object.constructor, othCtor = other.constructor;
		if (objCtor != othCtor && "constructor" in object && "constructor" in other && !(typeof objCtor == "function" && objCtor instanceof objCtor && typeof othCtor == "function" && othCtor instanceof othCtor)) result = false;
	}
	stack["delete"](object);
	stack["delete"](other);
	return result;
}
// node_modules/lodash-es/_baseIsEqualDeep.js
/** Used to compose bitmasks for value comparisons. */
var COMPARE_PARTIAL_FLAG = 1;
/** `Object#toString` result references. */
var argsTag = "[object Arguments]", arrayTag = "[object Array]", objectTag = "[object Object]";
/** Used to check objects for own properties. */
var hasOwnProperty = Object.prototype.hasOwnProperty;
/**
* A specialized version of `baseIsEqual` for arrays and objects which performs
* deep comparisons and tracks traversed objects enabling objects with circular
* references to be compared.
*
* @private
* @param {Object} object The object to compare.
* @param {Object} other The other object to compare.
* @param {number} bitmask The bitmask flags. See `baseIsEqual` for more details.
* @param {Function} customizer The function to customize comparisons.
* @param {Function} equalFunc The function to determine equivalents of values.
* @param {Object} [stack] Tracks traversed `object` and `other` objects.
* @returns {boolean} Returns `true` if the objects are equivalent, else `false`.
*/
function baseIsEqualDeep(object, other, bitmask, customizer, equalFunc, stack) {
	var objIsArr = isArray(object), othIsArr = isArray(other), objTag = objIsArr ? arrayTag : _getTag_default(object), othTag = othIsArr ? arrayTag : _getTag_default(other);
	objTag = objTag == argsTag ? objectTag : objTag;
	othTag = othTag == argsTag ? objectTag : othTag;
	var objIsObj = objTag == objectTag, othIsObj = othTag == objectTag, isSameTag = objTag == othTag;
	if (isSameTag && isBuffer(object)) {
		if (!isBuffer(other)) return false;
		objIsArr = true;
		objIsObj = false;
	}
	if (isSameTag && !objIsObj) {
		stack || (stack = new Stack());
		return objIsArr || isTypedArray(object) ? equalArrays(object, other, bitmask, customizer, equalFunc, stack) : equalByTag(object, other, objTag, bitmask, customizer, equalFunc, stack);
	}
	if (!(bitmask & COMPARE_PARTIAL_FLAG)) {
		var objIsWrapped = objIsObj && hasOwnProperty.call(object, "__wrapped__"), othIsWrapped = othIsObj && hasOwnProperty.call(other, "__wrapped__");
		if (objIsWrapped || othIsWrapped) {
			var objUnwrapped = objIsWrapped ? object.value() : object, othUnwrapped = othIsWrapped ? other.value() : other;
			stack || (stack = new Stack());
			return equalFunc(objUnwrapped, othUnwrapped, bitmask, customizer, stack);
		}
	}
	if (!isSameTag) return false;
	stack || (stack = new Stack());
	return equalObjects(object, other, bitmask, customizer, equalFunc, stack);
}
// node_modules/lodash-es/_baseIsEqual.js
/**
* The base implementation of `_.isEqual` which supports partial comparisons
* and tracks traversed objects.
*
* @private
* @param {*} value The value to compare.
* @param {*} other The other value to compare.
* @param {boolean} bitmask The bitmask flags.
*  1 - Unordered comparison
*  2 - Partial comparison
* @param {Function} [customizer] The function to customize comparisons.
* @param {Object} [stack] Tracks traversed `value` and `other` objects.
* @returns {boolean} Returns `true` if the values are equivalent, else `false`.
*/
function baseIsEqual(value, other, bitmask, customizer, stack) {
	if (value === other) return true;
	if (value == null || other == null || !isObjectLike(value) && !isObjectLike(other)) return value !== value && other !== other;
	return baseIsEqualDeep(value, other, bitmask, customizer, baseIsEqual, stack);
}
// node_modules/lodash-es/_baseIsMatch.js
/**
* The base implementation of `_.isMatch` without support for iteratee shorthands.
*
* @private
* @param {Object} object The object to inspect.
* @param {Object} source The object of property values to match.
* @param {Array} matchData The property names, values, and compare flags to match.
* @param {Function} [customizer] The function to customize comparisons.
* @returns {boolean} Returns `true` if `object` is a match, else `false`.
*/
function baseIsMatch(object, source, matchData, customizer) {
	var index = matchData.length, length = index, noCustomizer = !customizer;
	if (object == null) return !length;
	object = Object(object);
	while (index--) {
		var data = matchData[index];
		if (noCustomizer && data[2] ? data[1] !== object[data[0]] : !(data[0] in object)) return false;
	}
	while (++index < length) {
		data = matchData[index];
		var key = data[0], objValue = object[key], srcValue = data[1];
		if (noCustomizer && data[2]) {
			if (objValue === void 0 && !(key in object)) return false;
		} else {
			var stack = new Stack();
			if (customizer) var result = customizer(objValue, srcValue, key, object, source, stack);
			if (!(result === void 0 ? baseIsEqual(srcValue, objValue, 3, customizer, stack) : result)) return false;
		}
	}
	return true;
}
// node_modules/lodash-es/_isStrictComparable.js
/**
* Checks if `value` is suitable for strict equality comparisons, i.e. `===`.
*
* @private
* @param {*} value The value to check.
* @returns {boolean} Returns `true` if `value` if suitable for strict
*  equality comparisons, else `false`.
*/
function isStrictComparable(value) {
	return value === value && !isObject$1(value);
}
// node_modules/lodash-es/_getMatchData.js
/**
* Gets the property names, values, and compare flags of `object`.
*
* @private
* @param {Object} object The object to query.
* @returns {Array} Returns the match data of `object`.
*/
function getMatchData(object) {
	var result = keys(object), length = result.length;
	while (length--) {
		var key = result[length], value = object[key];
		result[length] = [
			key,
			value,
			isStrictComparable(value)
		];
	}
	return result;
}
// node_modules/lodash-es/_matchesStrictComparable.js
/**
* A specialized version of `matchesProperty` for source values suitable
* for strict equality comparisons, i.e. `===`.
*
* @private
* @param {string} key The key of the property to get.
* @param {*} srcValue The value to match.
* @returns {Function} Returns the new spec function.
*/
function matchesStrictComparable(key, srcValue) {
	return function(object) {
		if (object == null) return false;
		return object[key] === srcValue && (srcValue !== void 0 || key in Object(object));
	};
}
// node_modules/lodash-es/_baseMatches.js
/**
* The base implementation of `_.matches` which doesn't clone `source`.
*
* @private
* @param {Object} source The object of property values to match.
* @returns {Function} Returns the new spec function.
*/
function baseMatches(source) {
	var matchData = getMatchData(source);
	if (matchData.length == 1 && matchData[0][2]) return matchesStrictComparable(matchData[0][0], matchData[0][1]);
	return function(object) {
		return object === source || baseIsMatch(object, source, matchData);
	};
}
// node_modules/lodash-es/_baseHasIn.js
/**
* The base implementation of `_.hasIn` without support for deep paths.
*
* @private
* @param {Object} [object] The object to query.
* @param {Array|string} key The key to check.
* @returns {boolean} Returns `true` if `key` exists, else `false`.
*/
function baseHasIn(object, key) {
	return object != null && key in Object(object);
}
// node_modules/lodash-es/_hasPath.js
/**
* Checks if `path` exists on `object`.
*
* @private
* @param {Object} object The object to query.
* @param {Array|string} path The path to check.
* @param {Function} hasFunc The function to check properties.
* @returns {boolean} Returns `true` if `path` exists, else `false`.
*/
function hasPath(object, path, hasFunc) {
	path = castPath(path, object);
	var index = -1, length = path.length, result = false;
	while (++index < length) {
		var key = toKey(path[index]);
		if (!(result = object != null && hasFunc(object, key))) break;
		object = object[key];
	}
	if (result || ++index != length) return result;
	length = object == null ? 0 : object.length;
	return !!length && isLength(length) && isIndex(key, length) && (isArray(object) || isArguments(object));
}
// node_modules/lodash-es/hasIn.js
/**
* Checks if `path` is a direct or inherited property of `object`.
*
* @static
* @memberOf _
* @since 4.0.0
* @category Object
* @param {Object} object The object to query.
* @param {Array|string} path The path to check.
* @returns {boolean} Returns `true` if `path` exists, else `false`.
* @example
*
* var object = _.create({ 'a': _.create({ 'b': 2 }) });
*
* _.hasIn(object, 'a');
* // => true
*
* _.hasIn(object, 'a.b');
* // => true
*
* _.hasIn(object, ['a', 'b']);
* // => true
*
* _.hasIn(object, 'b');
* // => false
*/
function hasIn(object, path) {
	return object != null && hasPath(object, path, baseHasIn);
}
// node_modules/lodash-es/_baseMatchesProperty.js
/**
* The base implementation of `_.matchesProperty` which doesn't clone `srcValue`.
*
* @private
* @param {string} path The path of the property to get.
* @param {*} srcValue The value to match.
* @returns {Function} Returns the new spec function.
*/
function baseMatchesProperty(path, srcValue) {
	if (isKey(path) && isStrictComparable(srcValue)) return matchesStrictComparable(toKey(path), srcValue);
	return function(object) {
		var objValue = get(object, path);
		return objValue === void 0 && objValue === srcValue ? hasIn(object, path) : baseIsEqual(srcValue, objValue, 3);
	};
}
// node_modules/lodash-es/_baseProperty.js
/**
* The base implementation of `_.property` without support for deep paths.
*
* @private
* @param {string} key The key of the property to get.
* @returns {Function} Returns the new accessor function.
*/
function baseProperty(key) {
	return function(object) {
		return object == null ? void 0 : object[key];
	};
}
// node_modules/lodash-es/_basePropertyDeep.js
/**
* A specialized version of `baseProperty` which supports deep paths.
*
* @private
* @param {Array|string} path The path of the property to get.
* @returns {Function} Returns the new accessor function.
*/
function basePropertyDeep(path) {
	return function(object) {
		return baseGet(object, path);
	};
}
// node_modules/lodash-es/property.js
/**
* Creates a function that returns the value at `path` of a given object.
*
* @static
* @memberOf _
* @since 2.4.0
* @category Util
* @param {Array|string} path The path of the property to get.
* @returns {Function} Returns the new accessor function.
* @example
*
* var objects = [
*   { 'a': { 'b': 2 } },
*   { 'a': { 'b': 1 } }
* ];
*
* _.map(objects, _.property('a.b'));
* // => [2, 1]
*
* _.map(_.sortBy(objects, _.property(['a', 'b'])), 'a.b');
* // => [1, 2]
*/
function property(path) {
	return isKey(path) ? baseProperty(toKey(path)) : basePropertyDeep(path);
}
// node_modules/lodash-es/_baseIteratee.js
/**
* The base implementation of `_.iteratee`.
*
* @private
* @param {*} [value=_.identity] The value to convert to an iteratee.
* @returns {Function} Returns the iteratee.
*/
function baseIteratee(value) {
	if (typeof value == "function") return value;
	if (value == null) return identity;
	if (typeof value == "object") return isArray(value) ? baseMatchesProperty(value[0], value[1]) : baseMatches(value);
	return property(value);
}
// node_modules/lodash-es/findLastIndex.js
var nativeMax = Math.max, nativeMin = Math.min;
/**
* This method is like `_.findIndex` except that it iterates over elements
* of `collection` from right to left.
*
* @static
* @memberOf _
* @since 2.0.0
* @category Array
* @param {Array} array The array to inspect.
* @param {Function} [predicate=_.identity] The function invoked per iteration.
* @param {number} [fromIndex=array.length-1] The index to search from.
* @returns {number} Returns the index of the found element, else `-1`.
* @example
*
* var users = [
*   { 'user': 'barney',  'active': true },
*   { 'user': 'fred',    'active': false },
*   { 'user': 'pebbles', 'active': false }
* ];
*
* _.findLastIndex(users, function(o) { return o.user == 'pebbles'; });
* // => 2
*
* // The `_.matches` iteratee shorthand.
* _.findLastIndex(users, { 'user': 'barney', 'active': true });
* // => 0
*
* // The `_.matchesProperty` iteratee shorthand.
* _.findLastIndex(users, ['active', false]);
* // => 2
*
* // The `_.property` iteratee shorthand.
* _.findLastIndex(users, 'active');
* // => 0
*/
function findLastIndex(array, predicate, fromIndex) {
	var length = array == null ? 0 : array.length;
	if (!length) return -1;
	var index = length - 1;
	if (fromIndex !== void 0) {
		index = toInteger(fromIndex);
		index = fromIndex < 0 ? nativeMax(length + index, 0) : nativeMin(index, length - 1);
	}
	return baseFindIndex(array, baseIteratee(predicate, 3), index, true);
}
// node_modules/lodash-es/fromPairs.js
/**
* The inverse of `_.toPairs`; this method returns an object composed
* from key-value `pairs`.
*
* @static
* @memberOf _
* @since 4.0.0
* @category Array
* @param {Array} pairs The key-value pairs.
* @returns {Object} Returns the new object.
* @example
*
* _.fromPairs([['a', 1], ['b', 2]]);
* // => { 'a': 1, 'b': 2 }
*/
function fromPairs(pairs) {
	var index = -1, length = pairs == null ? 0 : pairs.length, result = {};
	while (++index < length) {
		var pair = pairs[index];
		baseAssignValue(result, pair[0], pair[1]);
	}
	return result;
}
// node_modules/lodash-es/isEqual.js
/**
* Performs a deep comparison between two values to determine if they are
* equivalent.
*
* **Note:** This method supports comparing arrays, array buffers, booleans,
* date objects, error objects, maps, numbers, `Object` objects, regexes,
* sets, strings, symbols, and typed arrays. `Object` objects are compared
* by their own, not inherited, enumerable properties. Functions and DOM
* nodes are compared by strict equality, i.e. `===`.
*
* @static
* @memberOf _
* @since 0.1.0
* @category Lang
* @param {*} value The value to compare.
* @param {*} other The other value to compare.
* @returns {boolean} Returns `true` if the values are equivalent, else `false`.
* @example
*
* var object = { 'a': 1 };
* var other = { 'a': 1 };
*
* _.isEqual(object, other);
* // => true
*
* object === other;
* // => false
*/
function isEqual(value, other) {
	return baseIsEqual(value, other);
}
// node_modules/lodash-es/isNil.js
/**
* Checks if `value` is `null` or `undefined`.
*
* @static
* @memberOf _
* @since 4.0.0
* @category Lang
* @param {*} value The value to check.
* @returns {boolean} Returns `true` if `value` is nullish, else `false`.
* @example
*
* _.isNil(null);
* // => true
*
* _.isNil(void 0);
* // => true
*
* _.isNil(NaN);
* // => false
*/
function isNil(value) {
	return value == null;
}
// node_modules/lodash-es/isUndefined.js
/**
* Checks if `value` is `undefined`.
*
* @static
* @since 0.1.0
* @memberOf _
* @category Lang
* @param {*} value The value to check.
* @returns {boolean} Returns `true` if `value` is `undefined`, else `false`.
* @example
*
* _.isUndefined(void 0);
* // => true
*
* _.isUndefined(null);
* // => false
*/
function isUndefined$1(value) {
	return value === void 0;
}
// node_modules/lodash-es/_baseSet.js
/**
* The base implementation of `_.set`.
*
* @private
* @param {Object} object The object to modify.
* @param {Array|string} path The path of the property to set.
* @param {*} value The value to set.
* @param {Function} [customizer] The function to customize path creation.
* @returns {Object} Returns `object`.
*/
function baseSet(object, path, value, customizer) {
	if (!isObject$1(object)) return object;
	path = castPath(path, object);
	var index = -1, length = path.length, lastIndex = length - 1, nested = object;
	while (nested != null && ++index < length) {
		var key = toKey(path[index]), newValue = value;
		if (key === "__proto__" || key === "constructor" || key === "prototype") return object;
		if (index != lastIndex) {
			var objValue = nested[key];
			newValue = customizer ? customizer(objValue, key, nested) : void 0;
			if (newValue === void 0) newValue = isObject$1(objValue) ? objValue : isIndex(path[index + 1]) ? [] : {};
		}
		assignValue(nested, key, newValue);
		nested = nested[key];
	}
	return object;
}
// node_modules/lodash-es/_basePickBy.js
/**
* The base implementation of  `_.pickBy` without support for iteratee shorthands.
*
* @private
* @param {Object} object The source object.
* @param {string[]} paths The property paths to pick.
* @param {Function} predicate The function invoked per property.
* @returns {Object} Returns the new object.
*/
function basePickBy(object, paths, predicate) {
	var index = -1, length = paths.length, result = {};
	while (++index < length) {
		var path = paths[index], value = baseGet(object, path);
		if (predicate(value, path)) baseSet(result, castPath(path, object), value);
	}
	return result;
}
// node_modules/lodash-es/_basePick.js
/**
* The base implementation of `_.pick` without support for individual
* property identifiers.
*
* @private
* @param {Object} object The source object.
* @param {string[]} paths The property paths to pick.
* @returns {Object} Returns the new object.
*/
function basePick(object, paths) {
	return basePickBy(object, paths, function(value, path) {
		return hasIn(object, path);
	});
}
// node_modules/lodash-es/pick.js
/**
* Creates an object composed of the picked `object` properties.
*
* @static
* @since 0.1.0
* @memberOf _
* @category Object
* @param {Object} object The source object.
* @param {...(string|string[])} [paths] The property paths to pick.
* @returns {Object} Returns the new object.
* @example
*
* var object = { 'a': 1, 'b': '2', 'c': 3 };
*
* _.pick(object, ['a', 'c']);
* // => { 'a': 1, 'c': 3 }
*/
var pick = flatRest(function(object, paths) {
	return object == null ? {} : basePick(object, paths);
});
// node_modules/element-plus/es/utils/vue/install.mjs
var withPropsDefaultsSetter = (target) => {
	const _p = target.props;
	const props = isArray$1(_p) ? fromPairs(_p.map((key) => [key, {}])) : _p;
	target.setPropsDefaults = (defaults) => {
		if (!props) return;
		for (const [key, value] of Object.entries(defaults)) {
			const prop = props[key];
			if (!hasOwn(props, key)) continue;
			if (isPlainObject(prop)) {
				props[key] = {
					...prop,
					default: value
				};
				continue;
			}
			props[key] = {
				type: prop,
				default: value
			};
		}
		target.props = props;
	};
};
var withInstall = (main, extra) => {
	main.install = (app) => {
		for (const comp of [main, ...Object.values(extra ?? {})]) app.component(comp.name, comp);
	};
	if (extra) for (const [key, comp] of Object.entries(extra)) main[key] = comp;
	withPropsDefaultsSetter(main);
	return main;
};
var withNoopInstall = (component) => {
	component.install = NOOP;
	withPropsDefaultsSetter(component);
	return component;
};
// node_modules/element-plus/es/components/select/src/token.mjs
var selectGroupKey = Symbol("ElSelectGroup");
var selectKey = Symbol("ElSelect");
// node_modules/element-plus/es/_virtual/_plugin-vue_export-helper.mjs
var _plugin_vue_export_helper_default$1 = (sfc, props) => {
	const target = sfc.__vccOpts || sfc;
	for (const [key, val] of props) target[key] = val;
	return target;
};
// node_modules/element-plus/es/utils/dom/aria.mjs
var isShadowRoot$1 = (e) => {
	if (typeof ShadowRoot === "undefined") return false;
	return e instanceof ShadowRoot;
};
var isHTMLElement$1 = (e) => {
	if (typeof Element === "undefined") return false;
	return e instanceof Element;
};
/**
* @desc Determine if target element is focusable
* @param element {HTMLElement}
* @returns {Boolean} true if it is focusable
*/
var isFocusable = (element) => {
	if (element.tabIndex > 0 || element.tabIndex === 0 && element.getAttribute("tabIndex") !== null) return true;
	if (element.tabIndex < 0 || element.hasAttribute("disabled") || element.getAttribute("aria-disabled") === "true") return false;
	switch (element.nodeName) {
		case "A": return !!element.href && element.rel !== "ignore";
		case "INPUT": return !(element.type === "hidden" || element.type === "file");
		case "BUTTON":
		case "SELECT":
		case "TEXTAREA": return true;
		default: return false;
	}
};
var focusElement = (el, options) => {
	if (!el || !el.focus) return;
	let cleanup = false;
	if (isHTMLElement$1(el) && !isFocusable(el) && !el.getAttribute("tabindex")) {
		el.setAttribute("tabindex", "-1");
		cleanup = true;
	}
	el.focus(options);
	if (isHTMLElement$1(el) && cleanup) el.removeAttribute("tabindex");
};
// node_modules/@vueuse/shared/dist/index.js
/**
*
* @deprecated This function will be removed in future version.
*
* Note: If you are using Vue 3.4+, you can straight use computed instead.
* Because in Vue 3.4+, if computed new value does not change,
* computed, effect, watch, watchEffect, render dependencies will not be triggered.
* refer: https://github.com/vuejs/core/pull/5912
*
* @param fn effect function
* @param options WatchOptionsBase
* @returns readonly shallowRef
*/
function computedEager(fn, options) {
	var _options$flush;
	const result = /* @__PURE__ */ shallowRef();
	watchEffect(() => {
		result.value = fn();
	}, {
		...options,
		flush: (_options$flush = options === null || options === void 0 ? void 0 : options.flush) !== null && _options$flush !== void 0 ? _options$flush : "sync"
	});
	return /* @__PURE__ */ readonly(result);
}
/**
* Call onScopeDispose() if it's inside an effect scope lifecycle, if not, do nothing
*
* @param fn
*/
function tryOnScopeDispose(fn, failSilently) {
	if (getCurrentScope()) {
		onScopeDispose(fn, failSilently);
		return true;
	}
	return false;
}
var isClient = typeof window !== "undefined" && typeof document !== "undefined";
typeof WorkerGlobalScope !== "undefined" && globalThis instanceof WorkerGlobalScope;
var notNullish = (val) => val != null;
var toString = Object.prototype.toString;
var isObject = (val) => toString.call(val) === "[object Object]";
var noop = () => {};
var isIOS = /* #__PURE__ */ getIsIOS();
function getIsIOS() {
	var _window, _window2, _window3;
	return isClient && !!((_window = window) === null || _window === void 0 || (_window = _window.navigator) === null || _window === void 0 ? void 0 : _window.userAgent) && (/iP(?:ad|hone|od)/.test(window.navigator.userAgent) || ((_window2 = window) === null || _window2 === void 0 || (_window2 = _window2.navigator) === null || _window2 === void 0 ? void 0 : _window2.maxTouchPoints) > 2 && /iPad|Macintosh/.test((_window3 = window) === null || _window3 === void 0 ? void 0 : _window3.navigator.userAgent));
}
function createFilterWrapper(filter, fn) {
	function wrapper(...args) {
		return new Promise((resolve, reject) => {
			Promise.resolve(filter(() => fn.apply(this, args), {
				fn,
				thisArg: this,
				args
			})).then(resolve).catch(reject);
		});
	}
	if ("cancel" in filter) Object.assign(wrapper, {
		cancel: filter.cancel,
		flush: filter.flush,
		isPending: filter.isPending
	});
	return wrapper;
}
/**
* Create an EventFilter that debounce the events
*/
function debounceFilter(ms, options = {}) {
	let timer;
	let maxTimer;
	let lastRejector = noop;
	let lastResolve = noop;
	const _pending = /* @__PURE__ */ shallowRef(false);
	const _clearTimeout = (timer) => {
		clearTimeout(timer);
		lastRejector();
		lastRejector = noop;
	};
	let lastInvoker;
	const handler = (invoke) => {
		const duration = toValue(ms);
		const maxDuration = toValue(options.maxWait);
		if (timer) _clearTimeout(timer);
		if (duration <= 0 || maxDuration !== void 0 && maxDuration <= 0) {
			if (maxTimer) {
				_clearTimeout(maxTimer);
				maxTimer = void 0;
			}
			_pending.value = false;
			return Promise.resolve(invoke());
		}
		_pending.value = true;
		return new Promise((resolve, reject) => {
			lastRejector = options.rejectOnCancel ? reject : resolve;
			lastResolve = resolve;
			lastInvoker = invoke;
			if (maxDuration && !maxTimer) maxTimer = setTimeout(() => {
				if (timer) _clearTimeout(timer);
				maxTimer = void 0;
				_pending.value = false;
				resolve(lastInvoker());
			}, maxDuration);
			timer = setTimeout(() => {
				if (maxTimer) _clearTimeout(maxTimer);
				maxTimer = void 0;
				_pending.value = false;
				resolve(invoke());
			}, duration);
		});
	};
	return Object.assign(handler, {
		cancel: () => {
			if (timer) {
				_clearTimeout(timer);
				timer = void 0;
			}
			if (maxTimer) {
				_clearTimeout(maxTimer);
				maxTimer = void 0;
			}
			_pending.value = false;
			lastResolve = noop;
		},
		flush: () => {
			if (_pending.value) {
				if (timer) {
					clearTimeout(timer);
					timer = void 0;
				}
				if (maxTimer) {
					clearTimeout(maxTimer);
					maxTimer = void 0;
				}
				_pending.value = false;
				const resolve = lastResolve;
				lastRejector = noop;
				lastResolve = noop;
				resolve(lastInvoker());
			}
		},
		isPending: /* @__PURE__ */ shallowReadonly(_pending)
	});
}
function toArray(value) {
	return Array.isArray(value) ? value : [value];
}
/**
* Debounce execution of a function.
*
* @see https://vueuse.org/useDebounceFn
* @param  fn          A function to be executed after delay milliseconds debounced.
* @param  ms          A zero-or-greater delay in milliseconds. For event callbacks, values around 100 or 250 (or even higher) are most useful.
* @param  options     Options
*
* @return A new, debounced, function with isPending, cancel, and flush properties.
*/
function useDebounceFn(fn, ms = 200, options = {}) {
	return createFilterWrapper(debounceFilter(ms, options), fn);
}
/**
* Wrapper for `setTimeout` with controls.
*
* @param cb
* @param interval
* @param options
*/
function useTimeoutFn(cb, interval, options = {}) {
	const { immediate = true, immediateCallback = false } = options;
	const isPending = /* @__PURE__ */ shallowRef(false);
	let timer;
	function clear() {
		if (timer) {
			clearTimeout(timer);
			timer = void 0;
		}
	}
	function stop() {
		isPending.value = false;
		clear();
	}
	function start(...args) {
		if (immediateCallback) cb();
		clear();
		isPending.value = true;
		timer = setTimeout(() => {
			isPending.value = false;
			timer = void 0;
			cb(...args);
		}, toValue(interval));
	}
	if (immediate) {
		isPending.value = true;
		if (isClient) start();
	}
	tryOnScopeDispose(stop);
	return {
		isPending: /* @__PURE__ */ shallowReadonly(isPending),
		start,
		stop
	};
}
/**
* Shorthand for watching value with {immediate: true}
*
* @see https://vueuse.org/watchImmediate
*/
function watchImmediate(source, cb, options) {
	return watch(source, cb, {
		...options,
		immediate: true
	});
}
// node_modules/@vueuse/core/dist/index.js
var defaultWindow = isClient ? window : void 0;
isClient && window.document;
isClient && window.navigator;
isClient && window.location;
/**
* Get the dom element of a ref of element or Vue component instance
*
* @param elRef
*/
function unrefElement(elRef) {
	var _$el;
	const plain = toValue(elRef);
	return (_$el = plain === null || plain === void 0 ? void 0 : plain.$el) !== null && _$el !== void 0 ? _$el : plain;
}
function useEventListener(...args) {
	const register = (el, event, listener, options) => {
		el.addEventListener(event, listener, options);
		return () => el.removeEventListener(event, listener, options);
	};
	const firstParamTargets = computed(() => {
		const test = toArray(toValue(args[0])).filter((e) => e != null);
		return test.every((e) => typeof e !== "string") ? test : void 0;
	});
	return watchImmediate(() => {
		var _firstParamTargets$va, _firstParamTargets$va2;
		return [
			(_firstParamTargets$va = (_firstParamTargets$va2 = firstParamTargets.value) === null || _firstParamTargets$va2 === void 0 ? void 0 : _firstParamTargets$va2.map((e) => unrefElement(e))) !== null && _firstParamTargets$va !== void 0 ? _firstParamTargets$va : [defaultWindow].filter((e) => e != null),
			toArray(toValue(firstParamTargets.value ? args[1] : args[0])),
			toArray(unref(firstParamTargets.value ? args[2] : args[1])),
			toValue(firstParamTargets.value ? args[3] : args[2])
		];
	}, ([raw_targets, raw_events, raw_listeners, raw_options], _, onCleanup) => {
		if (!(raw_targets === null || raw_targets === void 0 ? void 0 : raw_targets.length) || !(raw_events === null || raw_events === void 0 ? void 0 : raw_events.length) || !(raw_listeners === null || raw_listeners === void 0 ? void 0 : raw_listeners.length)) return;
		const optionsClone = isObject(raw_options) ? { ...raw_options } : raw_options;
		const cleanups = raw_targets.flatMap((el) => raw_events.flatMap((event) => raw_listeners.map((listener) => register(el, event, listener, optionsClone))));
		onCleanup(() => {
			cleanups.forEach((fn) => fn());
		});
	}, { flush: "post" });
}
var _iOSWorkaround = false;
function onClickOutside(target, handler, options = {}) {
	const { window = defaultWindow, ignore = [], capture = true, detectIframe = false, controls = false } = options;
	if (!window) return controls ? {
		stop: noop,
		cancel: noop,
		trigger: noop
	} : noop;
	if (isIOS && !_iOSWorkaround) {
		_iOSWorkaround = true;
		const listenerOptions = { passive: true };
		Array.from(window.document.body.children).forEach((el) => el.addEventListener("click", noop, listenerOptions));
		window.document.documentElement.addEventListener("click", noop, listenerOptions);
	}
	let shouldListen = true;
	const shouldIgnore = (event) => {
		return toValue(ignore).some((target) => {
			if (typeof target === "string") return Array.from(window.document.querySelectorAll(target)).some((el) => el === event.target || event.composedPath().includes(el));
			else {
				const el = unrefElement(target);
				return el && (event.target === el || event.composedPath().includes(el));
			}
		});
	};
	/**
	* Determines if the given target has multiple root elements.
	* Referenced from: https://github.com/vuejs/test-utils/blob/ccb460be55f9f6be05ab708500a41ec8adf6f4bc/src/vue-wrapper.ts#L21
	*/
	function hasMultipleRoots(target) {
		const vm = toValue(target);
		return vm && vm.$.subTree.shapeFlag === 16;
	}
	function checkMultipleRoots(target, event) {
		const vm = toValue(target);
		const children = vm.$.subTree && vm.$.subTree.children;
		if (children == null || !Array.isArray(children)) return false;
		return children.some((child) => child.el === event.target || event.composedPath().includes(child.el));
	}
	const listener = (event) => {
		const el = unrefElement(target);
		if (event.target == null) return;
		if (!(el instanceof Element) && hasMultipleRoots(target) && checkMultipleRoots(target, event)) return;
		if (!el || el === event.target || event.composedPath().includes(el)) return;
		if ("detail" in event && event.detail === 0) shouldListen = !shouldIgnore(event);
		if (!shouldListen) {
			shouldListen = true;
			return;
		}
		handler(event);
	};
	let isProcessingClick = false;
	const cleanup = [
		useEventListener(window, "click", (event) => {
			if (!isProcessingClick) {
				isProcessingClick = true;
				setTimeout(() => {
					isProcessingClick = false;
				}, 0);
				listener(event);
			}
		}, {
			passive: true,
			capture
		}),
		useEventListener(window, "pointerdown", (e) => {
			const el = unrefElement(target);
			shouldListen = !shouldIgnore(e) && !!(el && !e.composedPath().includes(el));
		}, { passive: true }),
		detectIframe && useEventListener(window, "blur", (event) => {
			setTimeout(() => {
				const el = unrefElement(target);
				let activeEl = window.document.activeElement;
				while (activeEl === null || activeEl === void 0 ? void 0 : activeEl.shadowRoot) activeEl = activeEl.shadowRoot.activeElement;
				if ((activeEl === null || activeEl === void 0 ? void 0 : activeEl.tagName) === "IFRAME" && !(el === null || el === void 0 ? void 0 : el.contains(window.document.activeElement))) handler(event);
			}, 0);
		}, { passive: true })
	].filter(Boolean);
	const stop = () => cleanup.forEach((fn) => fn());
	if (controls) return {
		stop,
		cancel: () => {
			shouldListen = false;
		},
		trigger: (event) => {
			shouldListen = true;
			listener(event);
			shouldListen = false;
		}
	};
	return stop;
}
/**
* Mounted state in ref.
*
* @see https://vueuse.org/useMounted
*
* @__NO_SIDE_EFFECTS__
*/
function useMounted() {
	const isMounted = /* @__PURE__ */ shallowRef(false);
	const instance = getCurrentInstance();
	if (instance) onMounted(() => {
		isMounted.value = true;
	}, instance);
	return isMounted;
}
/* @__NO_SIDE_EFFECTS__ */
function useSupported(callback) {
	const isMounted = useMounted();
	return computed(() => {
		isMounted.value;
		return Boolean(callback());
	});
}
/**
* Watch for changes being made to the DOM tree.
*
* @see https://vueuse.org/useMutationObserver
* @see https://developer.mozilla.org/en-US/docs/Web/API/MutationObserver MutationObserver MDN
* @param target
* @param callback
* @param options
*/
function useMutationObserver(target, callback, options = {}) {
	const { window = defaultWindow, ...mutationOptions } = options;
	let observer;
	const isSupported = /* @__PURE__ */ useSupported(() => window && "MutationObserver" in window);
	const cleanup = () => {
		if (observer) {
			observer.disconnect();
			observer = void 0;
		}
	};
	const stopWatch = watch(computed(() => {
		const items = toArray(toValue(target)).map(unrefElement).filter(notNullish);
		return new Set(items);
	}), (newTargets) => {
		cleanup();
		if (isSupported.value && newTargets.size) {
			observer = new MutationObserver(callback);
			newTargets.forEach((el) => observer.observe(el, mutationOptions));
		}
	}, {
		immediate: true,
		flush: "post"
	});
	const takeRecords = () => {
		return observer === null || observer === void 0 ? void 0 : observer.takeRecords();
	};
	const stop = () => {
		stopWatch();
		cleanup();
	};
	tryOnScopeDispose(stop);
	return {
		isSupported,
		stop,
		takeRecords
	};
}
/**
* Reports changes to the dimensions of an Element's content or the border-box
*
* @see https://vueuse.org/useResizeObserver
* @param target
* @param callback
* @param options
*/
function useResizeObserver(target, callback, options = {}) {
	const { window = defaultWindow, ...observerOptions } = options;
	let observer;
	const isSupported = /* @__PURE__ */ useSupported(() => window && "ResizeObserver" in window);
	const cleanup = () => {
		if (observer) {
			observer.disconnect();
			observer = void 0;
		}
	};
	const stopWatch = watch(computed(() => {
		const _targets = toValue(target);
		return Array.isArray(_targets) ? _targets.map((el) => unrefElement(el)) : [unrefElement(_targets)];
	}), (els) => {
		cleanup();
		if (isSupported.value && window) {
			observer = new ResizeObserver(callback);
			for (const _el of els) if (_el instanceof Element) observer.observe(_el, observerOptions);
		}
	}, {
		immediate: true,
		flush: "post"
	});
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
// node_modules/element-plus/es/utils/browser.mjs
var isFirefox = () => isClient && /firefox/i.test(window.navigator.userAgent);
var isAndroid = () => isClient && /android/i.test(window.navigator.userAgent);
// node_modules/element-plus/es/hooks/use-namespace/index.mjs
var statePrefix = "is-";
var _bem = (namespace, block, blockSuffix, element, modifier) => {
	let cls = `${namespace}-${block}`;
	if (blockSuffix) cls += `-${blockSuffix}`;
	if (element) cls += `__${element}`;
	if (modifier) cls += `--${modifier}`;
	return cls;
};
var namespaceContextKey = Symbol("namespaceContextKey");
var useGetDerivedNamespace = (namespaceOverrides) => {
	const derivedNamespace = namespaceOverrides || (getCurrentInstance() ? inject(namespaceContextKey, /* @__PURE__ */ ref("el")) : /* @__PURE__ */ ref("el"));
	return computed(() => {
		return unref(derivedNamespace) || "el";
	});
};
var useNamespace = (block, namespaceOverrides) => {
	const namespace = useGetDerivedNamespace(namespaceOverrides);
	const b = (blockSuffix = "") => _bem(namespace.value, block, blockSuffix, "", "");
	const e = (element) => element ? _bem(namespace.value, block, "", element, "") : "";
	const m = (modifier) => modifier ? _bem(namespace.value, block, "", "", modifier) : "";
	const be = (blockSuffix, element) => blockSuffix && element ? _bem(namespace.value, block, blockSuffix, element, "") : "";
	const em = (element, modifier) => element && modifier ? _bem(namespace.value, block, "", element, modifier) : "";
	const bm = (blockSuffix, modifier) => blockSuffix && modifier ? _bem(namespace.value, block, blockSuffix, "", modifier) : "";
	const bem = (blockSuffix, element, modifier) => blockSuffix && element && modifier ? _bem(namespace.value, block, blockSuffix, element, modifier) : "";
	const is = (name, ...args) => {
		const state = args.length >= 1 ? args[0] : true;
		return name && state ? `${statePrefix}${name}` : "";
	};
	const cssVar = (object) => {
		const styles = {};
		for (const key in object) if (object[key]) styles[`--${namespace.value}-${key}`] = object[key];
		return styles;
	};
	const cssVarBlock = (object) => {
		const styles = {};
		for (const key in object) if (object[key]) styles[`--${namespace.value}-${block}-${key}`] = object[key];
		return styles;
	};
	const cssVarName = (name) => `--${namespace.value}-${name}`;
	const cssVarBlockName = (name) => `--${namespace.value}-${block}-${name}`;
	return {
		namespace,
		b,
		e,
		m,
		be,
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
// node_modules/element-plus/es/utils/types.mjs
var isUndefined = (val) => val === void 0;
var isBoolean = (val) => typeof val === "boolean";
var isNumber = (val) => typeof val === "number";
var isEmpty = (val) => !val && val !== 0 || isArray$1(val) && val.length === 0 || isObject$2(val) && !Object.keys(val).length;
var isElement$1 = (e) => {
	if (typeof Element === "undefined") return false;
	return e instanceof Element;
};
var isStringNumber = (val) => {
	if (!isString(val)) return false;
	return !Number.isNaN(Number(val));
};
// node_modules/element-plus/es/utils/error.mjs
var ElementPlusError = class extends Error {
	constructor(m) {
		super(m);
		this.name = "ElementPlusError";
	}
};
function throwError(scope, m) {
	throw new ElementPlusError(`[${scope}] ${m}`);
}
function debugWarn(scope, message) {
	{
		const error = isString(scope) ? new ElementPlusError(`[${scope}] ${message}`) : scope;
		console.warn(error);
	}
}
// node_modules/element-plus/es/hooks/use-id/index.mjs
var defaultIdInjection = {
	prefix: Math.floor(Math.random() * 1e4),
	current: 0
};
var ID_INJECTION_KEY = Symbol("elIdInjection");
var useIdInjection = () => {
	return getCurrentInstance() ? inject(ID_INJECTION_KEY, defaultIdInjection) : defaultIdInjection;
};
var useId = (deterministicId) => {
	const idInjection = useIdInjection();
	if (!isClient && idInjection === defaultIdInjection) debugWarn("IdInjection", `Looks like you are using server rendering, you must provide a id provider to ensure the hydration process to be succeed
usage: app.provide(ID_INJECTION_KEY, {
  prefix: number,
  current: number,
})`);
	const namespace = useGetDerivedNamespace();
	return computedEager(() => unref(deterministicId) || `${namespace.value}-id-${idInjection.prefix}-${idInjection.current++}`);
};
// node_modules/element-plus/es/utils/objects.mjs
var keysOf = (arr) => Object.keys(arr);
// node_modules/element-plus/es/utils/vue/props/runtime.mjs
var epPropKey = "__epPropKey";
var definePropType = (val) => val;
var isEpProp = (val) => isObject$2(val) && !!val["__epPropKey"];
/**
* @description Build prop. It can better optimize prop types
* @description 生成 prop，能更好地优化类型
* @example
// limited options
// the type will be PropType<'light' | 'dark'>
buildProp({
type: String,
values: ['light', 'dark'],
} as const)
* @example
// limited options and other types
// the type will be PropType<'small' | 'large' | number>
buildProp({
type: [String, Number],
values: ['small', 'large'],
validator: (val: unknown): val is number => typeof val === 'number',
} as const)
@link see more: https://github.com/element-plus/element-plus/pull/3341
*/
var buildProp = (prop, key) => {
	if (!isObject$2(prop) || isEpProp(prop)) return prop;
	const { values, required, default: defaultValue, type, validator } = prop;
	const epProp = {
		type,
		required: !!required,
		validator: values || validator ? (val) => {
			let valid = false;
			let allowedValues = [];
			if (values) {
				allowedValues = Array.from(values);
				if (hasOwn(prop, "default")) allowedValues.push(defaultValue);
				valid ||= allowedValues.includes(val);
			}
			if (validator) valid ||= validator(val);
			if (!valid && allowedValues.length > 0) {
				const allowValuesText = [...new Set(allowedValues)].map((value) => JSON.stringify(value)).join(", ");
				warn(`Invalid prop: validation failed${key ? ` for prop "${key}"` : ""}. Expected one of [${allowValuesText}], got value ${JSON.stringify(val)}.`);
			}
			return valid;
		} : void 0,
		[epPropKey]: true
	};
	if (hasOwn(prop, "default")) epProp.default = defaultValue;
	return epProp;
};
var buildProps = (props) => fromPairs(Object.entries(props).map(([key, option]) => [key, buildProp(option, key)]));
// node_modules/element-plus/es/components/select/src/option.mjs
var COMPONENT_NAME$4 = "ElOption";
var optionProps = buildProps({
	/**
	* @description value of option
	*/
	value: {
		type: [
			String,
			Number,
			Boolean,
			Object
		],
		required: true
	},
	/**
	* @description label of option, same as `value` if omitted
	*/
	label: { type: [String, Number] },
	created: Boolean,
	/**
	* @description whether option is disabled
	*/
	disabled: Boolean
});
// node_modules/element-plus/es/utils/strings.mjs
/**
* fork from {@link https://github.com/sindresorhus/escape-string-regexp}
*/
var escapeStringRegexp = (string = "") => string.replace(/[|\\{}()[\]^$+*?.]/g, "\\$&").replace(/-/g, "\\x2d");
// node_modules/element-plus/es/utils/arrays.mjs
/** like `_.castArray`, except falsy value returns empty array. */
var castArray = (arr) => {
	if (!arr && arr !== 0) return [];
	return isArray$1(arr) ? arr : [arr];
};
// node_modules/element-plus/es/components/select/src/useOption.mjs
function useOption(props, states) {
	const select = inject(selectKey);
	if (!select) throwError(COMPONENT_NAME$4, "usage: <el-select><el-option /></el-select/>");
	const selectGroup = inject(selectGroupKey, { disabled: false });
	const itemSelected = computed(() => {
		return contains(castArray$1(select.props.modelValue), props.value);
	});
	const limitReached = computed(() => {
		if (select.props.multiple) {
			const modelValue = castArray$1(select.props.modelValue ?? []);
			return !itemSelected.value && modelValue.length >= select.props.multipleLimit && select.props.multipleLimit > 0;
		} else return false;
	});
	const currentLabel = computed(() => {
		return props.label ?? (isObject$2(props.value) ? "" : props.value);
	});
	const currentValue = computed(() => {
		return props.value || props.label || "";
	});
	const isDisabled = computed(() => {
		return select.selectDisabled || props.disabled || states.groupDisabled || limitReached.value;
	});
	const instance = getCurrentInstance();
	const contains = (arr = [], target) => {
		if (!isObject$2(props.value)) return arr && arr.includes(target);
		else {
			const valueKey = select.props.valueKey;
			return arr && arr.some((item) => {
				return /* @__PURE__ */ toRaw(get(item, valueKey)) === get(target, valueKey);
			});
		}
	};
	const hoverItem = () => {
		if (!isDisabled.value) select.states.hoveringIndex = select.optionsArray.indexOf(instance.proxy);
	};
	const updateOption = (query) => {
		states.visible = new RegExp(escapeStringRegexp(query), "i").test(String(currentLabel.value)) || props.created;
	};
	watch(() => currentLabel.value, () => {
		if (!props.created && !select.props.remote) select.setSelected();
	});
	watch(() => props.value, (val, oldVal) => {
		const { remote, valueKey } = select.props;
		if (remote ? val !== oldVal : !isEqual(val, oldVal)) {
			select.onOptionDestroy(oldVal, instance.proxy);
			select.onOptionCreate(instance.proxy);
		}
		if (!props.created && !remote) {
			if (valueKey && isObject$2(val) && isObject$2(oldVal) && val[valueKey] === oldVal[valueKey]) return;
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
// node_modules/element-plus/es/components/select/src/option.vue_vue_type_script_lang.mjs
var option_vue_vue_type_script_lang_default = /* @__PURE__ */ defineComponent({
	name: COMPONENT_NAME$4,
	componentName: COMPONENT_NAME$4,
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
		const mouseMoveEventName = isIOS ? null : "mousemove";
		const { currentLabel, itemSelected, isDisabled, select, hoverItem, updateOption } = useOption(props, states);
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
				if (select.states.cachedOptions.get(key) === vm && !doesSelected) select.states.cachedOptions.delete(key);
			});
			select.onOptionDestroy(key, vm);
		});
		function selectOptionClick() {
			if (!isDisabled.value) select.handleOptionSelect(vm);
		}
		const handleMousedown = (event) => {
			let target = event.target;
			const currentTarget = event.currentTarget;
			while (target && target !== currentTarget) {
				if (isFocusable(target)) return;
				target = target.parentElement;
			}
			event.preventDefault();
		};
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
			mouseMoveEventName,
			hoverItem,
			handleMousedown,
			updateOption,
			selectOptionClick
		};
	}
});
// node_modules/element-plus/es/components/select/src/option2.mjs
var _hoisted_1$13 = [
	"id",
	"aria-disabled",
	"aria-selected"
];
function _sfc_render$4(_ctx, _cache, $props, $setup, $data, $options) {
	return withDirectives((openBlock(), createElementBlock("li", mergeProps({
		id: _ctx.id,
		class: _ctx.containerKls,
		role: "option",
		"aria-disabled": _ctx.isDisabled || void 0,
		"aria-selected": _ctx.itemSelected
	}, { [toHandlerKey(_ctx.mouseMoveEventName)]: _cache[0] || (_cache[0] = (...args) => _ctx.hoverItem && _ctx.hoverItem(...args)) }, {
		onMousedown: _cache[1] || (_cache[1] = (...args) => _ctx.handleMousedown && _ctx.handleMousedown(...args)),
		onClick: _cache[2] || (_cache[2] = withModifiers((...args) => _ctx.selectOptionClick && _ctx.selectOptionClick(...args), ["stop"]))
	}), [renderSlot(_ctx.$slots, "default", {}, () => [createBaseVNode("span", null, toDisplayString(_ctx.currentLabel), 1)])], 16, _hoisted_1$13)), [[vShow, _ctx.visible]]);
}
var option_default = /*#__PURE__*/ _plugin_vue_export_helper_default$1(option_vue_vue_type_script_lang_default, [["render", _sfc_render$4]]);
// node_modules/element-plus/es/constants/event.mjs
var UPDATE_MODEL_EVENT = "update:modelValue";
var CHANGE_EVENT = "change";
var INPUT_EVENT = "input";
// node_modules/@element-plus/icons-vue/dist/index.js
/*! Element Plus Icons Vue v2.3.2 */
var arrow_down_default = /* @__PURE__ */ defineComponent({
	name: "ArrowDown",
	__name: "arrow-down",
	setup(__props) {
		return (_ctx, _cache) => (openBlock(), createElementBlock("svg", {
			xmlns: "http://www.w3.org/2000/svg",
			viewBox: "0 0 1024 1024"
		}, [createBaseVNode("path", {
			fill: "currentColor",
			d: "M831.872 340.864 512 652.672 192.128 340.864a30.59 30.59 0 0 0-42.752 0 29.12 29.12 0 0 0 0 41.6L489.664 714.24a32 32 0 0 0 44.672 0l340.288-331.712a29.12 29.12 0 0 0 0-41.728 30.59 30.59 0 0 0-42.752 0z"
		})]));
	}
});
var arrow_left_default = /* @__PURE__ */ defineComponent({
	name: "ArrowLeft",
	__name: "arrow-left",
	setup(__props) {
		return (_ctx, _cache) => (openBlock(), createElementBlock("svg", {
			xmlns: "http://www.w3.org/2000/svg",
			viewBox: "0 0 1024 1024"
		}, [createBaseVNode("path", {
			fill: "currentColor",
			d: "M609.408 149.376 277.76 489.6a32 32 0 0 0 0 44.672l331.648 340.352a29.12 29.12 0 0 0 41.728 0 30.59 30.59 0 0 0 0-42.752L339.264 511.936l311.872-319.872a30.59 30.59 0 0 0 0-42.688 29.12 29.12 0 0 0-41.728 0"
		})]));
	}
});
var arrow_right_default = /* @__PURE__ */ defineComponent({
	name: "ArrowRight",
	__name: "arrow-right",
	setup(__props) {
		return (_ctx, _cache) => (openBlock(), createElementBlock("svg", {
			xmlns: "http://www.w3.org/2000/svg",
			viewBox: "0 0 1024 1024"
		}, [createBaseVNode("path", {
			fill: "currentColor",
			d: "M340.864 149.312a30.59 30.59 0 0 0 0 42.752L652.736 512 340.864 831.872a30.59 30.59 0 0 0 0 42.752 29.12 29.12 0 0 0 41.728 0L714.24 534.336a32 32 0 0 0 0-44.672L382.592 149.376a29.12 29.12 0 0 0-41.728 0z"
		})]));
	}
});
var box_default = /* @__PURE__ */ defineComponent({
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
});
var check_default = /* @__PURE__ */ defineComponent({
	name: "Check",
	__name: "check",
	setup(__props) {
		return (_ctx, _cache) => (openBlock(), createElementBlock("svg", {
			xmlns: "http://www.w3.org/2000/svg",
			viewBox: "0 0 1024 1024"
		}, [createBaseVNode("path", {
			fill: "currentColor",
			d: "M406.656 706.944 195.84 496.256a32 32 0 1 0-45.248 45.248l256 256 512-512a32 32 0 0 0-45.248-45.248L406.592 706.944z"
		})]));
	}
});
var circle_check_default = /* @__PURE__ */ defineComponent({
	name: "CircleCheck",
	__name: "circle-check",
	setup(__props) {
		return (_ctx, _cache) => (openBlock(), createElementBlock("svg", {
			xmlns: "http://www.w3.org/2000/svg",
			viewBox: "0 0 1024 1024"
		}, [createBaseVNode("path", {
			fill: "currentColor",
			d: "M512 896a384 384 0 1 0 0-768 384 384 0 0 0 0 768m0 64a448 448 0 1 1 0-896 448 448 0 0 1 0 896"
		}), createBaseVNode("path", {
			fill: "currentColor",
			d: "M745.344 361.344a32 32 0 0 1 45.312 45.312l-288 288a32 32 0 0 1-45.312 0l-160-160a32 32 0 1 1 45.312-45.312L480 626.752z"
		})]));
	}
});
var circle_close_default = /* @__PURE__ */ defineComponent({
	name: "CircleClose",
	__name: "circle-close",
	setup(__props) {
		return (_ctx, _cache) => (openBlock(), createElementBlock("svg", {
			xmlns: "http://www.w3.org/2000/svg",
			viewBox: "0 0 1024 1024"
		}, [createBaseVNode("path", {
			fill: "currentColor",
			d: "m466.752 512-90.496-90.496a32 32 0 0 1 45.248-45.248L512 466.752l90.496-90.496a32 32 0 1 1 45.248 45.248L557.248 512l90.496 90.496a32 32 0 1 1-45.248 45.248L512 557.248l-90.496 90.496a32 32 0 0 1-45.248-45.248z"
		}), createBaseVNode("path", {
			fill: "currentColor",
			d: "M512 896a384 384 0 1 0 0-768 384 384 0 0 0 0 768m0 64a448 448 0 1 1 0-896 448 448 0 0 1 0 896"
		})]));
	}
});
var clock_default = /* @__PURE__ */ defineComponent({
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
});
var close_default = /* @__PURE__ */ defineComponent({
	name: "Close",
	__name: "close",
	setup(__props) {
		return (_ctx, _cache) => (openBlock(), createElementBlock("svg", {
			xmlns: "http://www.w3.org/2000/svg",
			viewBox: "0 0 1024 1024"
		}, [createBaseVNode("path", {
			fill: "currentColor",
			d: "M764.288 214.592 512 466.88 259.712 214.592a31.936 31.936 0 0 0-45.12 45.12L466.752 512 214.528 764.224a31.936 31.936 0 1 0 45.12 45.184L512 557.184l252.288 252.288a31.936 31.936 0 0 0 45.12-45.12L557.12 512.064l252.288-252.352a31.936 31.936 0 1 0-45.12-45.184z"
		})]));
	}
});
var connection_default = /* @__PURE__ */ defineComponent({
	name: "Connection",
	__name: "connection",
	setup(__props) {
		return (_ctx, _cache) => (openBlock(), createElementBlock("svg", {
			xmlns: "http://www.w3.org/2000/svg",
			viewBox: "0 0 1024 1024"
		}, [createBaseVNode("path", {
			fill: "currentColor",
			d: "M640 384v64H448a128 128 0 0 0-128 128v128a128 128 0 0 0 128 128h320a128 128 0 0 0 128-128V576a128 128 0 0 0-64-110.848V394.88c74.56 26.368 128 97.472 128 181.056v128a192 192 0 0 1-192 192H448a192 192 0 0 1-192-192V576a192 192 0 0 1 192-192z"
		}), createBaseVNode("path", {
			fill: "currentColor",
			d: "M384 640v-64h192a128 128 0 0 0 128-128V320a128 128 0 0 0-128-128H256a128 128 0 0 0-128 128v128a128 128 0 0 0 64 110.848v70.272A192.06 192.06 0 0 1 64 448V320a192 192 0 0 1 192-192h320a192 192 0 0 1 192 192v128a192 192 0 0 1-192 192z"
		})]));
	}
});
var d_arrow_left_default = /* @__PURE__ */ defineComponent({
	name: "DArrowLeft",
	__name: "d-arrow-left",
	setup(__props) {
		return (_ctx, _cache) => (openBlock(), createElementBlock("svg", {
			xmlns: "http://www.w3.org/2000/svg",
			viewBox: "0 0 1024 1024"
		}, [createBaseVNode("path", {
			fill: "currentColor",
			d: "M529.408 149.376a29.12 29.12 0 0 1 41.728 0 30.59 30.59 0 0 1 0 42.688L259.264 511.936l311.872 319.936a30.59 30.59 0 0 1-.512 43.264 29.12 29.12 0 0 1-41.216-.512L197.76 534.272a32 32 0 0 1 0-44.672zm256 0a29.12 29.12 0 0 1 41.728 0 30.59 30.59 0 0 1 0 42.688L515.264 511.936l311.872 319.936a30.59 30.59 0 0 1-.512 43.264 29.12 29.12 0 0 1-41.216-.512L453.76 534.272a32 32 0 0 1 0-44.672z"
		})]));
	}
});
var d_arrow_right_default = /* @__PURE__ */ defineComponent({
	name: "DArrowRight",
	__name: "d-arrow-right",
	setup(__props) {
		return (_ctx, _cache) => (openBlock(), createElementBlock("svg", {
			xmlns: "http://www.w3.org/2000/svg",
			viewBox: "0 0 1024 1024"
		}, [createBaseVNode("path", {
			fill: "currentColor",
			d: "M452.864 149.312a29.12 29.12 0 0 1 41.728.064L826.24 489.664a32 32 0 0 1 0 44.672L494.592 874.624a29.12 29.12 0 0 1-41.728 0 30.59 30.59 0 0 1 0-42.752L764.736 512 452.864 192a30.59 30.59 0 0 1 0-42.688m-256 0a29.12 29.12 0 0 1 41.728.064L570.24 489.664a32 32 0 0 1 0 44.672L238.592 874.624a29.12 29.12 0 0 1-41.728 0 30.59 30.59 0 0 1 0-42.752L508.736 512 196.864 192a30.59 30.59 0 0 1 0-42.688"
		})]));
	}
});
var data_line_default = /* @__PURE__ */ defineComponent({
	name: "DataLine",
	__name: "data-line",
	setup(__props) {
		return (_ctx, _cache) => (openBlock(), createElementBlock("svg", {
			xmlns: "http://www.w3.org/2000/svg",
			viewBox: "0 0 1024 1024"
		}, [createBaseVNode("path", {
			fill: "currentColor",
			d: "M359.168 768H160a32 32 0 0 1-32-32V192H64a32 32 0 0 1 0-64h896a32 32 0 1 1 0 64h-64v544a32 32 0 0 1-32 32H665.216l110.848 192h-73.856L591.36 768H433.024L322.176 960H248.32zM832 192H192v512h640zM342.656 534.656a32 32 0 1 1-45.312-45.312L444.992 341.76l125.44 94.08L679.04 300.032a32 32 0 1 1 49.92 39.936L581.632 524.224 451.008 426.24 342.656 534.592z"
		})]));
	}
});
var delete_default = /* @__PURE__ */ defineComponent({
	name: "Delete",
	__name: "delete",
	setup(__props) {
		return (_ctx, _cache) => (openBlock(), createElementBlock("svg", {
			xmlns: "http://www.w3.org/2000/svg",
			viewBox: "0 0 1024 1024"
		}, [createBaseVNode("path", {
			fill: "currentColor",
			d: "M160 256H96a32 32 0 0 1 0-64h256V95.936a32 32 0 0 1 32-32h256a32 32 0 0 1 32 32V192h256a32 32 0 1 1 0 64h-64v672a32 32 0 0 1-32 32H192a32 32 0 0 1-32-32zm448-64v-64H416v64zM224 896h576V256H224zm192-128a32 32 0 0 1-32-32V416a32 32 0 0 1 64 0v320a32 32 0 0 1-32 32m192 0a32 32 0 0 1-32-32V416a32 32 0 0 1 64 0v320a32 32 0 0 1-32 32"
		})]));
	}
});
var document_default = /* @__PURE__ */ defineComponent({
	name: "Document",
	__name: "document",
	setup(__props) {
		return (_ctx, _cache) => (openBlock(), createElementBlock("svg", {
			xmlns: "http://www.w3.org/2000/svg",
			viewBox: "0 0 1024 1024"
		}, [createBaseVNode("path", {
			fill: "currentColor",
			d: "M832 384H576V128H192v768h640zm-26.496-64L640 154.496V320zM160 64h480l256 256v608a32 32 0 0 1-32 32H160a32 32 0 0 1-32-32V96a32 32 0 0 1 32-32m160 448h384v64H320zm0-192h160v64H320zm0 384h384v64H320z"
		})]));
	}
});
var download_default = /* @__PURE__ */ defineComponent({
	name: "Download",
	__name: "download",
	setup(__props) {
		return (_ctx, _cache) => (openBlock(), createElementBlock("svg", {
			xmlns: "http://www.w3.org/2000/svg",
			viewBox: "0 0 1024 1024"
		}, [createBaseVNode("path", {
			fill: "currentColor",
			d: "M160 832h704a32 32 0 1 1 0 64H160a32 32 0 1 1 0-64m384-253.696 236.288-236.352 45.248 45.248L508.8 704 192 387.2l45.248-45.248L480 584.704V128h64z"
		})]));
	}
});
var edit_pen_default = /* @__PURE__ */ defineComponent({
	name: "EditPen",
	__name: "edit-pen",
	setup(__props) {
		return (_ctx, _cache) => (openBlock(), createElementBlock("svg", {
			xmlns: "http://www.w3.org/2000/svg",
			viewBox: "0 0 1024 1024"
		}, [createBaseVNode("path", {
			fill: "currentColor",
			d: "m199.04 672.64 193.984 112 224-387.968-193.92-112-224 388.032zm-23.872 60.16 32.896 148.288 144.896-45.696zM455.04 229.248l193.92 112 56.704-98.112-193.984-112zM104.32 708.8l384-665.024 304.768 175.936L409.152 884.8h.064l-248.448 78.336zm384 254.272v-64h448v64z"
		})]));
	}
});
var folder_opened_default = /* @__PURE__ */ defineComponent({
	name: "FolderOpened",
	__name: "folder-opened",
	setup(__props) {
		return (_ctx, _cache) => (openBlock(), createElementBlock("svg", {
			xmlns: "http://www.w3.org/2000/svg",
			viewBox: "0 0 1024 1024"
		}, [createBaseVNode("path", {
			fill: "currentColor",
			d: "M878.08 448H241.92l-96 384h636.16zM832 384v-64H485.76L357.504 192H128v448l57.92-231.744A32 32 0 0 1 216.96 384zm-24.96 512H96a32 32 0 0 1-32-32V160a32 32 0 0 1 32-32h287.872l128.384 128H864a32 32 0 0 1 32 32v96h23.04a32 32 0 0 1 31.04 39.744l-112 448A32 32 0 0 1 807.04 896"
		})]));
	}
});
var grid_default = /* @__PURE__ */ defineComponent({
	name: "Grid",
	__name: "grid",
	setup(__props) {
		return (_ctx, _cache) => (openBlock(), createElementBlock("svg", {
			xmlns: "http://www.w3.org/2000/svg",
			viewBox: "0 0 1024 1024"
		}, [createBaseVNode("path", {
			fill: "currentColor",
			d: "M640 384v256H384V384zm64 0h192v256H704zm-64 512H384V704h256zm64 0V704h192v192zm-64-768v192H384V128zm64 0h192v192H704zM320 384v256H128V384zm0 512H128V704h192zm0-768v192H128V128z"
		})]));
	}
});
var hide_default = /* @__PURE__ */ defineComponent({
	name: "Hide",
	__name: "hide",
	setup(__props) {
		return (_ctx, _cache) => (openBlock(), createElementBlock("svg", {
			xmlns: "http://www.w3.org/2000/svg",
			viewBox: "0 0 1024 1024"
		}, [createBaseVNode("path", {
			fill: "currentColor",
			d: "M876.8 156.8c0-9.6-3.2-16-9.6-22.4s-12.8-9.6-22.4-9.6-16 3.2-22.4 9.6L736 220.8c-64-32-137.6-51.2-224-60.8-160 16-288 73.6-377.6 176S0 496 0 512s48 73.6 134.4 176c22.4 25.6 44.8 48 73.6 67.2l-86.4 89.6c-6.4 6.4-9.6 12.8-9.6 22.4s3.2 16 9.6 22.4 12.8 9.6 22.4 9.6 16-3.2 22.4-9.6l704-710.4c3.2-6.4 6.4-12.8 6.4-22.4m-646.4 528Q115.2 579.2 76.8 512q43.2-72 153.6-172.8C304 272 400 230.4 512 224c64 3.2 124.8 19.2 176 44.8l-54.4 54.4C598.4 300.8 560 288 512 288c-64 0-115.2 22.4-160 64s-64 96-64 160c0 48 12.8 89.6 35.2 124.8L256 707.2c-9.6-6.4-19.2-16-25.6-22.4m140.8-96Q352 555.2 352 512c0-44.8 16-83.2 48-112s67.2-48 112-48c28.8 0 54.4 6.4 73.6 19.2zM889.599 336c-12.8-16-28.8-28.8-41.6-41.6l-48 48c73.6 67.2 124.8 124.8 150.4 169.6q-43.2 72-153.6 172.8c-73.6 67.2-172.8 108.8-284.8 115.2-51.2-3.2-99.2-12.8-140.8-28.8l-48 48c57.6 22.4 118.4 38.4 188.8 44.8 160-16 288-73.6 377.6-176S1024 528 1024 512s-48.001-73.6-134.401-176"
		}), createBaseVNode("path", {
			fill: "currentColor",
			d: "M511.998 672c-12.8 0-25.6-3.2-38.4-6.4l-51.2 51.2c28.8 12.8 57.6 19.2 89.6 19.2 64 0 115.2-22.4 160-64 41.6-41.6 64-96 64-160 0-32-6.4-64-19.2-89.6l-51.2 51.2c3.2 12.8 6.4 25.6 6.4 38.4 0 44.8-16 83.2-48 112s-67.2 48-112 48"
		})]));
	}
});
var link_default = /* @__PURE__ */ defineComponent({
	name: "Link",
	__name: "link",
	setup(__props) {
		return (_ctx, _cache) => (openBlock(), createElementBlock("svg", {
			xmlns: "http://www.w3.org/2000/svg",
			viewBox: "0 0 1024 1024"
		}, [createBaseVNode("path", {
			fill: "currentColor",
			d: "M715.648 625.152 670.4 579.904l90.496-90.56c75.008-74.944 85.12-186.368 22.656-248.896-62.528-62.464-173.952-52.352-248.96 22.656L444.16 353.6l-45.248-45.248 90.496-90.496c100.032-99.968 251.968-110.08 339.456-22.656 87.488 87.488 77.312 239.424-22.656 339.456l-90.496 90.496zm-90.496 90.496-90.496 90.496C434.624 906.112 282.688 916.224 195.2 828.8c-87.488-87.488-77.312-239.424 22.656-339.456l90.496-90.496 45.248 45.248-90.496 90.56c-75.008 74.944-85.12 186.368-22.656 248.896 62.528 62.464 173.952 52.352 248.96-22.656l90.496-90.496zm0-362.048 45.248 45.248L398.848 670.4 353.6 625.152z"
		})]));
	}
});
var loading_default = /* @__PURE__ */ defineComponent({
	name: "Loading",
	__name: "loading",
	setup(__props) {
		return (_ctx, _cache) => (openBlock(), createElementBlock("svg", {
			xmlns: "http://www.w3.org/2000/svg",
			viewBox: "0 0 1024 1024"
		}, [createBaseVNode("path", {
			fill: "currentColor",
			d: "M512 64a32 32 0 0 1 32 32v192a32 32 0 0 1-64 0V96a32 32 0 0 1 32-32m0 640a32 32 0 0 1 32 32v192a32 32 0 1 1-64 0V736a32 32 0 0 1 32-32m448-192a32 32 0 0 1-32 32H736a32 32 0 1 1 0-64h192a32 32 0 0 1 32 32m-640 0a32 32 0 0 1-32 32H96a32 32 0 0 1 0-64h192a32 32 0 0 1 32 32M195.2 195.2a32 32 0 0 1 45.248 0L376.32 331.008a32 32 0 0 1-45.248 45.248L195.2 240.448a32 32 0 0 1 0-45.248m452.544 452.544a32 32 0 0 1 45.248 0L828.8 783.552a32 32 0 0 1-45.248 45.248L647.744 692.992a32 32 0 0 1 0-45.248M828.8 195.264a32 32 0 0 1 0 45.184L692.992 376.32a32 32 0 0 1-45.248-45.248l135.808-135.808a32 32 0 0 1 45.248 0m-452.544 452.48a32 32 0 0 1 0 45.248L240.448 828.8a32 32 0 0 1-45.248-45.248l135.808-135.808a32 32 0 0 1 45.248 0"
		})]));
	}
});
var monitor_default = /* @__PURE__ */ defineComponent({
	name: "Monitor",
	__name: "monitor",
	setup(__props) {
		return (_ctx, _cache) => (openBlock(), createElementBlock("svg", {
			xmlns: "http://www.w3.org/2000/svg",
			viewBox: "0 0 1024 1024"
		}, [createBaseVNode("path", {
			fill: "currentColor",
			d: "M544 768v128h192a32 32 0 1 1 0 64H288a32 32 0 1 1 0-64h192V768H192A128 128 0 0 1 64 640V256a128 128 0 0 1 128-128h640a128 128 0 0 1 128 128v384a128 128 0 0 1-128 128zM192 192a64 64 0 0 0-64 64v384a64 64 0 0 0 64 64h640a64 64 0 0 0 64-64V256a64 64 0 0 0-64-64z"
		})]));
	}
});
var more_filled_default = /* @__PURE__ */ defineComponent({
	name: "MoreFilled",
	__name: "more-filled",
	setup(__props) {
		return (_ctx, _cache) => (openBlock(), createElementBlock("svg", {
			xmlns: "http://www.w3.org/2000/svg",
			viewBox: "0 0 1024 1024"
		}, [createBaseVNode("path", {
			fill: "currentColor",
			d: "M176 416a112 112 0 1 1 0 224 112 112 0 0 1 0-224m336 0a112 112 0 1 1 0 224 112 112 0 0 1 0-224m336 0a112 112 0 1 1 0 224 112 112 0 0 1 0-224"
		})]));
	}
});
var odometer_default = /* @__PURE__ */ defineComponent({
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
});
var plus_default = /* @__PURE__ */ defineComponent({
	name: "Plus",
	__name: "plus",
	setup(__props) {
		return (_ctx, _cache) => (openBlock(), createElementBlock("svg", {
			xmlns: "http://www.w3.org/2000/svg",
			viewBox: "0 0 1024 1024"
		}, [createBaseVNode("path", {
			fill: "currentColor",
			d: "M480 480V128a32 32 0 0 1 64 0v352h352a32 32 0 1 1 0 64H544v352a32 32 0 1 1-64 0V544H128a32 32 0 0 1 0-64z"
		})]));
	}
});
var refresh_right_default = /* @__PURE__ */ defineComponent({
	name: "RefreshRight",
	__name: "refresh-right",
	setup(__props) {
		return (_ctx, _cache) => (openBlock(), createElementBlock("svg", {
			xmlns: "http://www.w3.org/2000/svg",
			viewBox: "0 0 1024 1024"
		}, [createBaseVNode("path", {
			fill: "currentColor",
			d: "M784.512 230.272v-50.56a32 32 0 1 1 64 0v149.056a32 32 0 0 1-32 32H667.52a32 32 0 1 1 0-64h92.992A320 320 0 1 0 524.8 833.152a320 320 0 0 0 320-320h64a384 384 0 0 1-384 384 384 384 0 0 1-384-384 384 384 0 0 1 643.712-282.88"
		})]));
	}
});
var search_default = /* @__PURE__ */ defineComponent({
	name: "Search",
	__name: "search",
	setup(__props) {
		return (_ctx, _cache) => (openBlock(), createElementBlock("svg", {
			xmlns: "http://www.w3.org/2000/svg",
			viewBox: "0 0 1024 1024"
		}, [createBaseVNode("path", {
			fill: "currentColor",
			d: "m795.904 750.72 124.992 124.928a32 32 0 0 1-45.248 45.248L750.656 795.904a416 416 0 1 1 45.248-45.248zM480 832a352 352 0 1 0 0-704 352 352 0 0 0 0 704"
		})]));
	}
});
var setting_default = /* @__PURE__ */ defineComponent({
	name: "Setting",
	__name: "setting",
	setup(__props) {
		return (_ctx, _cache) => (openBlock(), createElementBlock("svg", {
			xmlns: "http://www.w3.org/2000/svg",
			viewBox: "0 0 1024 1024"
		}, [createBaseVNode("path", {
			fill: "currentColor",
			d: "M600.704 64a32 32 0 0 1 30.464 22.208l35.2 109.376c14.784 7.232 28.928 15.36 42.432 24.512l112.384-24.192a32 32 0 0 1 34.432 15.36L944.32 364.8a32 32 0 0 1-4.032 37.504l-77.12 85.12a357 357 0 0 1 0 49.024l77.12 85.248a32 32 0 0 1 4.032 37.504l-88.704 153.6a32 32 0 0 1-34.432 15.296L708.8 803.904c-13.44 9.088-27.648 17.28-42.368 24.512l-35.264 109.376A32 32 0 0 1 600.704 960H423.296a32 32 0 0 1-30.464-22.208L357.696 828.48a352 352 0 0 1-42.56-24.64l-112.32 24.256a32 32 0 0 1-34.432-15.36L79.68 659.2a32 32 0 0 1 4.032-37.504l77.12-85.248a357 357 0 0 1 0-48.896l-77.12-85.248A32 32 0 0 1 79.68 364.8l88.704-153.6a32 32 0 0 1 34.432-15.296l112.32 24.256c13.568-9.152 27.776-17.408 42.56-24.64l35.2-109.312A32 32 0 0 1 423.232 64H600.64zm-23.424 64H446.72l-36.352 113.088-24.512 11.968a294 294 0 0 0-34.816 20.096l-22.656 15.36-116.224-25.088-65.28 113.152 79.68 88.192-1.92 27.136a293 293 0 0 0 0 40.192l1.92 27.136-79.808 88.192 65.344 113.152 116.224-25.024 22.656 15.296a294 294 0 0 0 34.816 20.096l24.512 11.968L446.72 896h130.688l36.48-113.152 24.448-11.904a288 288 0 0 0 34.752-20.096l22.592-15.296 116.288 25.024 65.28-113.152-79.744-88.192 1.92-27.136a293 293 0 0 0 0-40.256l-1.92-27.136 79.808-88.128-65.344-113.152-116.288 24.96-22.592-15.232a288 288 0 0 0-34.752-20.096l-24.448-11.904L577.344 128zM512 320a192 192 0 1 1 0 384 192 192 0 0 1 0-384m0 64a128 128 0 1 0 0 256 128 128 0 0 0 0-256"
		})]));
	}
});
var switch_button_default = /* @__PURE__ */ defineComponent({
	name: "SwitchButton",
	__name: "switch-button",
	setup(__props) {
		return (_ctx, _cache) => (openBlock(), createElementBlock("svg", {
			xmlns: "http://www.w3.org/2000/svg",
			viewBox: "0 0 1024 1024"
		}, [createBaseVNode("path", {
			fill: "currentColor",
			d: "M352 159.872V230.4a352 352 0 1 0 320 0v-70.528A416.128 416.128 0 0 1 512 960a416 416 0 0 1-160-800.128"
		}), createBaseVNode("path", {
			fill: "currentColor",
			d: "M512 64q32 0 32 32v320q0 32-32 32t-32-32V96q0-32 32-32"
		})]));
	}
});
var tools_default = /* @__PURE__ */ defineComponent({
	name: "Tools",
	__name: "tools",
	setup(__props) {
		return (_ctx, _cache) => (openBlock(), createElementBlock("svg", {
			xmlns: "http://www.w3.org/2000/svg",
			viewBox: "0 0 1024 1024"
		}, [createBaseVNode("path", {
			fill: "currentColor",
			d: "M764.416 254.72a351.7 351.7 0 0 1 86.336 149.184H960v192.064H850.752a351.7 351.7 0 0 1-86.336 149.312l54.72 94.72-166.272 96-54.592-94.72a352.64 352.64 0 0 1-172.48 0L371.136 936l-166.272-96 54.72-94.72a351.7 351.7 0 0 1-86.336-149.312H64v-192h109.248a351.7 351.7 0 0 1 86.336-149.312L204.8 160l166.208-96h.192l54.656 94.592a352.64 352.64 0 0 1 172.48 0L652.8 64h.128L819.2 160l-54.72 94.72zM704 499.968a192 192 0 1 0-384 0 192 192 0 0 0 384 0"
		})]));
	}
});
var video_pause_default = /* @__PURE__ */ defineComponent({
	name: "VideoPause",
	__name: "video-pause",
	setup(__props) {
		return (_ctx, _cache) => (openBlock(), createElementBlock("svg", {
			xmlns: "http://www.w3.org/2000/svg",
			viewBox: "0 0 1024 1024"
		}, [createBaseVNode("path", {
			fill: "currentColor",
			d: "M512 64a448 448 0 1 1 0 896 448 448 0 0 1 0-896m0 832a384 384 0 0 0 0-768 384 384 0 0 0 0 768m-96-544q32 0 32 32v256q0 32-32 32t-32-32V384q0-32 32-32m192 0q32 0 32 32v256q0 32-32 32t-32-32V384q0-32 32-32"
		})]));
	}
});
var video_play_default = /* @__PURE__ */ defineComponent({
	name: "VideoPlay",
	__name: "video-play",
	setup(__props) {
		return (_ctx, _cache) => (openBlock(), createElementBlock("svg", {
			xmlns: "http://www.w3.org/2000/svg",
			viewBox: "0 0 1024 1024"
		}, [createBaseVNode("path", {
			fill: "currentColor",
			d: "M512 64a448 448 0 1 1 0 896 448 448 0 0 1 0-896m0 832a384 384 0 0 0 0-768 384 384 0 0 0 0 768m-48-247.616L668.608 512 464 375.616zm10.624-342.656 249.472 166.336a48 48 0 0 1 0 79.872L474.624 718.272A48 48 0 0 1 400 678.336V345.6a48 48 0 0 1 74.624-39.936z"
		})]));
	}
});
var view_default = /* @__PURE__ */ defineComponent({
	name: "View",
	__name: "view",
	setup(__props) {
		return (_ctx, _cache) => (openBlock(), createElementBlock("svg", {
			xmlns: "http://www.w3.org/2000/svg",
			viewBox: "0 0 1024 1024"
		}, [createBaseVNode("path", {
			fill: "currentColor",
			d: "M512 160c320 0 512 352 512 352S832 864 512 864 0 512 0 512s192-352 512-352m0 64c-225.28 0-384.128 208.064-436.8 288 52.608 79.872 211.456 288 436.8 288 225.28 0 384.128-208.064 436.8-288-52.608-79.872-211.456-288-436.8-288m0 64a224 224 0 1 1 0 448 224 224 0 0 1 0-448m0 64a160.19 160.19 0 0 0-160 160c0 88.192 71.744 160 160 160s160-71.808 160-160-71.744-160-160-160"
		})]));
	}
});
// node_modules/element-plus/es/utils/vue/icon.mjs
var iconPropType = definePropType([
	String,
	Object,
	Function
]);
var CloseComponents = { Close: close_default };
var ValidateComponentsMap = {
	validating: loading_default,
	success: circle_check_default,
	error: circle_close_default
};
// node_modules/element-plus/es/constants/size.mjs
var componentSizes = [
	"",
	"default",
	"small",
	"large"
];
// node_modules/element-plus/es/hooks/use-size/index.mjs
var useSizeProp = buildProp({
	type: String,
	values: componentSizes,
	required: false
});
var SIZE_INJECTION_KEY = Symbol("size");
var useGlobalSize = () => {
	const injectedSize = inject(SIZE_INJECTION_KEY, {});
	return computed(() => {
		return unref(injectedSize.size) || "";
	});
};
// node_modules/element-plus/es/hooks/use-empty-values/index.mjs
var emptyValuesContextKey = Symbol("emptyValuesContextKey");
var SCOPE$1 = "use-empty-values";
var DEFAULT_EMPTY_VALUES = [
	"",
	void 0,
	null
];
/**
* @deprecated Removed after 3.0.0, Use `UseEmptyValuesProps` instead.
*/
var useEmptyValuesProps = buildProps({
	/**
	* @description empty values supported by the component
	*/
	emptyValues: Array,
	/**
	* @description return value when cleared, if you want to set `undefined`, use `() => undefined`
	*/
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
			if (isArray$1(val)) return val.every((item) => !item);
			return !val;
		}
	}
});
var useEmptyValues = (props, defaultValue) => {
	const config = getCurrentInstance() ? inject(emptyValuesContextKey, /* @__PURE__ */ ref({})) : /* @__PURE__ */ ref({});
	const emptyValues = computed(() => props.emptyValues || config.value.emptyValues || DEFAULT_EMPTY_VALUES);
	const valueOnClear = computed(() => {
		if (isFunction$1(props.valueOnClear)) return props.valueOnClear();
		else if (props.valueOnClear !== void 0) return props.valueOnClear;
		else if (isFunction$1(config.value.valueOnClear)) return config.value.valueOnClear();
		else if (config.value.valueOnClear !== void 0) return config.value.valueOnClear;
		return defaultValue !== void 0 ? defaultValue : void 0;
	});
	const isEmptyValue = (value) => {
		let result = true;
		if (isArray$1(value)) result = emptyValues.value.some((emptyValue) => {
			return isEqual(value, emptyValue);
		});
		else result = emptyValues.value.includes(value);
		return result;
	};
	if (!isEmptyValue(valueOnClear.value)) debugWarn(SCOPE$1, "value-on-clear should be a value of empty-values");
	return {
		emptyValues,
		valueOnClear,
		isEmptyValue
	};
};
// node_modules/element-plus/es/hooks/use-aria/index.mjs
/**
* @deprecated Removed after 3.0.0, Use `AriaProps` instead.
*/
var ariaProps = buildProps({
	/**
	* @description native `aria-label` attribute
	*/
	ariaLabel: String,
	/**
	* @description native `aria-orientation` attribute
	*/
	ariaOrientation: {
		type: String,
		values: [
			"horizontal",
			"vertical",
			"undefined"
		]
	},
	/**
	* @description native `aria-controls` attribute
	*/
	ariaControls: String
});
var useAriaProps = (arias) => {
	return pick(ariaProps, arias);
};
// node_modules/element-plus/es/hooks/use-timeout/index.mjs
function useTimeout() {
	let timeoutHandle;
	const registerTimeout = (fn, delay) => {
		cancelTimeout();
		timeoutHandle = globalThis.setTimeout(fn, delay);
	};
	const cancelTimeout = () => {
		if (timeoutHandle === void 0) return;
		globalThis.clearTimeout(timeoutHandle);
		timeoutHandle = void 0;
	};
	tryOnScopeDispose(() => cancelTimeout());
	return {
		registerTimeout,
		cancelTimeout
	};
}
// node_modules/element-plus/es/hooks/use-delayed-toggle/index.mjs
/**
* @deprecated Removed after 3.0.0, Use `UseDelayedToggleProps` instead.
*/
var useDelayedToggleProps = buildProps({
	/**
	* @description delay of appearance, in millisecond, not valid in controlled mode
	*/
	showAfter: {
		type: Number,
		default: 0
	},
	/**
	* @description delay of disappear, in millisecond, not valid in controlled mode
	*/
	hideAfter: {
		type: Number,
		default: 200
	},
	/**
	* @description disappear automatically, in millisecond, not valid in controlled mode
	*/
	autoClose: {
		type: Number,
		default: 0
	}
});
var useDelayedTogglePropsDefaults = {
	showAfter: 0,
	hideAfter: 200,
	autoClose: 0
};
var useDelayedToggle = ({ showAfter, hideAfter, autoClose, open, close }) => {
	const { registerTimeout } = useTimeout();
	const { registerTimeout: registerTimeoutForAutoClose, cancelTimeout: cancelTimeoutForAutoClose } = useTimeout();
	const onOpen = (event, delay = unref(showAfter)) => {
		registerTimeout(() => {
			open(event);
			const _autoClose = unref(autoClose);
			if (isNumber(_autoClose) && _autoClose > 0) registerTimeoutForAutoClose(() => {
				close(event);
			}, _autoClose);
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
// node_modules/element-plus/es/components/popper/src/arrow.mjs
/**
* @deprecated Removed after 3.0.0, Use `PopperArrowProps` instead.
*/
var popperArrowProps = buildProps({ arrowOffset: {
	type: Number,
	default: 5
} });
var popperArrowPropsDefaults = { arrowOffset: 5 }, 
// node_modules/@popperjs/core/dist/index.mjs
W = "bottom", T = "right", P = "left", me = "auto", Q = [
	"top",
	W,
	T,
	P
], Y = "start", Ye = "clippingParents", je = "viewport", ee = "popper", Ge = "reference", De = Q.reduce(function(e, t) {
	return e.concat([t + "-" + Y, t + "-end"]);
}, []), Ee = [].concat(Q, [me]).reduce(function(e, t) {
	return e.concat([
		t,
		t + "-" + Y,
		t + "-end"
	]);
}, []), it = [
	"beforeRead",
	"read",
	"afterRead",
	"beforeMain",
	"main",
	"afterMain",
	"beforeWrite",
	"write",
	"afterWrite"
];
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
	return e instanceof B(e).Element || e instanceof Element;
}
function R(e) {
	return e instanceof B(e).HTMLElement || e instanceof HTMLElement;
}
function Ae(e) {
	if (typeof ShadowRoot == "undefined") return !1;
	return e instanceof B(e).ShadowRoot || e instanceof ShadowRoot;
}
function Tt(e) {
	var t = e.state;
	Object.keys(t.elements).forEach(function(n) {
		var r = t.styles[n] || {}, o = t.attributes[n] || {}, a = t.elements[n];
		!R(a) || !V(a) || (Object.assign(a.style, r), Object.keys(o).forEach(function(c) {
			var s = o[c];
			s === !1 ? a.removeAttribute(c) : a.setAttribute(c, s === !0 ? "" : s);
		}));
	});
}
function Bt(e) {
	var t = e.state, n = {
		popper: {
			position: t.options.strategy,
			left: "0",
			top: "0",
			margin: "0"
		},
		arrow: { position: "absolute" },
		reference: {}
	};
	return Object.assign(t.elements.popper.style, n.popper), t.styles = n, t.elements.arrow && Object.assign(t.elements.arrow.style, n.arrow), function() {
		Object.keys(t.elements).forEach(function(r) {
			var o = t.elements[r], a = t.attributes[r] || {}, s = Object.keys(t.styles.hasOwnProperty(r) ? t.styles[r] : n[r]).reduce(function(i, f) {
				return i[f] = "", i;
			}, {});
			!R(o) || !V(o) || (Object.assign(o.style, s), Object.keys(a).forEach(function(i) {
				o.removeAttribute(i);
			}));
		});
	};
}
var ke = {
	name: "applyStyles",
	enabled: !0,
	phase: "write",
	fn: Tt,
	effect: Bt,
	requires: ["computeStyles"]
};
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
	t === void 0 && (t = !1), n === void 0 && (n = !1);
	var r = e.getBoundingClientRect(), o = 1, a = 1;
	t && R(e) && (o = e.offsetWidth > 0 && te(r.width) / e.offsetWidth || 1, a = e.offsetHeight > 0 && te(r.height) / e.offsetHeight || 1);
	var s = (G(e) ? B(e) : window).visualViewport, i = !at() && n, f = (r.left + (i && s ? s.offsetLeft : 0)) / o, u = (r.top + (i && s ? s.offsetTop : 0)) / a, m = r.width / o, h = r.height / a;
	return {
		width: m,
		height: h,
		top: u,
		right: f + m,
		bottom: u + h,
		left: f,
		x: f,
		y: u
	};
}
function Pe(e) {
	var t = ne(e), n = e.offsetWidth, r = e.offsetHeight;
	return Math.abs(t.width - n) <= 1 && (n = t.width), Math.abs(t.height - r) <= 1 && (r = t.height), {
		x: e.offsetLeft,
		y: e.offsetTop,
		width: n,
		height: r
	};
}
function st(e, t) {
	var n = t.getRootNode && t.getRootNode();
	if (e.contains(t)) return !0;
	if (n && Ae(n)) {
		var r = t;
		do {
			if (r && e.isSameNode(r)) return !0;
			r = r.parentNode || r.host;
		} while (r);
	}
	return !1;
}
function I(e) {
	return B(e).getComputedStyle(e);
}
function Rt(e) {
	return [
		"table",
		"td",
		"th"
	].indexOf(V(e)) >= 0;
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
	var t = /firefox/i.test(Le());
	if (/Trident/i.test(Le()) && R(e)) {
		if (I(e).position === "fixed") return null;
	}
	var o = ye(e);
	for (Ae(o) && (o = o.host); R(o) && ["html", "body"].indexOf(V(o)) < 0;) {
		var a = I(o);
		if (a.transform !== "none" || a.perspective !== "none" || a.contain === "paint" || ["transform", "perspective"].indexOf(a.willChange) !== -1 || t && a.willChange === "filter" || t && a.filter && a.filter !== "none") return o;
		o = o.parentNode;
	}
	return null;
}
function se(e) {
	for (var t = B(e), n = ft(e); n && Rt(n) && I(n).position === "static";) n = ft(n);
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
	return {
		top: 0,
		right: 0,
		bottom: 0,
		left: 0
	};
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
	var t, n = e.state, r = e.name, o = e.options, a = n.elements.arrow, c = n.modifiersData.popperOffsets, s = C(n.placement), i = Me(s), u = ["left", "right"].indexOf(s) >= 0 ? "height" : "width";
	if (!(!a || !c)) {
		var m = Vt(o.padding, n), h = Pe(a), l = i === "y" ? "top" : P, g = i === "y" ? W : T, p = n.rects.reference[u] + n.rects.reference[i] - c[i] - n.rects.popper[u], y = c[i] - n.rects.reference[i], b = se(a), x = b ? i === "y" ? b.clientHeight || 0 : b.clientWidth || 0 : 0, O = p / 2 - y / 2, d = m[l], v = x - h[u] - m[g], w = x / 2 - h[u] / 2 + O, $ = fe(d, w, v), j = i;
		n.modifiersData[r] = (t = {}, t[j] = $, t.centerOffset = $ - w, t);
	}
}
function qt(e) {
	var t = e.state, r = e.options.element, o = r === void 0 ? "[data-popper-arrow]" : r;
	o != null && (typeof o == "string" && (o = t.elements.popper.querySelector(o), !o) || st(t.elements.popper, o) && (t.elements.arrow = o));
}
var lt = {
	name: "arrow",
	enabled: !0,
	phase: "main",
	fn: Ct,
	effect: qt,
	requires: ["popperOffsets"],
	requiresIfExists: ["preventOverflow"]
};
function re(e) {
	return e.split("-")[1];
}
var It = {
	top: "auto",
	right: "auto",
	bottom: "auto",
	left: "auto"
};
function Nt(e, t) {
	var n = e.x, r = e.y, o = t.devicePixelRatio || 1;
	return {
		x: te(n * o) / o || 0,
		y: te(r * o) / o || 0
	};
}
function dt(e) {
	var t, n = e.popper, r = e.popperRect, o = e.placement, a = e.variation, c = e.offsets, s = e.position, i = e.gpuAcceleration, f = e.adaptive, u = e.roundOffsets, m = e.isFixed, h = c.x, l = h === void 0 ? 0 : h, g = c.y, p = g === void 0 ? 0 : g, y = typeof u == "function" ? u({
		x: l,
		y: p
	}) : {
		x: l,
		y: p
	};
	l = y.x, p = y.y;
	var b = c.hasOwnProperty("x"), x = c.hasOwnProperty("y"), O = P, d = "top", v = window;
	if (f) {
		var w = se(n), $ = "clientHeight", j = "clientWidth";
		if (w === B(n) && (w = N(n), I(w).position !== "static" && s === "absolute" && ($ = "scrollHeight", j = "scrollWidth")), w = w, o === "top" || (o === "left" || o === "right") && a === "end") {
			d = W;
			var D = m && w === v && v.visualViewport ? v.visualViewport.height : w[$];
			p -= D - r.height, p *= i ? 1 : -1;
		}
		if (o === "left" || (o === "top" || o === "bottom") && a === "end") {
			O = T;
			var E = m && w === v && v.visualViewport ? v.visualViewport.width : w[j];
			l -= E - r.width, l *= i ? 1 : -1;
		}
	}
	var A = Object.assign({ position: s }, f && It), H = u === !0 ? Nt({
		x: l,
		y: p
	}, B(n)) : {
		x: l,
		y: p
	};
	if (l = H.x, p = H.y, i) {
		var k;
		return Object.assign({}, A, (k = {}, k[d] = x ? "0" : "", k[O] = b ? "0" : "", k.transform = (v.devicePixelRatio || 1) <= 1 ? "translate(" + l + "px, " + p + "px)" : "translate3d(" + l + "px, " + p + "px, 0)", k));
	}
	return Object.assign({}, A, (t = {}, t[d] = x ? p + "px" : "", t[O] = b ? l + "px" : "", t.transform = "", t));
}
function Ft(e) {
	var t = e.state, n = e.options, r = n.gpuAcceleration, o = r === void 0 ? !0 : r, a = n.adaptive, c = a === void 0 ? !0 : a, s = n.roundOffsets, i = s === void 0 ? !0 : s, f = {
		placement: C(t.placement),
		variation: re(t.placement),
		popper: t.elements.popper,
		popperRect: t.rects.popper,
		gpuAcceleration: o,
		isFixed: t.options.strategy === "fixed"
	};
	t.modifiersData.popperOffsets != null && (t.styles.popper = Object.assign({}, t.styles.popper, dt(Object.assign({}, f, {
		offsets: t.modifiersData.popperOffsets,
		position: t.options.strategy,
		adaptive: c,
		roundOffsets: i
	})))), t.modifiersData.arrow != null && (t.styles.arrow = Object.assign({}, t.styles.arrow, dt(Object.assign({}, f, {
		offsets: t.modifiersData.arrow,
		position: "absolute",
		adaptive: !1,
		roundOffsets: i
	})))), t.attributes.popper = Object.assign({}, t.attributes.popper, { "data-popper-placement": t.placement });
}
var We = {
	name: "computeStyles",
	enabled: !0,
	phase: "beforeWrite",
	fn: Ft,
	data: {}
}, ge = { passive: !0 };
function Ut(e) {
	var t = e.state, n = e.instance, r = e.options, o = r.scroll, a = o === void 0 ? !0 : o, c = r.resize, s = c === void 0 ? !0 : c, i = B(t.elements.popper), f = [].concat(t.scrollParents.reference, t.scrollParents.popper);
	return a && f.forEach(function(u) {
		u.addEventListener("scroll", n.update, ge);
	}), s && i.addEventListener("resize", n.update, ge), function() {
		a && f.forEach(function(u) {
			u.removeEventListener("scroll", n.update, ge);
		}), s && i.removeEventListener("resize", n.update, ge);
	};
}
var Te = {
	name: "eventListeners",
	enabled: !0,
	phase: "write",
	fn: function() {},
	effect: Ut,
	data: {}
}, _t = {
	left: "right",
	right: "left",
	bottom: "top",
	top: "bottom"
};
function be(e) {
	return e.replace(/left|right|bottom|top/g, function(t) {
		return _t[t];
	});
}
var zt = {
	start: "end",
	end: "start"
};
function ht(e) {
	return e.replace(/start|end/g, function(t) {
		return zt[t];
	});
}
function Be(e) {
	var t = B(e);
	return {
		scrollLeft: t.pageXOffset,
		scrollTop: t.pageYOffset
	};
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
	return {
		width: a,
		height: c,
		x: s + Re(e),
		y: i
	};
}
function Yt(e) {
	var t, n = N(e), r = Be(e), o = (t = e.ownerDocument) == null ? void 0 : t.body, a = J(n.scrollWidth, n.clientWidth, o ? o.scrollWidth : 0, o ? o.clientWidth : 0), c = J(n.scrollHeight, n.clientHeight, o ? o.scrollHeight : 0, o ? o.clientHeight : 0), s = -r.scrollLeft + Re(e), i = -r.scrollTop;
	return I(o || n).direction === "rtl" && (s += J(n.clientWidth, o ? o.clientWidth : 0) - a), {
		width: a,
		height: c,
		x: s,
		y: i
	};
}
function He(e) {
	var t = I(e), n = t.overflow, r = t.overflowX, o = t.overflowY;
	return /auto|scroll|overlay|hidden/.test(n + o + r);
}
function mt(e) {
	return [
		"html",
		"body",
		"#document"
	].indexOf(V(e)) >= 0 ? e.ownerDocument.body : R(e) && He(e) ? e : mt(ye(e));
}
function ce(e, t) {
	var n;
	t === void 0 && (t = []);
	var r = mt(e), o = r === ((n = e.ownerDocument) == null ? void 0 : n.body), a = B(r), c = o ? [a].concat(a.visualViewport || [], He(r) ? r : []) : r, s = t.concat(c);
	return o ? s : s.concat(ce(ye(c)));
}
function Se(e) {
	return Object.assign({}, e, {
		left: e.x,
		top: e.y,
		right: e.x + e.width,
		bottom: e.y + e.height
	});
}
function Gt(e, t) {
	var n = ne(e, !1, t === "fixed");
	return n.top = n.top + e.clientTop, n.left = n.left + e.clientLeft, n.bottom = n.top + e.clientHeight, n.right = n.left + e.clientWidth, n.width = e.clientWidth, n.height = e.clientHeight, n.x = n.left, n.y = n.top, n;
}
function vt(e, t, n) {
	return t === "viewport" ? Se(Xt(e, n)) : G(t) ? Gt(t, n) : Se(Yt(N(e)));
}
function Jt(e) {
	var t = ce(ye(e)), r = ["absolute", "fixed"].indexOf(I(e).position) >= 0 && R(e) ? se(e) : e;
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
		case "top":
			i = {
				x: c,
				y: t.y - n.height
			};
			break;
		case W:
			i = {
				x: c,
				y: t.y + t.height
			};
			break;
		case T:
			i = {
				x: t.x + t.width,
				y: s
			};
			break;
		case P:
			i = {
				x: t.x - n.width,
				y: s
			};
			break;
		default: i = {
			x: t.x,
			y: t.y
		};
	}
	var f = o ? Me(o) : null;
	if (f != null) {
		var u = f === "y" ? "height" : "width";
		switch (a) {
			case Y:
				i[f] = i[f] - (t[u] / 2 - n[u] / 2);
				break;
			case "end": i[f] = i[f] + (t[u] / 2 - n[u] / 2);
		}
	}
	return i;
}
function oe(e, t) {
	t === void 0 && (t = {});
	var n = t, r = n.placement, o = r === void 0 ? e.placement : r, a = n.strategy, c = a === void 0 ? e.strategy : a, s = n.boundary, i = s === void 0 ? Ye : s, f = n.rootBoundary, u = f === void 0 ? je : f, m = n.elementContext, h = m === void 0 ? ee : m, l = n.altBoundary, g = l === void 0 ? !1 : l, p = n.padding, y = p === void 0 ? 0 : p, b = ut(typeof y != "number" ? y : pt(y, Q)), x = h === "popper" ? Ge : ee, O = e.rects.popper, d = e.elements[g ? x : h], v = Kt(G(d) ? d : d.contextElement || N(e.elements.popper), i, u, c), w = ne(e.elements.reference), $ = yt({
		reference: w,
		element: O,
		placement: o
	}), j = Se(Object.assign({}, O, $)), D = h === "popper" ? j : w, E = {
		top: v.top - D.top + b.top,
		bottom: D.bottom - v.bottom + b.bottom,
		left: v.left - D.left + b.left,
		right: D.right - v.right + b.right
	}, A = e.modifiersData.offset;
	if (h === "popper" && A) {
		var H = A[o];
		Object.keys(E).forEach(function(k) {
			var F = ["right", "bottom"].indexOf(k) >= 0 ? 1 : -1, U = ["top", "bottom"].indexOf(k) >= 0 ? "y" : "x";
			E[k] += H[U] * F;
		});
	}
	return E;
}
function Qt(e, t) {
	t === void 0 && (t = {});
	var n = t, r = n.placement, o = n.boundary, a = n.rootBoundary, c = n.padding, s = n.flipVariations, i = n.allowedAutoPlacements, f = i === void 0 ? Ee : i, u = re(r), m = u ? s ? De : De.filter(function(g) {
		return re(g) === u;
	}) : Q, h = m.filter(function(g) {
		return f.indexOf(g) >= 0;
	});
	h.length === 0 && (h = m);
	var l = h.reduce(function(g, p) {
		return g[p] = oe(e, {
			placement: p,
			boundary: o,
			rootBoundary: a,
			padding: c
		})[C(p)], g;
	}, {});
	return Object.keys(l).sort(function(g, p) {
		return l[g] - l[p];
	});
}
function Zt(e) {
	if (C(e) === "auto") return [];
	var t = be(e);
	return [
		ht(e),
		t,
		ht(t)
	];
}
function en(e) {
	var t = e.state, n = e.options, r = e.name;
	if (!t.modifiersData[r]._skip) {
		for (var o = n.mainAxis, a = o === void 0 ? !0 : o, c = n.altAxis, s = c === void 0 ? !0 : c, i = n.fallbackPlacements, f = n.padding, u = n.boundary, m = n.rootBoundary, h = n.altBoundary, l = n.flipVariations, g = l === void 0 ? !0 : l, p = n.allowedAutoPlacements, y = t.options.placement, x = C(y) === y, O = i || (x || !g ? [be(y)] : Zt(y)), d = [y].concat(O).reduce(function(z, q) {
			return z.concat(C(q) === "auto" ? Qt(t, {
				placement: q,
				boundary: u,
				rootBoundary: m,
				padding: f,
				flipVariations: g,
				allowedAutoPlacements: p
			}) : q);
		}, []), v = t.rects.reference, w = t.rects.popper, $ = /* @__PURE__ */ new Map(), j = !0, D = d[0], E = 0; E < d.length; E++) {
			var A = d[E], H = C(A), k = re(A) === Y, F = ["top", W].indexOf(H) >= 0, U = F ? "width" : "height", M = oe(t, {
				placement: A,
				boundary: u,
				rootBoundary: m,
				altBoundary: h,
				padding: f
			}), S = F ? k ? T : P : k ? W : "top";
			v[U] > w[U] && (S = be(S));
			var ue = be(S), _ = [];
			if (a && _.push(M[H] <= 0), s && _.push(M[S] <= 0, M[ue] <= 0), _.every(function(z) {
				return z;
			})) {
				D = A, j = !1;
				break;
			}
			$.set(A, _);
		}
		if (j) {
			for (var pe = g ? 3 : 1, xe = function(z) {
				var q = d.find(function(de) {
					var ae = $.get(de);
					if (ae) return ae.slice(0, z).every(function(K) {
						return K;
					});
				});
				if (q) return D = q, "break";
			}, ie = pe; ie > 0; ie--) if (xe(ie) === "break") break;
		}
		t.placement !== D && (t.modifiersData[r]._skip = !0, t.placement = D, t.reset = !0);
	}
}
var gt = {
	name: "flip",
	enabled: !0,
	phase: "main",
	fn: en,
	requiresIfExists: ["offset"],
	data: { _skip: !1 }
};
function bt(e, t, n) {
	return n === void 0 && (n = {
		x: 0,
		y: 0
	}), {
		top: e.top - t.height - n.y,
		right: e.right - t.width + n.x,
		bottom: e.bottom - t.height + n.y,
		left: e.left - t.width - n.x
	};
}
function wt(e) {
	return [
		"top",
		T,
		W,
		P
	].some(function(t) {
		return e[t] >= 0;
	});
}
function tn(e) {
	var t = e.state, n = e.name, r = t.rects.reference, o = t.rects.popper, a = t.modifiersData.preventOverflow, c = oe(t, { elementContext: "reference" }), s = oe(t, { altBoundary: !0 }), i = bt(c, r), f = bt(s, o, a), u = wt(i), m = wt(f);
	t.modifiersData[n] = {
		referenceClippingOffsets: i,
		popperEscapeOffsets: f,
		isReferenceHidden: u,
		hasPopperEscaped: m
	}, t.attributes.popper = Object.assign({}, t.attributes.popper, {
		"data-popper-reference-hidden": u,
		"data-popper-escaped": m
	});
}
var xt = {
	name: "hide",
	enabled: !0,
	phase: "main",
	requiresIfExists: ["preventOverflow"],
	fn: tn
};
function nn(e, t, n) {
	var r = C(e), o = ["left", "top"].indexOf(r) >= 0 ? -1 : 1, a = typeof n == "function" ? n(Object.assign({}, t, { placement: e })) : n, c = a[0], s = a[1];
	return c = c || 0, s = (s || 0) * o, ["left", "right"].indexOf(r) >= 0 ? {
		x: s,
		y: c
	} : {
		x: c,
		y: s
	};
}
function rn(e) {
	var t = e.state, n = e.options, r = e.name, o = n.offset, a = o === void 0 ? [0, 0] : o, c = Ee.reduce(function(u, m) {
		return u[m] = nn(m, t.rects, a), u;
	}, {}), s = c[t.placement], i = s.x, f = s.y;
	t.modifiersData.popperOffsets != null && (t.modifiersData.popperOffsets.x += i, t.modifiersData.popperOffsets.y += f), t.modifiersData[r] = c;
}
var Ot = {
	name: "offset",
	enabled: !0,
	phase: "main",
	requires: ["popperOffsets"],
	fn: rn
};
function on(e) {
	var t = e.state, n = e.name;
	t.modifiersData[n] = yt({
		reference: t.rects.reference,
		element: t.rects.popper,
		placement: t.placement
	});
}
var Ve = {
	name: "popperOffsets",
	enabled: !0,
	phase: "read",
	fn: on,
	data: {}
};
function an(e) {
	return e === "x" ? "y" : "x";
}
function sn(e) {
	var t = e.state, n = e.options, r = e.name, o = n.mainAxis, a = o === void 0 ? !0 : o, c = n.altAxis, s = c === void 0 ? !1 : c, i = n.boundary, f = n.rootBoundary, u = n.altBoundary, m = n.padding, h = n.tether, l = h === void 0 ? !0 : h, g = n.tetherOffset, p = g === void 0 ? 0 : g, y = oe(t, {
		boundary: i,
		rootBoundary: f,
		padding: m,
		altBoundary: u
	}), b = C(t.placement), x = re(t.placement), O = !x, d = Me(b), v = an(d), w = t.modifiersData.popperOffsets, $ = t.rects.reference, j = t.rects.popper, D = typeof p == "function" ? p(Object.assign({}, t.rects, { placement: t.placement })) : p, E = typeof D == "number" ? {
		mainAxis: D,
		altAxis: D
	} : Object.assign({
		mainAxis: 0,
		altAxis: 0
	}, D), A = t.modifiersData.offset ? t.modifiersData.offset[t.placement] : null, H = {
		x: 0,
		y: 0
	};
	if (w) {
		if (a) {
			var k, F = d === "y" ? "top" : P, U = d === "y" ? W : T, M = d === "y" ? "height" : "width", S = w[d], ue = S + y[F], _ = S - y[U], pe = l ? -j[M] / 2 : 0, xe = x === "start" ? $[M] : j[M], ie = x === "start" ? -j[M] : -$[M], le = t.elements.arrow, z = l && le ? Pe(le) : {
				width: 0,
				height: 0
			}, q = t.modifiersData["arrow#persistent"] ? t.modifiersData["arrow#persistent"].padding : ct(), de = q[F], ae = q[U], K = fe(0, $[M], z[M]), Et = O ? $[M] / 2 - pe - K - de - E.mainAxis : xe - K - de - E.mainAxis, At = O ? -$[M] / 2 + pe + K + ae + E.mainAxis : ie + K + ae + E.mainAxis, Oe = t.elements.arrow && se(t.elements.arrow), kt = Oe ? d === "y" ? Oe.clientTop || 0 : Oe.clientLeft || 0 : 0, Ce = (k = A == null ? void 0 : A[d]) != null ? k : 0, Lt = S + Et - Ce - kt, Pt = S + At - Ce, qe = fe(l ? ve(ue, Lt) : ue, S, l ? J(_, Pt) : _);
			w[d] = qe, H[d] = qe - S;
		}
		if (s) {
			var Ie, Mt = d === "x" ? "top" : P, Wt = d === "x" ? W : T, X = w[v], he = v === "y" ? "height" : "width", Ne = X + y[Mt], Fe = X - y[Wt], $e = ["top", P].indexOf(b) !== -1, Ue = (Ie = A == null ? void 0 : A[v]) != null ? Ie : 0, _e = $e ? Ne : X - $[he] - j[he] - Ue + E.altAxis, ze = $e ? X + $[he] + j[he] - Ue - E.altAxis : Fe, Xe = l && $e ? St(_e, X, ze) : fe(l ? _e : Ne, X, l ? ze : Fe);
			w[v] = Xe, H[v] = Xe - X;
		}
		t.modifiersData[r] = H;
	}
}
var $t = {
	name: "preventOverflow",
	enabled: !0,
	phase: "main",
	fn: sn,
	requiresIfExists: ["offset"]
};
function fn(e) {
	return {
		scrollLeft: e.scrollLeft,
		scrollTop: e.scrollTop
	};
}
function cn(e) {
	return e === B(e) || !R(e) ? Be(e) : fn(e);
}
function un(e) {
	var t = e.getBoundingClientRect(), n = te(t.width) / e.offsetWidth || 1, r = te(t.height) / e.offsetHeight || 1;
	return n !== 1 || r !== 1;
}
function pn(e, t, n) {
	n === void 0 && (n = !1);
	var r = R(t), o = R(t) && un(t), a = N(t), c = ne(e, o, n), s = {
		scrollLeft: 0,
		scrollTop: 0
	}, i = {
		x: 0,
		y: 0
	};
	return (r || !r && !n) && ((V(t) !== "body" || He(a)) && (s = cn(t)), R(t) ? (i = ne(t, !0), i.x += t.clientLeft, i.y += t.clientTop) : a && (i.x = Re(a))), {
		x: c.left + s.scrollLeft - i.x,
		y: c.top + s.scrollTop - i.y,
		width: c.width,
		height: c.height
	};
}
function ln(e) {
	var t = /* @__PURE__ */ new Map(), n = /* @__PURE__ */ new Set(), r = [];
	e.forEach(function(a) {
		t.set(a.name, a);
	});
	function o(a) {
		n.add(a.name);
		[].concat(a.requires || [], a.requiresIfExists || []).forEach(function(s) {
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
		return n[r.name] = o ? Object.assign({}, o, r, {
			options: Object.assign({}, o.options, r.options),
			data: Object.assign({}, o.data, r.data)
		}) : r, n;
	}, {});
	return Object.keys(t).map(function(n) {
		return t[n];
	});
}
var jt = {
	placement: "bottom",
	modifiers: [],
	strategy: "absolute"
};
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
		var f = {
			placement: "bottom",
			orderedModifiers: [],
			options: Object.assign({}, jt, a),
			modifiersData: {},
			elements: {
				reference: c,
				popper: s
			},
			attributes: {},
			styles: {}
		}, u = [], m = !1, h = {
			state: f,
			setOptions: function(p) {
				var y = typeof p == "function" ? p(f.options) : p;
				g(), f.options = Object.assign({}, a, f.options, y), f.scrollParents = {
					reference: G(c) ? ce(c) : c.contextElement ? ce(c.contextElement) : [],
					popper: ce(s)
				};
				var b = dn(mn([].concat(r, f.options.modifiers)));
				return f.orderedModifiers = b.filter(function(x) {
					return x.enabled;
				}), l(), h.update();
			},
			forceUpdate: function() {
				if (!m) {
					var p = f.elements, y = p.reference, b = p.popper;
					if (Dt(y, b)) {
						f.rects = {
							reference: pn(y, se(b), f.options.strategy === "fixed"),
							popper: Pe(b)
						}, f.reset = !1, f.placement = f.options.placement, f.orderedModifiers.forEach(function(j) {
							return f.modifiersData[j.name] = Object.assign({}, j.data);
						});
						for (var x = 0; x < f.orderedModifiers.length; x++) {
							if (f.reset === !0) {
								f.reset = !1, x = -1;
								continue;
							}
							var O = f.orderedModifiers[x], d = O.fn, v = O.options, w = v === void 0 ? {} : v, $ = O.name;
							typeof d == "function" && (f = d({
								state: f,
								options: w,
								name: $,
								instance: h
							}) || f);
						}
					}
				}
			},
			update: hn(function() {
				return new Promise(function(p) {
					h.forceUpdate(), p(f);
				});
			}),
			destroy: function() {
				g(), m = !0;
			}
		};
		if (!Dt(c, s)) return h;
		h.setOptions(i).then(function(p) {
			!m && i.onFirstUpdate && i.onFirstUpdate(p);
		});
		function l() {
			f.orderedModifiers.forEach(function(p) {
				var y = p.name, b = p.options, x = b === void 0 ? {} : b, O = p.effect;
				if (typeof O == "function") {
					var d = O({
						state: f,
						name: y,
						instance: h,
						options: x
					}), v = function() {};
					u.push(d || v);
				}
			});
		}
		function g() {
			u.forEach(function(p) {
				return p();
			}), u = [];
		}
		return h;
	};
}
we();
we({ defaultModifiers: [
	Te,
	Ve,
	We,
	ke
] });
var wn = we({ defaultModifiers: [
	Te,
	Ve,
	We,
	ke,
	Ot,
	gt,
	$t,
	lt,
	xt
] });
/**
* @deprecated Removed after 3.0.0, Use `PopperContentProps` instead.
*/
var popperContentProps = buildProps({
	...buildProps({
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
		/**
		* @description offset of the Tooltip
		*/
		offset: {
			type: Number,
			default: 12
		},
		/**
		* @description position of Tooltip
		*/
		placement: {
			type: String,
			values: Ee,
			default: "bottom"
		},
		/**
		* @description [popper.js](https://popper.js.org/docs/v2/) parameters
		*/
		popperOptions: {
			type: definePropType(Object),
			default: () => ({})
		},
		strategy: {
			type: String,
			values: ["fixed", "absolute"],
			default: "absolute"
		}
	}),
	...popperArrowProps,
	id: String,
	style: {
		type: definePropType([
			String,
			Array,
			Object,
			Boolean
		]),
		default: void 0
	},
	className: { type: definePropType([
		String,
		Array,
		Object,
		Boolean
	]) },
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
		type: definePropType([
			String,
			Array,
			Object,
			Boolean
		]),
		default: void 0
	},
	popperStyle: {
		type: definePropType([
			String,
			Array,
			Object,
			Boolean
		]),
		default: void 0
	},
	referenceEl: { type: definePropType(Object) },
	triggerTargetEl: { type: definePropType(Object) },
	stopPopperMouseEvent: {
		type: Boolean,
		default: true
	},
	virtualTriggering: Boolean,
	zIndex: Number,
	...useAriaProps(["ariaLabel"]),
	loop: Boolean
});
var popperContentPropsDefaults = {
	boundariesPadding: 0,
	gpuAcceleration: true,
	offset: 12,
	placement: "bottom",
	popperOptions: () => ({}),
	strategy: "absolute",
	...popperArrowPropsDefaults,
	effect: "dark",
	enterable: true,
	stopPopperMouseEvent: true,
	visible: false,
	pure: false,
	focusOnShow: false,
	trapping: false,
	virtualTriggering: false,
	loop: false,
	style: void 0,
	popperStyle: void 0,
	popperClass: void 0
};
var popperContentEmits = {
	mouseenter: (evt) => evt instanceof MouseEvent,
	mouseleave: (evt) => evt instanceof MouseEvent,
	focus: () => true,
	blur: () => true,
	close: () => true
};
({
	...useDelayedTogglePropsDefaults,
	...popperContentPropsDefaults
});
/**
* @deprecated Removed after 3.0.0, Use `ElTooltipContentProps` instead.
*/
var useTooltipContentProps = buildProps({
	...useDelayedToggleProps,
	...popperContentProps,
	/**
	* @description which element the tooltip CONTENT appends to
	*/
	appendTo: { type: definePropType([String, Object]) },
	/**
	* @description display content, can be overridden by `slot#content`
	*/
	content: {
		type: String,
		default: ""
	},
	/**
	* @description whether `content` is treated as HTML string
	*/
	rawContent: Boolean,
	/**
	* @description when tooltip inactive and `persistent` is `false` , popconfirm will be destroyed
	*/
	persistent: Boolean,
	/**
	* @description visibility of Tooltip
	*/
	visible: {
		type: definePropType(Boolean),
		default: null
	},
	/**
	* @description animation name
	*/
	transition: String,
	/**
	* @description whether tooltip content is teleported, if `true` it will be teleported to where `append-to` sets
	*/
	teleported: {
		type: Boolean,
		default: true
	},
	/**
	* @description whether Tooltip is disabled
	*/
	disabled: Boolean,
	...useAriaProps(["ariaLabel"])
});
// node_modules/element-plus/es/components/scrollbar/src/scrollbar.mjs
/**
* @deprecated Removed after 3.0.0, Use `ScrollbarProps` instead.
*/
var scrollbarProps = buildProps({
	/**
	* @description trigger distance(px)
	*/
	distance: {
		type: Number,
		default: 0
	},
	/**
	* @description height of scrollbar
	*/
	height: {
		type: [String, Number],
		default: ""
	},
	/**
	* @description max height of scrollbar
	*/
	maxHeight: {
		type: [String, Number],
		default: ""
	},
	/**
	* @description whether to use the native scrollbar
	*/
	native: Boolean,
	/**
	* @description style of wrap
	*/
	wrapStyle: {
		type: definePropType([
			String,
			Object,
			Array,
			Boolean
		]),
		default: ""
	},
	/**
	* @description class of wrap
	*/
	wrapClass: {
		type: definePropType([
			String,
			Array,
			Object,
			Boolean
		]),
		default: ""
	},
	/**
	* @description class of view
	*/
	viewClass: {
		type: definePropType([
			String,
			Array,
			Object,
			Boolean
		]),
		default: ""
	},
	/**
	* @description style of view
	*/
	viewStyle: {
		type: definePropType([
			String,
			Object,
			Array,
			Boolean
		]),
		default: ""
	},
	/**
	* @description do not respond to container size changes, if the container size does not change, it is better to set it to optimize performance
	*/
	noresize: Boolean,
	/**
	* @description element tag of the view
	*/
	tag: {
		type: String,
		default: "div"
	},
	/**
	* @description always show
	*/
	always: Boolean,
	/**
	* @description show gradient masks at all edges or at the specified edge while more content can be scrolled to
	*/
	mask: {
		type: [Boolean, String],
		values: [
			true,
			false,
			"top",
			"bottom",
			"left",
			"right"
		],
		default: false
	},
	/**
	* @description minimum size of scrollbar
	*/
	minSize: {
		type: Number,
		default: 20
	},
	/**
	* @description Wrap tabindex
	*/
	tabindex: {
		type: [String, Number],
		default: void 0
	},
	/**
	* @description id of view
	*/
	id: String,
	/**
	* @description role of view
	*/
	role: String,
	...useAriaProps(["ariaLabel", "ariaOrientation"])
});
var scrollbarEmits = {
	"end-reached": (direction) => [
		"left",
		"right",
		"top",
		"bottom"
	].includes(direction),
	scroll: ({ scrollTop, scrollLeft }) => [scrollTop, scrollLeft].every(isNumber)
};
// node_modules/element-plus/es/components/tag/src/tag.mjs
/**
* @deprecated Removed after 3.0.0, Use `TagProps` instead.
*/
var tagProps = buildProps({
	/**
	* @description type of Tag
	*/
	type: {
		type: String,
		values: [
			"primary",
			"success",
			"info",
			"warning",
			"danger"
		],
		default: "primary"
	},
	/**
	* @description whether Tag can be removed
	*/
	closable: Boolean,
	/**
	* @description whether to disable animations
	*/
	disableTransitions: Boolean,
	/**
	* @description whether Tag has a highlighted border
	*/
	hit: Boolean,
	/**
	* @description background color of the Tag
	*/
	color: String,
	/**
	* @description size of Tag
	*/
	size: {
		type: String,
		values: componentSizes
	},
	/**
	* @description theme of Tag
	*/
	effect: {
		type: String,
		values: [
			"dark",
			"light",
			"plain"
		],
		default: "light"
	},
	/**
	* @description whether Tag is rounded
	*/
	round: Boolean
});
var tagEmits = {
	close: (evt) => evt instanceof MouseEvent,
	click: (evt) => evt instanceof MouseEvent
};
// node_modules/element-plus/es/components/select-v2/src/useProps.mjs
var defaultProps = {
	label: "label",
	value: "value",
	disabled: "disabled",
	options: "options"
};
function useProps(props) {
	const aliasProps = /* @__PURE__ */ ref({
		...defaultProps,
		...props.props
	});
	let cache = { ...props.props };
	watch(() => props.props, (val) => {
		if (!isEqual(val, cache)) {
			aliasProps.value = {
				...defaultProps,
				...val
			};
			cache = { ...val };
		}
	}, { deep: true });
	const getLabel = (option) => get(option, aliasProps.value.label);
	const getValue = (option) => get(option, aliasProps.value.value);
	const getDisabled = (option) => get(option, aliasProps.value.disabled);
	const getOptions = (option) => get(option, aliasProps.value.options);
	return {
		aliasProps,
		getLabel,
		getValue,
		getDisabled,
		getOptions
	};
}
// node_modules/element-plus/es/components/select/src/select.mjs
var selectProps = buildProps({
	/**
	* @description the name attribute of select input
	*/
	name: String,
	/**
	* @description native input id
	*/
	id: String,
	/**
	* @description binding value
	*/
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
	/**
	* @description the autocomplete attribute of select input
	*/
	autocomplete: {
		type: String,
		default: "off"
	},
	/**
	* @description for non-filterable Select, this prop decides if the option menu pops up when the input is focused
	*/
	automaticDropdown: Boolean,
	/**
	* @description size of Input
	*/
	size: useSizeProp,
	/**
	* @description tooltip theme, built-in theme: `dark` / `light`
	*/
	effect: {
		type: definePropType(String),
		default: "light"
	},
	/**
	* @description whether Select is disabled
	*/
	disabled: {
		type: Boolean,
		default: void 0
	},
	/**
	* @description whether select can be cleared
	*/
	clearable: Boolean,
	/**
	* @description whether Select is filterable
	*/
	filterable: Boolean,
	/**
	* @description whether creating new items is allowed. To use this, `filterable` must be true
	*/
	allowCreate: Boolean,
	/**
	* @description whether Select is loading data from server
	*/
	loading: Boolean,
	/**
	* @description custom class name for Select's dropdown
	*/
	popperClass: {
		type: definePropType([
			String,
			Array,
			Object,
			Boolean
		]),
		default: ""
	},
	/**
	* @description custom style for Select's dropdown
	*/
	popperStyle: {
		type: definePropType([
			String,
			Array,
			Object,
			Boolean
		]),
		default: void 0
	},
	/**
	* @description [popper.js](https://popper.js.org/docs/v2/) parameters
	*/
	popperOptions: {
		type: definePropType(Object),
		default: () => ({})
	},
	/**
	* @description whether options are loaded from server
	*/
	remote: Boolean,
	/**
	* @description debounce delay during remote search, in milliseconds
	*/
	debounce: {
		type: Number,
		default: 300
	},
	/**
	* @description displayed text while loading data from server, default is 'Loading'
	*/
	loadingText: String,
	/**
	* @description displayed text when no data matches the filtering query, you can also use slot `empty`, default is 'No matching data'
	*/
	noMatchText: String,
	/**
	* @description displayed text when there is no options, you can also use slot `empty`, default is 'No data'
	*/
	noDataText: String,
	/**
	* @description function that gets called when the input value changes. Its parameter is the current input value. To use this, `filterable` must be true
	*/
	remoteMethod: { type: definePropType(Function) },
	/**
	* @description custom filter method, the first parameter is the current input value. To use this, `filterable` must be true
	*/
	filterMethod: { type: definePropType(Function) },
	/**
	* @description whether multiple-select is activated
	*/
	multiple: Boolean,
	/**
	* @description maximum number of options user can select when `multiple` is `true`. No limit when set to 0
	*/
	multipleLimit: {
		type: Number,
		default: 0
	},
	/**
	* @description placeholder, default is 'Select'
	*/
	placeholder: { type: String },
	/**
	* @description select first matching option on enter key. Use with `filterable` or `remote`
	*/
	defaultFirstOption: Boolean,
	/**
	* @description when `multiple` and `filter` is true, whether to reserve current keyword after selecting an option
	*/
	reserveKeyword: {
		type: Boolean,
		default: true
	},
	/**
	* @description unique identity key name for value, required when value is an object
	*/
	valueKey: {
		type: String,
		default: "value"
	},
	/**
	* @description whether to collapse tags to a text when multiple selecting
	*/
	collapseTags: Boolean,
	/**
	* @description whether show all selected tags when mouse hover text of collapse-tags. To use this, `collapse-tags` must be true
	*/
	collapseTagsTooltip: Boolean,
	/**
	* @description configuration object for the collapse-tags tooltip. To use this, `collapse-tags` and `collapse-tags-tooltip` must be true
	*/
	tagTooltip: {
		type: definePropType(Object),
		default: () => ({})
	},
	/**
	* @description the max tags number to be shown. To use this, `collapse-tags` must be true
	*/
	maxCollapseTags: {
		type: Number,
		default: 1
	},
	/**
	* @description whether select dropdown is teleported, if `true` it will be teleported to where `append-to` sets
	*/
	teleported: useTooltipContentProps.teleported,
	/**
	* @description when select dropdown is inactive and `persistent` is `false`, select dropdown will be destroyed
	*/
	persistent: {
		type: Boolean,
		default: true
	},
	/**
	* @description custom clear icon component
	*/
	clearIcon: {
		type: iconPropType,
		default: circle_close_default
	},
	/**
	* @description whether the width of the dropdown is the same as the input
	*/
	fitInputWidth: Boolean,
	/**
	* @description custom suffix icon component
	*/
	suffixIcon: {
		type: iconPropType,
		default: arrow_down_default
	},
	/**
	* @description tag type
	*/
	tagType: {
		...tagProps.type,
		default: "info"
	},
	/**
	* @description tag effect
	*/
	tagEffect: {
		...tagProps.effect,
		default: "light"
	},
	/**
	* @description whether to trigger form validation
	*/
	validateEvent: {
		type: Boolean,
		default: true
	},
	/**
	* @description in remote search method show suffix icon
	*/
	remoteShowSuffix: Boolean,
	/**
	* @description determines whether the arrow is displayed
	*/
	showArrow: {
		type: Boolean,
		default: true
	},
	/**
	* @description offset of the dropdown
	*/
	offset: {
		type: Number,
		default: 12
	},
	/**
	* @description position of dropdown
	*/
	placement: {
		type: definePropType(String),
		values: Ee,
		default: "bottom-start"
	},
	/**
	* @description list of possible positions for dropdown
	*/
	fallbackPlacements: {
		type: definePropType(Array),
		default: [
			"bottom-start",
			"top-start",
			"right",
			"left"
		]
	},
	/**
	* @description tabindex for input
	*/
	tabindex: {
		type: [String, Number],
		default: 0
	},
	/**
	* @description which element the selection dropdown appends to
	*/
	appendTo: useTooltipContentProps.appendTo,
	options: { type: definePropType(Array) },
	props: {
		type: definePropType(Object),
		default: () => defaultProps
	},
	...useEmptyValuesProps,
	...useAriaProps(["ariaLabel"])
});
var selectEmits = {
	[UPDATE_MODEL_EVENT]: (val) => true,
	[CHANGE_EVENT]: (val) => true,
	"popup-scroll": scrollbarEmits.scroll,
	"end-reached": scrollbarEmits["end-reached"],
	"remove-tag": (val) => true,
	"visible-change": (visible) => true,
	focus: (evt) => evt instanceof FocusEvent,
	blur: (evt) => evt instanceof FocusEvent,
	clear: () => true
};
// node_modules/element-plus/es/components/select/src/option-group.mjs
function _sfc_render$3(_ctx, _cache, $props, $setup, $data, $options) {
	return withDirectives((openBlock(), createElementBlock("ul", {
		ref: "groupRef",
		class: normalizeClass(_ctx.ns.be("group", "wrap"))
	}, [createBaseVNode("li", { class: normalizeClass(_ctx.ns.be("group", "title")) }, toDisplayString(_ctx.label), 3), createBaseVNode("li", null, [createBaseVNode("ul", { class: normalizeClass(_ctx.ns.b("group")) }, [renderSlot(_ctx.$slots, "default")], 2)])], 2)), [[vShow, _ctx.visible]]);
}
var option_group_default = /*#__PURE__*/ _plugin_vue_export_helper_default$1(/* @__PURE__ */ defineComponent({
	name: "ElOptionGroup",
	componentName: "ElOptionGroup",
	props: {
		/**
		* @description name of the group
		*/
		label: String,
		/**
		* @description whether to disable all options in this group
		*/
		disabled: Boolean
	},
	setup(props) {
		const ns = useNamespace("select");
		const groupRef = /* @__PURE__ */ ref();
		const instance = getCurrentInstance();
		const children = /* @__PURE__ */ ref([]);
		provide(selectGroupKey, /* @__PURE__ */ reactive({ .../* @__PURE__ */ toRefs(props) }));
		const visible = computed(() => children.value.some((option) => option.visible === true));
		const isOption = (node) => node.type.name === "ElOption" && !!node.component?.proxy;
		const flattedChildren = (node) => {
			const nodes = castArray$1(node);
			const children = [];
			nodes.forEach((child) => {
				if (!isVNode(child)) return;
				if (isOption(child)) children.push(child.component.proxy);
				else if (isArray$1(child.children) && child.children.length) children.push(...flattedChildren(child.children));
				else if (child.component?.subTree) children.push(...flattedChildren(child.component.subTree));
			});
			return children;
		};
		const updateChildren = () => {
			children.value = flattedChildren(instance.subTree);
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
}), [["render", _sfc_render$3]]);
// node_modules/element-plus/es/utils/vue/vnode.mjs
var flattedChildren = (children) => {
	const vNodes = isArray$1(children) ? children : [children];
	const result = [];
	vNodes.forEach((child) => {
		if (isArray$1(child)) result.push(...flattedChildren(child));
		else if (isVNode(child) && child.component?.subTree) result.push(child, ...flattedChildren(child.component.subTree));
		else if (isVNode(child) && isArray$1(child.children)) result.push(...flattedChildren(child.children));
		else if (isVNode(child) && child.shapeFlag === 2) result.push(...flattedChildren(child.type()));
		else result.push(child);
	});
	return result;
};
// node_modules/element-plus/es/hooks/use-calc-input-width/index.mjs
function useCalcInputWidth() {
	const calculatorRef = /* @__PURE__ */ shallowRef();
	const calculatorWidth = /* @__PURE__ */ ref(0);
	const inputStyle = computed(() => ({ minWidth: `${Math.max(calculatorWidth.value, 11)}px` }));
	const resetCalculatorWidth = () => {
		calculatorWidth.value = calculatorRef.value?.getBoundingClientRect().width ?? 0;
	};
	useResizeObserver(calculatorRef, resetCalculatorWidth);
	return {
		calculatorRef,
		calculatorWidth,
		inputStyle
	};
}
// node_modules/element-plus/es/components/icon/src/icon.mjs
/**
* @deprecated Removed after 3.0.0, Use `IconProps` instead.
*/
var iconProps = buildProps({
	/**
	* @description SVG icon size, size x size
	*/
	size: { type: definePropType([Number, String]) },
	/**
	* @description SVG tag's fill attribute
	*/
	color: { type: String }
});
// node_modules/element-plus/es/utils/dom/style.mjs
var SCOPE = "utils/dom/style";
var classNameToArray = (cls = "") => cls.split(" ").filter((item) => !!item.trim());
var hasClass = (el, cls) => {
	if (!el || !cls) return false;
	if (cls.includes(" ")) throw new Error("className should not contain space.");
	return el.classList.contains(cls);
};
var addClass = (el, cls) => {
	if (!el || !cls.trim()) return;
	el.classList.add(...classNameToArray(cls));
};
var removeClass = (el, cls) => {
	if (!el || !cls.trim()) return;
	el.classList.remove(...classNameToArray(cls));
};
var getStyle = (element, styleName) => {
	if (!isClient || !element || !styleName || isShadowRoot$1(element)) return "";
	let key = camelize$1(styleName);
	if (key === "float") key = "cssFloat";
	try {
		const style = element.style[key];
		if (style) return style;
		const computed = document.defaultView?.getComputedStyle(element, "");
		return computed ? computed[key] : "";
	} catch {
		return element.style[key];
	}
};
function addUnit(value, defaultUnit = "px") {
	if (!value && value !== 0) return "";
	if (isNumber(value) || isStringNumber(value)) return `${value}${defaultUnit}`;
	else if (isString(value)) return value;
	debugWarn(SCOPE, "binding value must be a string or number");
}
// node_modules/element-plus/es/components/icon/index.mjs
var ElIcon = withInstall(/*@__PURE__*/ defineComponent({
	name: "ElIcon",
	inheritAttrs: false,
	__name: "icon",
	props: iconProps,
	setup(__props) {
		const props = __props;
		const ns = useNamespace("icon");
		const style = computed(() => {
			const { size, color } = props;
			const fontSize = addUnit(size);
			if (!fontSize && !color) return {};
			return {
				fontSize,
				"--color": color
			};
		});
		return (_ctx, _cache) => {
			return openBlock(), createElementBlock("i", mergeProps({
				class: unref(ns).b(),
				style: style.value
			}, _ctx.$attrs), [renderSlot(_ctx.$slots, "default")], 16);
		};
	}
}));
// node_modules/element-plus/es/constants/aria.mjs
var EVENT_CODE = {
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
// node_modules/element-plus/es/components/popper/src/trigger.mjs
/**
* @deprecated Removed after 3.0.0, Use `PopperTriggerProps` instead.
*/
var popperTriggerProps = buildProps({
	/** @description Indicates the reference element to which the popper is attached */
	virtualRef: { type: definePropType(Object) },
	/** @description Indicates whether virtual triggering is enabled */
	virtualTriggering: Boolean,
	onMouseenter: { type: definePropType(Function) },
	onMouseleave: { type: definePropType(Function) },
	onClick: { type: definePropType(Function) },
	onKeydown: { type: definePropType(Function) },
	onFocus: { type: definePropType(Function) },
	onBlur: { type: definePropType(Function) },
	onContextmenu: { type: definePropType(Function) },
	id: String,
	open: Boolean
});
// node_modules/element-plus/es/components/tooltip/src/trigger.mjs
/**
* @deprecated Removed after 3.0.0, Use `UseTooltipTriggerProps` instead.
*/
var useTooltipTriggerProps = buildProps({
	...popperTriggerProps,
	/**
	* @description whether Tooltip is disabled
	*/
	disabled: Boolean,
	/**
	* @description How should the tooltip be triggered (to show), not valid in controlled mode
	*/
	trigger: {
		type: definePropType([String, Array]),
		default: "hover"
	},
	/**
	* @description When you click the mouse to focus on the trigger element, you can define a set of keyboard codes to control the display of tooltip through the keyboard, not valid in controlled mode
	*/
	triggerKeys: {
		type: definePropType(Array),
		default: () => [
			EVENT_CODE.enter,
			EVENT_CODE.numpadEnter,
			EVENT_CODE.space
		]
	},
	/**
	* @description when triggering tooltips through hover, whether to focus the trigger element, which improves accessibility
	*/
	focusOnTarget: Boolean
});
// node_modules/element-plus/es/hooks/use-model-toggle/index.mjs
var _prop = buildProp({
	type: definePropType(Boolean),
	default: null
});
var _event = buildProp({ type: definePropType(Function) });
var createModelToggleComposable = (name) => {
	const updateEventKey = `update:${name}`;
	const updateEventKeyRaw = `onUpdate:${name}`;
	const useModelToggleEmits = [updateEventKey];
	const useModelToggleProps = {
		[name]: _prop,
		[updateEventKeyRaw]: _event
	};
	const useModelToggle = ({ indicator, toggleReason, shouldHideWhenRouteChanges, shouldProceed, onShow, onHide }) => {
		const instance = getCurrentInstance();
		const { emit } = instance;
		const props = instance.props;
		const hasUpdateHandler = computed(() => isFunction$1(props[updateEventKeyRaw]));
		const isModelBindingAbsent = computed(() => props[name] === null);
		const doShow = (event) => {
			if (indicator.value === true) return;
			indicator.value = true;
			if (toggleReason) toggleReason.value = event;
			if (isFunction$1(onShow)) onShow(event);
		};
		const doHide = (event) => {
			if (indicator.value === false) return;
			indicator.value = false;
			if (toggleReason) toggleReason.value = event;
			if (isFunction$1(onHide)) onHide(event);
		};
		const show = (event) => {
			if (props.disabled === true || isFunction$1(shouldProceed) && !shouldProceed()) return;
			const shouldEmit = hasUpdateHandler.value && isClient;
			if (shouldEmit) emit(updateEventKey, true);
			if (isModelBindingAbsent.value || !shouldEmit) doShow(event);
		};
		const hide = (event) => {
			if (props.disabled === true || !isClient) return;
			const shouldEmit = hasUpdateHandler.value && isClient;
			if (shouldEmit) emit(updateEventKey, false);
			if (isModelBindingAbsent.value || !shouldEmit) doHide(event);
		};
		const onChange = (val) => {
			if (!isBoolean(val)) return;
			if (props.disabled && val) {
				if (hasUpdateHandler.value) emit(updateEventKey, false);
			} else if (indicator.value !== val) {
				if (val) doShow();
				else doHide();
			}
		};
		const toggle = () => {
			if (indicator.value) hide();
			else show();
		};
		watch(() => props[name], onChange);
		if (shouldHideWhenRouteChanges && instance.appContext.config.globalProperties.$route !== void 0) watch(() => ({ ...instance.proxy.$route }), () => {
			if (shouldHideWhenRouteChanges.value && indicator.value) hide();
		});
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
		useModelToggle,
		useModelToggleProps,
		useModelToggleEmits
	};
};
var { useModelToggle, useModelToggleProps, useModelToggleEmits } = createModelToggleComposable("modelValue");
/**
* @deprecated Removed after 3.0.0, Use `PopperProps` instead.
*/
var popperProps = buildProps({ role: {
	type: String,
	values: [
		"dialog",
		"grid",
		"group",
		"listbox",
		"menu",
		"navigation",
		"tooltip",
		"tree"
	],
	default: "tooltip"
} });
// node_modules/element-plus/es/components/tooltip/src/tooltip.mjs
var { useModelToggleProps: useTooltipModelToggleProps, useModelToggleEmits: useTooltipModelToggleEmits, useModelToggle: useTooltipModelToggle } = createModelToggleComposable("visible");
/**
* @deprecated Removed after 3.0.0, Use `UseTooltipProps` instead.
*/
var useTooltipProps = buildProps({
	...popperProps,
	...useTooltipModelToggleProps,
	...useTooltipContentProps,
	...useTooltipTriggerProps,
	...popperArrowProps,
	/**
	* @description whether the tooltip content has an arrow
	*/
	showArrow: {
		type: Boolean,
		default: true
	}
});
var tooltipEmits = [
	...useTooltipModelToggleEmits,
	"before-show",
	"before-hide",
	"show",
	"hide",
	"open",
	"close"
];
// node_modules/element-plus/es/components/tooltip/src/constants.mjs
var TOOLTIP_INJECTION_KEY = Symbol("elTooltip");
// node_modules/element-plus/es/hooks/use-popper-container/index.mjs
var usePopperContainerId = () => {
	const namespace = useGetDerivedNamespace();
	const idInjection = useIdInjection();
	const id = computed(() => {
		return `${namespace.value}-popper-container-${idInjection.prefix}`;
	});
	return {
		id,
		selector: computed(() => `#${id.value}`)
	};
};
var createContainer = (id) => {
	const container = document.createElement("div");
	container.id = id;
	document.body.appendChild(container);
	return container;
};
var usePopperContainer = () => {
	const { id, selector } = usePopperContainerId();
	onBeforeMount(() => {
		if (!isClient) return;
		if (!document.body.querySelector(selector.value)) createContainer(id.value);
	});
	return {
		id,
		selector
	};
};
// node_modules/element-plus/es/components/popper/src/constants.mjs
var POPPER_INJECTION_KEY = Symbol("popper");
var POPPER_CONTENT_INJECTION_KEY = Symbol("popperContent");
// node_modules/element-plus/es/components/popper/src/arrow2.mjs
var arrow_default = /*@__PURE__*/ defineComponent({
	name: "ElPopperArrow",
	inheritAttrs: false,
	__name: "arrow",
	setup(__props, { expose: __expose }) {
		const ns = useNamespace("popper");
		const { arrowRef, arrowStyle } = inject(POPPER_CONTENT_INJECTION_KEY, void 0);
		onBeforeUnmount(() => {
			arrowRef.value = void 0;
		});
		__expose({ 
		/**
		* @description Arrow element
		*/
arrowRef });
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
// node_modules/element-plus/es/components/popper/src/popper2.mjs
var popper_default = /*@__PURE__*/ defineComponent({
	name: "ElPopper",
	inheritAttrs: false,
	__name: "popper",
	props: popperProps,
	setup(__props, { expose: __expose }) {
		const props = __props;
		const popperProvides = {
			/**
			* @description trigger element
			*/
			triggerRef: /* @__PURE__ */ ref(),
			/**
			* @description popperjs instance
			*/
			popperInstanceRef: /* @__PURE__ */ ref(),
			/**
			* @description popper content element
			*/
			contentRef: /* @__PURE__ */ ref(),
			/**
			* @description popper reference element
			*/
			referenceRef: /* @__PURE__ */ ref(),
			/**
			* @description role determines how aria attributes are distributed
			*/
			role: computed(() => props.role)
		};
		__expose(popperProvides);
		provide(POPPER_INJECTION_KEY, popperProvides);
		return (_ctx, _cache) => {
			return renderSlot(_ctx.$slots, "default");
		};
	}
});
// node_modules/element-plus/es/hooks/use-forward-ref/index.mjs
var FORWARD_REF_INJECTION_KEY = Symbol("elForwardRef");
var useForwardRef = (forwardRef) => {
	const setForwardRef = ((el) => {
		forwardRef.value = el;
	});
	provide(FORWARD_REF_INJECTION_KEY, { setForwardRef });
};
var useForwardRefDirective = (setForwardRef) => {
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
// node_modules/element-plus/es/components/slot/src/only-child.mjs
var NAME = "ElOnlyChild";
var OnlyChild = /* @__PURE__ */ defineComponent({
	name: NAME,
	setup(_, { slots, attrs }) {
		const forwardRefDirective = useForwardRefDirective(inject(FORWARD_REF_INJECTION_KEY)?.setForwardRef ?? NOOP);
		return () => {
			const defaultSlot = slots.default?.(attrs);
			if (!defaultSlot) return null;
			const [firstLegitNode, length] = findFirstLegitChild(defaultSlot);
			if (!firstLegitNode) {
				debugWarn(NAME, "no valid child node found");
				return null;
			}
			if (length > 1) debugWarn(NAME, "requires exact only one valid child.");
			return withDirectives(cloneVNode(firstLegitNode, attrs), [[forwardRefDirective]]);
		};
	}
});
function findFirstLegitChild(node) {
	if (!node) return [null, 0];
	const children = node;
	const len = children.filter((c) => c.type !== Comment).length;
	for (const child of children) {
		/**
		* when user uses h(Fragment, [text]) to render plain string,
		* this switch case just cannot handle, when the value is primitives
		* we should just return the wrapped string
		*/
		if (isObject$2(child)) switch (child.type) {
			case Comment: continue;
			case Text:
			case "svg": return [wrapTextContent(child), len];
			case Fragment: return findFirstLegitChild(child.children);
			default: return [child, len];
		}
		return [wrapTextContent(child), len];
	}
	return [null, 0];
}
function wrapTextContent(s) {
	return createVNode("span", { "class": useNamespace("only-child").e("content") }, [s]);
}
// node_modules/element-plus/es/components/popper/src/trigger2.mjs
var trigger_default$1 = /*@__PURE__*/ defineComponent({
	name: "ElPopperTrigger",
	inheritAttrs: false,
	__name: "trigger",
	props: popperTriggerProps,
	setup(__props, { expose: __expose }) {
		const props = __props;
		const { role, triggerRef } = inject(POPPER_INJECTION_KEY, void 0);
		useForwardRef(triggerRef);
		const ariaControls = computed(() => {
			return ariaHaspopup.value ? props.id : void 0;
		});
		const ariaDescribedby = computed(() => {
			if (role && role.value === "tooltip") return props.open && props.id ? props.id : void 0;
		});
		const ariaHaspopup = computed(() => {
			if (role && role.value !== "tooltip") return role.value;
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
				if (virtualEl) triggerRef.value = unrefElement(virtualEl);
			}, { immediate: true });
			watch(triggerRef, (el, prevEl) => {
				virtualTriggerAriaStopWatch?.();
				virtualTriggerAriaStopWatch = void 0;
				if (isElement$1(prevEl)) TRIGGER_ELE_EVENTS.forEach((eventName) => {
					const handler = props[eventName];
					if (handler) prevEl.removeEventListener(eventName.slice(2).toLowerCase(), handler, ["onFocus", "onBlur"].includes(eventName));
				});
				if (isElement$1(el)) {
					TRIGGER_ELE_EVENTS.forEach((eventName) => {
						const handler = props[eventName];
						if (handler) el.addEventListener(eventName.slice(2).toLowerCase(), handler, ["onFocus", "onBlur"].includes(eventName));
					});
					if (isFocusable(el)) virtualTriggerAriaStopWatch = watch([
						ariaControls,
						ariaDescribedby,
						ariaHaspopup,
						ariaExpanded
					], (watches) => {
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
				if (isElement$1(prevEl) && isFocusable(prevEl)) [
					"aria-controls",
					"aria-describedby",
					"aria-haspopup",
					"aria-expanded"
				].forEach((key) => prevEl.removeAttribute(key));
			}, { immediate: true });
		});
		onBeforeUnmount(() => {
			virtualTriggerAriaStopWatch?.();
			virtualTriggerAriaStopWatch = void 0;
			if (triggerRef.value && isElement$1(triggerRef.value)) {
				const el = triggerRef.value;
				TRIGGER_ELE_EVENTS.forEach((eventName) => {
					const handler = props[eventName];
					if (handler) el.removeEventListener(eventName.slice(2).toLowerCase(), handler, ["onFocus", "onBlur"].includes(eventName));
				});
				triggerRef.value = void 0;
			}
		});
		__expose({ 
		/**
		* @description trigger element
		*/
triggerRef });
		return (_ctx, _cache) => {
			return !__props.virtualTriggering ? (openBlock(), createBlock(unref(OnlyChild), mergeProps({ key: 0 }, _ctx.$attrs, {
				"aria-controls": ariaControls.value,
				"aria-describedby": ariaDescribedby.value,
				"aria-expanded": ariaExpanded.value,
				"aria-haspopup": ariaHaspopup.value
			}), {
				default: withCtx(() => [renderSlot(_ctx.$slots, "default")]),
				_: 3
			}, 16, [
				"aria-controls",
				"aria-describedby",
				"aria-expanded",
				"aria-haspopup"
			])) : createCommentVNode("v-if", true);
		};
	}
});
// node_modules/element-plus/es/components/focus-trap/src/tokens.mjs
var FOCUS_AFTER_TRAPPED = "focus-trap.focus-after-trapped";
var FOCUS_AFTER_RELEASED = "focus-trap.focus-after-released";
var FOCUSOUT_PREVENTED = "focus-trap.focusout-prevented";
var FOCUS_AFTER_TRAPPED_OPTS = {
	cancelable: true,
	bubbles: false
};
var FOCUSOUT_PREVENTED_OPTS = {
	cancelable: true,
	bubbles: false
};
var ON_TRAP_FOCUS_EVT = "focusAfterTrapped";
var ON_RELEASE_FOCUS_EVT = "focusAfterReleased";
var FOCUS_TRAP_INJECTION_KEY = Symbol("elFocusTrap");
// node_modules/element-plus/es/components/focus-trap/src/utils.mjs
var focusReason = /* @__PURE__ */ ref();
var lastUserFocusTimestamp = /* @__PURE__ */ ref(0);
var lastAutomatedFocusTimestamp = /* @__PURE__ */ ref(0);
var focusReasonUserCount = 0;
var obtainAllFocusableElements = (element) => {
	const nodes = [];
	const walker = document.createTreeWalker(element, NodeFilter.SHOW_ELEMENT, { acceptNode: (node) => {
		const isHiddenInput = node.tagName === "INPUT" && node.type === "hidden";
		if (node.disabled || node.hidden || isHiddenInput) return NodeFilter.FILTER_SKIP;
		return node.tabIndex >= 0 || node === document.activeElement ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_SKIP;
	} });
	while (walker.nextNode()) nodes.push(walker.currentNode);
	return nodes;
};
var getVisibleElement = (elements, container) => {
	for (const element of elements) if (!isHidden(element, container)) return element;
};
var isHidden = (element, container) => {
	if (getComputedStyle(element).visibility === "hidden") return true;
	while (element) {
		if (container && element === container) return false;
		if (getComputedStyle(element).display === "none") return true;
		element = element.parentElement;
	}
	return false;
};
var getEdges = (container) => {
	const focusable = obtainAllFocusableElements(container);
	return [getVisibleElement(focusable, container), getVisibleElement(focusable.reverse(), container)];
};
var isSelectable = (element) => {
	return element instanceof HTMLInputElement && "select" in element;
};
var tryFocus = (element, shouldSelect) => {
	if (element) {
		const prevFocusedElement = document.activeElement;
		focusElement(element, { preventScroll: true });
		lastAutomatedFocusTimestamp.value = window.performance.now();
		if (element !== prevFocusedElement && isSelectable(element) && shouldSelect) element.select();
	}
};
function removeFromStack(list, item) {
	const copy = [...list];
	const idx = list.indexOf(item);
	if (idx !== -1) copy.splice(idx, 1);
	return copy;
}
var createFocusableStack = () => {
	let stack = [];
	const push = (layer) => {
		const currentLayer = stack[0];
		if (currentLayer && layer !== currentLayer) currentLayer.pause();
		stack = removeFromStack(stack, layer);
		stack.unshift(layer);
	};
	const remove = (layer) => {
		stack = removeFromStack(stack, layer);
		stack[0]?.resume?.();
	};
	return {
		push,
		remove
	};
};
var focusFirstDescendant = (elements, shouldSelect = false) => {
	const prevFocusedElement = document.activeElement;
	for (const element of elements) {
		tryFocus(element, shouldSelect);
		if (document.activeElement !== prevFocusedElement) return;
	}
};
var focusableStack = createFocusableStack();
var isFocusCausedByUserEvent = () => {
	return lastUserFocusTimestamp.value > lastAutomatedFocusTimestamp.value;
};
var notifyFocusReasonPointer = () => {
	focusReason.value = "pointer";
	lastUserFocusTimestamp.value = window.performance.now();
};
var notifyFocusReasonKeydown = () => {
	focusReason.value = "keyboard";
	lastUserFocusTimestamp.value = window.performance.now();
};
var useFocusReason = () => {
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
var createFocusOutPreventedEvent = (detail) => {
	return new CustomEvent(FOCUSOUT_PREVENTED, {
		...FOCUSOUT_PREVENTED_OPTS,
		detail
	});
};
// node_modules/element-plus/es/utils/dom/event.mjs
var composeEventHandlers = (theirsHandler, oursHandler, { checkForDefaultPrevented = true } = {}) => {
	const handleEvent = (event) => {
		const shouldPrevent = theirsHandler?.(event);
		if (checkForDefaultPrevented === false || !shouldPrevent) return oursHandler?.(event);
	};
	return handleEvent;
};
var getEventCode = (event) => {
	if (event.code && event.code !== "Unidentified") return event.code;
	const key = getEventKey(event);
	if (key) {
		if (Object.values(EVENT_CODE).includes(key)) return key;
		switch (key) {
			case " ": return EVENT_CODE.space;
			default: return "";
		}
	}
	return "";
};
var getEventKey = (event) => {
	let key = event.key && event.key !== "Unidentified" ? event.key : "";
	if (!key && event.type === "keyup" && isAndroid()) {
		const target = event.target;
		key = target.value.charAt(target.selectionStart - 1);
	}
	return key;
};
// node_modules/element-plus/es/hooks/use-escape-keydown/index.mjs
var registeredEscapeHandlers = [];
var cachedHandler = (event) => {
	if (getEventCode(event) === EVENT_CODE.esc) registeredEscapeHandlers.forEach((registeredHandler) => registeredHandler(event));
};
var useEscapeKeydown = (handler) => {
	onMounted(() => {
		if (registeredEscapeHandlers.length === 0) document.addEventListener("keydown", cachedHandler);
		if (isClient) registeredEscapeHandlers.push(handler);
	});
	onBeforeUnmount(() => {
		registeredEscapeHandlers = registeredEscapeHandlers.filter((registeredHandler) => registeredHandler !== handler);
		if (registeredEscapeHandlers.length === 0) {
			if (isClient) document.removeEventListener("keydown", cachedHandler);
		}
	});
};
// node_modules/element-plus/es/components/focus-trap/src/focus-trap.mjs
function _sfc_render$2(_ctx, _cache, $props, $setup, $data, $options) {
	return renderSlot(_ctx.$slots, "default", { handleKeydown: _ctx.onKeydown });
}
// node_modules/element-plus/es/components/focus-trap/index.mjs
var focus_trap_default$1 = /*#__PURE__*/ _plugin_vue_export_helper_default$1(/* @__PURE__ */ defineComponent({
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
	setup(props, { emit }) {
		const forwardRef = /* @__PURE__ */ ref();
		let lastFocusBeforeTrapped;
		let lastFocusAfterTrapped;
		const { focusReason } = useFocusReason();
		useEscapeKeydown((event) => {
			if (props.trapped && !focusLayer.paused) emit("release-requested", event);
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
			if (!props.loop && !props.trapped) return;
			if (focusLayer.paused) return;
			const { altKey, ctrlKey, metaKey, currentTarget, shiftKey } = e;
			const { loop } = props;
			const isTabbing = getEventCode(e) === EVENT_CODE.tab && !altKey && !ctrlKey && !metaKey;
			const currentFocusingEl = document.activeElement;
			if (isTabbing && currentFocusingEl) {
				const container = currentTarget;
				const [first, last] = getEdges(container);
				if (!(first && last)) {
					if (currentFocusingEl === container) {
						const focusoutPreventedEvent = createFocusOutPreventedEvent({ focusReason: focusReason.value });
						emit("focusout-prevented", focusoutPreventedEvent);
						if (!focusoutPreventedEvent.defaultPrevented) e.preventDefault();
					}
				} else if (!shiftKey && currentFocusingEl === last) {
					const focusoutPreventedEvent = createFocusOutPreventedEvent({ focusReason: focusReason.value });
					emit("focusout-prevented", focusoutPreventedEvent);
					if (!focusoutPreventedEvent.defaultPrevented) {
						e.preventDefault();
						if (loop) tryFocus(first, true);
					}
				} else if (shiftKey && [first, container].includes(currentFocusingEl)) {
					const focusoutPreventedEvent = createFocusOutPreventedEvent({ focusReason: focusReason.value });
					emit("focusout-prevented", focusoutPreventedEvent);
					if (!focusoutPreventedEvent.defaultPrevented) {
						e.preventDefault();
						if (loop) tryFocus(last, true);
					}
				}
			}
		};
		provide(FOCUS_TRAP_INJECTION_KEY, {
			focusTrapRef: forwardRef,
			onKeydown
		});
		watch(() => props.focusTrapEl, (focusTrapEl) => {
			if (focusTrapEl) forwardRef.value = focusTrapEl;
		}, { immediate: true });
		watch([forwardRef], ([forwardRef], [oldForwardRef]) => {
			if (forwardRef) {
				forwardRef.addEventListener("keydown", onKeydown);
				forwardRef.addEventListener("focusin", onFocusIn);
				forwardRef.addEventListener("focusout", onFocusOut);
			}
			if (oldForwardRef) {
				oldForwardRef.removeEventListener("keydown", onKeydown);
				oldForwardRef.removeEventListener("focusin", onFocusIn);
				oldForwardRef.removeEventListener("focusout", onFocusOut);
			}
		});
		const trapOnFocus = (e) => {
			emit(ON_TRAP_FOCUS_EVT, e);
		};
		const releaseOnFocus = (e) => emit(ON_RELEASE_FOCUS_EVT, e);
		const onFocusIn = (e) => {
			const trapContainer = unref(forwardRef);
			if (!trapContainer) return;
			const target = e.target;
			const relatedTarget = e.relatedTarget;
			const isFocusedInTrap = target && trapContainer.contains(target);
			if (!props.trapped) {
				if (!(relatedTarget && trapContainer.contains(relatedTarget))) lastFocusBeforeTrapped = relatedTarget;
			}
			if (isFocusedInTrap) emit("focusin", e);
			if (focusLayer.paused) return;
			if (props.trapped) {
				if (isFocusedInTrap) lastFocusAfterTrapped = target;
				else tryFocus(lastFocusAfterTrapped, true);
			}
		};
		const onFocusOut = (e) => {
			const trapContainer = unref(forwardRef);
			if (focusLayer.paused || !trapContainer) return;
			if (props.trapped) {
				const relatedTarget = e.relatedTarget;
				if (!isNil(relatedTarget) && !trapContainer.contains(relatedTarget)) setTimeout(() => {
					if (!focusLayer.paused && props.trapped) {
						const focusoutPreventedEvent = createFocusOutPreventedEvent({ focusReason: focusReason.value });
						emit("focusout-prevented", focusoutPreventedEvent);
						if (!focusoutPreventedEvent.defaultPrevented) tryFocus(lastFocusAfterTrapped, true);
					}
				}, 0);
			} else {
				const target = e.target;
				if (!(target && trapContainer.contains(target))) emit("focusout", e);
			}
		};
		async function startTrap() {
			await nextTick();
			const trapContainer = unref(forwardRef);
			if (trapContainer) {
				focusableStack.push(focusLayer);
				const prevFocusedElement = trapContainer.contains(document.activeElement) ? lastFocusBeforeTrapped : document.activeElement;
				lastFocusBeforeTrapped = prevFocusedElement;
				if (!trapContainer.contains(prevFocusedElement)) {
					const focusEvent = new Event(FOCUS_AFTER_TRAPPED, FOCUS_AFTER_TRAPPED_OPTS);
					trapContainer.addEventListener(FOCUS_AFTER_TRAPPED, trapOnFocus);
					trapContainer.dispatchEvent(focusEvent);
					if (!focusEvent.defaultPrevented) nextTick(() => {
						let focusStartEl = props.focusStartEl;
						if (!isString(focusStartEl)) {
							tryFocus(focusStartEl);
							if (document.activeElement !== focusStartEl) focusStartEl = "first";
						}
						if (focusStartEl === "first") focusFirstDescendant(obtainAllFocusableElements(trapContainer), true);
						if (document.activeElement === prevFocusedElement || focusStartEl === "container") tryFocus(trapContainer);
					});
				}
			}
		}
		function stopTrap() {
			const trapContainer = unref(forwardRef);
			if (trapContainer) {
				trapContainer.removeEventListener(FOCUS_AFTER_TRAPPED, trapOnFocus);
				const releasedEvent = new CustomEvent(FOCUS_AFTER_RELEASED, {
					...FOCUS_AFTER_TRAPPED_OPTS,
					detail: { focusReason: focusReason.value }
				});
				trapContainer.addEventListener(FOCUS_AFTER_RELEASED, releaseOnFocus);
				trapContainer.dispatchEvent(releasedEvent);
				if (!releasedEvent.defaultPrevented && (focusReason.value == "keyboard" || !isFocusCausedByUserEvent() || trapContainer.contains(document.activeElement))) tryFocus(lastFocusBeforeTrapped ?? document.body);
				trapContainer.removeEventListener(FOCUS_AFTER_RELEASED, releaseOnFocus);
				focusableStack.remove(focusLayer);
				lastFocusBeforeTrapped = null;
				lastFocusAfterTrapped = null;
			}
		}
		onMounted(() => {
			if (props.trapped) startTrap();
			watch(() => props.trapped, (trapped) => {
				if (trapped) startTrap();
				else stopTrap();
			});
		});
		onBeforeUnmount(() => {
			if (props.trapped) stopTrap();
			if (forwardRef.value) {
				forwardRef.value.removeEventListener("keydown", onKeydown);
				forwardRef.value.removeEventListener("focusin", onFocusIn);
				forwardRef.value.removeEventListener("focusout", onFocusOut);
				forwardRef.value = void 0;
			}
			lastFocusBeforeTrapped = null;
			lastFocusAfterTrapped = null;
		});
		return { onKeydown };
	}
}), [["render", _sfc_render$2]]);
// node_modules/element-plus/es/components/form/src/constants.mjs
var formContextKey = Symbol("formContextKey");
var formItemContextKey = Symbol("formItemContextKey");
// node_modules/element-plus/es/hooks/use-popper/index.mjs
var usePopper = (referenceElementRef, popperElementRef, opts = {}) => {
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
				{
					name: "applyStyles",
					enabled: false
				}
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
			arrow: { position: "absolute" }
		},
		attributes: {}
	});
	const destroy = () => {
		if (!instanceRef.value) return;
		instanceRef.value.destroy();
		instanceRef.value = void 0;
	};
	watch(options, (newOptions) => {
		const instance = unref(instanceRef);
		if (instance) instance.setOptions(newOptions);
	}, { deep: true });
	watch([referenceElementRef, popperElementRef], ([referenceElement, popperElement]) => {
		destroy();
		if (!referenceElement || !popperElement) return;
		instanceRef.value = wn(referenceElement, popperElement, unref(options));
	});
	onBeforeUnmount(() => {
		destroy();
	});
	return {
		state: computed(() => ({ ...unref(instanceRef)?.state || {} })),
		styles: computed(() => unref(states).styles),
		attributes: computed(() => unref(states).attributes),
		update: () => unref(instanceRef)?.update(),
		forceUpdate: () => unref(instanceRef)?.forceUpdate(),
		instanceRef: computed(() => unref(instanceRef))
	};
};
function deriveState(state) {
	const elements = Object.keys(state.elements);
	return {
		styles: fromPairs(elements.map((element) => [element, state.styles[element] || {}])),
		attributes: fromPairs(elements.map((element) => [element, state.attributes[element]]))
	};
}
// node_modules/element-plus/es/components/popper/src/utils.mjs
var buildPopperOptions = (props, modifiers = []) => {
	const { placement, strategy, popperOptions } = props;
	const options = {
		placement,
		strategy,
		...popperOptions,
		modifiers: [...genModifiers(props), ...modifiers]
	};
	deriveExtraModifiers(options, popperOptions?.modifiers);
	return options;
};
var unwrapMeasurableEl = ($el) => {
	if (!isClient) return;
	return unrefElement($el);
};
function genModifiers(options) {
	const { offset, gpuAcceleration, fallbackPlacements } = options;
	return [
		{
			name: "offset",
			options: { offset: [0, offset ?? 12] }
		},
		{
			name: "preventOverflow",
			options: { padding: {
				top: 0,
				bottom: 0,
				left: 0,
				right: 0
			} }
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
			options: { gpuAcceleration }
		}
	];
}
function deriveExtraModifiers(options, modifiers) {
	if (modifiers) options.modifiers = [...options.modifiers, ...modifiers ?? []];
}
// node_modules/element-plus/es/components/popper/src/composables/use-content.mjs
var DEFAULT_ARROW_OFFSET = 0;
var usePopperContent = (props) => {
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
		const arrowEl = unref(arrowRef);
		const offset = unref(arrowOffset) ?? DEFAULT_ARROW_OFFSET;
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
			...buildPopperOptions(props, [unref(arrowModifier), unref(eventListenerModifier)])
		};
	});
	const computedReference = computed(() => unwrapMeasurableEl(props.referenceEl) || unref(triggerRef));
	const { attributes, state, styles, update, forceUpdate, instanceRef } = usePopper(computedReference, contentRef, options);
	watch(instanceRef, (instance) => popperInstanceRef.value = instance, { flush: "sync" });
	onMounted(() => {
		watch(() => unref(computedReference)?.getBoundingClientRect?.(), () => {
			update();
		});
	});
	let stopResizeObserver;
	watch(() => props.visible, (visible) => {
		stopResizeObserver?.();
		stopResizeObserver = void 0;
		if (visible) stopResizeObserver = useResizeObserver(contentRef, update).stop;
	});
	onBeforeUnmount(() => {
		popperInstanceRef.value = void 0;
		stopResizeObserver?.();
		stopResizeObserver = void 0;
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
// node_modules/element-plus/es/hooks/use-z-index/index.mjs
var initial = { current: 0 };
var zIndex = /* @__PURE__ */ ref(0);
var defaultInitialZIndex = 2e3;
var ZINDEX_INJECTION_KEY = Symbol("elZIndexContextKey");
var zIndexContextKey = Symbol("zIndexContextKey");
var useZIndex = (zIndexOverrides) => {
	const increasingInjection = getCurrentInstance() ? inject(ZINDEX_INJECTION_KEY, initial) : initial;
	const zIndexInjection = zIndexOverrides || (getCurrentInstance() ? inject(zIndexContextKey, void 0) : void 0);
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
	if (!isClient && !inject(ZINDEX_INJECTION_KEY)) debugWarn("ZIndexInjection", `Looks like you are using server rendering, you must provide a z-index provider to ensure the hydration process to be succeed
usage: app.provide(ZINDEX_INJECTION_KEY, { current: 0 })`);
	return {
		initialZIndex,
		currentZIndex,
		nextZIndex
	};
};
// node_modules/element-plus/es/components/popper/src/composables/use-content-dom.mjs
var usePopperContentDOM = (props, { attributes, styles, role }) => {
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
// node_modules/element-plus/es/components/popper/src/composables/use-focus-trap.mjs
var usePopperContentFocusTrap = (props, emit) => {
	const trapped = /* @__PURE__ */ ref(false);
	const focusStartRef = /* @__PURE__ */ ref();
	const onFocusAfterTrapped = () => {
		emit("focus");
	};
	const onFocusAfterReleased = (event) => {
		if (event.detail?.focusReason !== "pointer") {
			focusStartRef.value = "first";
			emit("blur");
		}
	};
	const onFocusInTrap = (event) => {
		if (props.visible && !trapped.value) {
			if (event.target) focusStartRef.value = event.target;
			trapped.value = true;
		}
	};
	const onFocusoutPrevented = (event) => {
		if (!props.trapping) {
			if (event.detail.focusReason === "pointer") event.preventDefault();
			trapped.value = false;
		}
	};
	const onReleaseRequested = () => {
		trapped.value = false;
		emit("close");
	};
	onBeforeUnmount(() => {
		focusStartRef.value = void 0;
	});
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
// node_modules/element-plus/es/components/popper/src/content2.mjs
var content_default$1 = /*@__PURE__*/ defineComponent({
	name: "ElPopperContent",
	__name: "content",
	props: popperContentProps,
	emits: popperContentEmits,
	setup(__props, { expose: __expose, emit: __emit }) {
		const emit = __emit;
		const props = __props;
		const { focusStartRef, trapped, onFocusAfterReleased, onFocusAfterTrapped, onFocusInTrap, onFocusoutPrevented, onReleaseRequested } = usePopperContentFocusTrap(props, emit);
		const { attributes, arrowRef, contentRef, styles, instanceRef, role, update } = usePopperContent(props);
		const { ariaModal, arrowStyle, contentAttrs, contentClass, contentStyle, updateZIndex } = usePopperContentDOM(props, {
			styles,
			attributes,
			role
		});
		const formItemContext = inject(formItemContextKey, void 0);
		provide(POPPER_CONTENT_INJECTION_KEY, {
			arrowStyle,
			arrowRef
		});
		if (formItemContext) provide(formItemContextKey, {
			...formItemContext,
			addInputId: NOOP,
			removeInputId: NOOP
		});
		let triggerTargetAriaStopWatch = void 0;
		const updatePopper = (shouldUpdateZIndex = true) => {
			update();
			shouldUpdateZIndex && updateZIndex();
		};
		const togglePopperAlive = () => {
			updatePopper(false);
			if (props.visible && props.focusOnShow) trapped.value = true;
			else if (props.visible === false) trapped.value = false;
		};
		onMounted(() => {
			watch(() => props.triggerTargetEl, (triggerTargetEl, prevTriggerTargetEl) => {
				triggerTargetAriaStopWatch?.();
				triggerTargetAriaStopWatch = void 0;
				const el = unref(triggerTargetEl || contentRef.value);
				const prevEl = unref(prevTriggerTargetEl || contentRef.value);
				if (isElement$1(el)) triggerTargetAriaStopWatch = watch([
					role,
					() => props.ariaLabel,
					ariaModal,
					() => props.id
				], (watches) => {
					[
						"role",
						"aria-label",
						"aria-modal",
						"id"
					].forEach((key, idx) => {
						isNil(watches[idx]) ? el.removeAttribute(key) : el.setAttribute(key, watches[idx]);
					});
				}, { immediate: true });
				if (prevEl !== el && isElement$1(prevEl)) [
					"role",
					"aria-label",
					"aria-modal",
					"id"
				].forEach((key) => {
					prevEl.removeAttribute(key);
				});
			}, { immediate: true });
			watch(() => props.visible, togglePopperAlive, { immediate: true });
		});
		onBeforeUnmount(() => {
			triggerTargetAriaStopWatch?.();
			triggerTargetAriaStopWatch = void 0;
			contentRef.value = void 0;
		});
		__expose({
			/**
			* @description popper content element
			*/
			popperContentRef: contentRef,
			/**
			* @description popperjs instance
			*/
			popperInstanceRef: instanceRef,
			/**
			* @description method for updating popper
			*/
			updatePopper,
			/**
			* @description content style
			*/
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
				onMouseenter: _cache[0] || (_cache[0] = (e) => _ctx.$emit("mouseenter", e)),
				onMouseleave: _cache[1] || (_cache[1] = (e) => _ctx.$emit("mouseleave", e))
			}), [createVNode(unref(focus_trap_default$1), {
				loop: __props.loop,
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
				default: withCtx(() => [renderSlot(_ctx.$slots, "default")]),
				_: 3
			}, 8, [
				"loop",
				"trapped",
				"focus-trap-el",
				"focus-start-el",
				"onFocusAfterTrapped",
				"onFocusAfterReleased",
				"onFocusin",
				"onFocusoutPrevented",
				"onReleaseRequested"
			])], 16);
		};
	}
});
// node_modules/element-plus/es/components/popper/index.mjs
var ElPopper = withInstall(popper_default);
// node_modules/element-plus/es/components/tooltip/src/utils.mjs
var isTriggerType = (trigger, type) => {
	if (isArray$1(trigger)) return trigger.includes(type);
	return trigger === type;
};
var whenTrigger = (trigger, type, handler) => {
	return (e) => {
		isTriggerType(unref(trigger), type) && handler(e);
	};
};
// node_modules/element-plus/es/components/tooltip/src/trigger2.mjs
var trigger_default = /*@__PURE__*/ defineComponent({
	name: "ElTooltipTrigger",
	__name: "trigger",
	props: useTooltipTriggerProps,
	setup(__props, { expose: __expose }) {
		const props = __props;
		const ns = useNamespace("tooltip");
		const { controlled, id, open, onOpen, onClose, onToggle } = inject(TOOLTIP_INJECTION_KEY, void 0);
		const triggerRef = /* @__PURE__ */ ref(null);
		const stopWhenControlledOrDisabled = () => {
			if (unref(controlled) || props.disabled) return true;
		};
		const trigger = /* @__PURE__ */ toRef(props, "trigger");
		const onMouseenter = composeEventHandlers(stopWhenControlledOrDisabled, whenTrigger(trigger, "hover", (e) => {
			onOpen(e);
			if (props.focusOnTarget && e.target) nextTick(() => {
				focusElement(e.target, { preventScroll: true });
			});
		}));
		const onMouseleave = composeEventHandlers(stopWhenControlledOrDisabled, whenTrigger(trigger, "hover", onClose));
		const onClick = composeEventHandlers(stopWhenControlledOrDisabled, whenTrigger(trigger, "click", (e) => {
			if (e.button === 0) onToggle(e);
		}));
		const onFocus = composeEventHandlers(stopWhenControlledOrDisabled, whenTrigger(trigger, "focus", onOpen));
		const onBlur = composeEventHandlers(stopWhenControlledOrDisabled, whenTrigger(trigger, "focus", onClose));
		const onContextMenu = composeEventHandlers(stopWhenControlledOrDisabled, whenTrigger(trigger, "contextmenu", (e) => {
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
		__expose({ 
		/**
		* @description trigger element
		*/
triggerRef });
		return (_ctx, _cache) => {
			return openBlock(), createBlock(unref(trigger_default$1), {
				id: unref(id),
				"virtual-ref": __props.virtualRef,
				open: unref(open),
				"virtual-triggering": __props.virtualTriggering,
				class: normalizeClass(unref(ns).e("trigger")),
				onBlur: unref(onBlur),
				onClick: unref(onClick),
				onContextmenu: unref(onContextMenu),
				onFocus: unref(onFocus),
				onMouseenter: unref(onMouseenter),
				onMouseleave: unref(onMouseleave),
				onKeydown: unref(onKeydown)
			}, {
				default: withCtx(() => [renderSlot(_ctx.$slots, "default")]),
				_: 3
			}, 8, [
				"id",
				"virtual-ref",
				"open",
				"virtual-triggering",
				"class",
				"onBlur",
				"onClick",
				"onContextmenu",
				"onFocus",
				"onMouseenter",
				"onMouseleave",
				"onKeydown"
			]);
		};
	}
});
// node_modules/element-plus/es/components/tooltip/src/content2.mjs
var content_default = /*@__PURE__*/ defineComponent({
	name: "ElTooltipContent",
	inheritAttrs: false,
	__name: "content",
	props: useTooltipContentProps,
	setup(__props, { expose: __expose }) {
		const props = __props;
		const { selector } = usePopperContainerId();
		const ns = useNamespace("tooltip");
		const contentRef = /* @__PURE__ */ ref();
		const popperContentRef = computedEager(() => contentRef.value?.popperContentRef);
		let stopHandle;
		const { controlled, id, open, trigger, onClose, onOpen, onShow, onHide, onBeforeShow, onBeforeHide } = inject(TOOLTIP_INJECTION_KEY, void 0);
		const transitionClass = computed(() => {
			return props.transition || `${ns.namespace.value}-fade-in-linear`;
		});
		const persistentRef = computed(() => {
			return props.persistent;
		});
		onBeforeUnmount(() => {
			stopHandle?.();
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
		const contentStyle = computed(() => props.style ?? {});
		const ariaHidden = /* @__PURE__ */ ref(true);
		const onTransitionLeave = () => {
			onHide();
			isFocusInsideContent() && focusElement(document.body, { preventScroll: true });
			ariaHidden.value = true;
		};
		const stopWhenControlled = () => {
			if (unref(controlled)) return true;
		};
		const onContentEnter = composeEventHandlers(stopWhenControlled, () => {
			if (props.enterable && isTriggerType(unref(trigger), "hover")) onOpen();
		});
		const onContentLeave = composeEventHandlers(stopWhenControlled, () => {
			if (isTriggerType(unref(trigger), "hover")) onClose();
		});
		const onBeforeEnter = () => {
			contentRef.value?.updatePopper?.();
			onBeforeShow?.();
		};
		const onBeforeLeave = () => {
			onBeforeHide?.();
		};
		const onAfterShow = () => {
			onShow();
		};
		const onBlur = () => {
			if (!props.virtualTriggering) onClose();
		};
		const isFocusInsideContent = (event) => {
			const popperContent = contentRef.value?.popperContentRef;
			const activeElement = event?.relatedTarget || document.activeElement;
			return popperContent?.contains(activeElement);
		};
		watch(() => unref(open), (val) => {
			if (!val) stopHandle?.();
			else {
				ariaHidden.value = false;
				stopHandle = onClickOutside(popperContentRef, () => {
					if (unref(controlled)) return;
					if (castArray(unref(trigger)).every((item) => {
						return item !== "hover" && item !== "focus";
					})) onClose();
				}, { detectIframe: true });
			}
		}, { flush: "post" });
		__expose({
			/**
			* @description el-popper-content component instance
			*/
			contentRef,
			/**
			* @description validate current focus event is trigger inside el-popper-content
			*/
			isFocusInsideContent
		});
		return (_ctx, _cache) => {
			return openBlock(), createBlock(Teleport, {
				disabled: !__props.teleported,
				to: appendTo.value
			}, [shouldRender.value || !ariaHidden.value ? (openBlock(), createBlock(Transition, {
				key: 0,
				name: transitionClass.value,
				appear: !persistentRef.value,
				onAfterLeave: onTransitionLeave,
				onBeforeEnter,
				onAfterEnter: onAfterShow,
				onBeforeLeave,
				persisted: ""
			}, {
				default: withCtx(() => [withDirectives(createVNode(unref(content_default$1), mergeProps({
					id: unref(id),
					ref_key: "contentRef",
					ref: contentRef
				}, _ctx.$attrs, {
					"aria-label": __props.ariaLabel,
					"aria-hidden": ariaHidden.value,
					"boundaries-padding": __props.boundariesPadding,
					"fallback-placements": __props.fallbackPlacements,
					"gpu-acceleration": __props.gpuAcceleration,
					offset: __props.offset,
					placement: __props.placement,
					"popper-options": __props.popperOptions,
					"arrow-offset": __props.arrowOffset,
					strategy: __props.strategy,
					effect: __props.effect,
					enterable: __props.enterable,
					pure: __props.pure,
					"popper-class": __props.popperClass,
					"popper-style": [__props.popperStyle, contentStyle.value],
					"reference-el": __props.referenceEl,
					"trigger-target-el": __props.triggerTargetEl,
					visible: shouldShow.value,
					"z-index": __props.zIndex,
					loop: __props.loop,
					onMouseenter: unref(onContentEnter),
					onMouseleave: unref(onContentLeave),
					onBlur,
					onClose: unref(onClose)
				}), {
					default: withCtx(() => [renderSlot(_ctx.$slots, "default")]),
					_: 3
				}, 16, [
					"id",
					"aria-label",
					"aria-hidden",
					"boundaries-padding",
					"fallback-placements",
					"gpu-acceleration",
					"offset",
					"placement",
					"popper-options",
					"arrow-offset",
					"strategy",
					"effect",
					"enterable",
					"pure",
					"popper-class",
					"popper-style",
					"reference-el",
					"trigger-target-el",
					"visible",
					"z-index",
					"loop",
					"onMouseenter",
					"onMouseleave",
					"onClose"
				]), [[vShow, shouldShow.value]])]),
				_: 3
			}, 8, ["name", "appear"])) : createCommentVNode("v-if", true)], 8, ["disabled", "to"]);
		};
	}
});
// node_modules/element-plus/es/components/tooltip/src/tooltip.vue_vue_type_script_setup_true_lang.mjs
var _hoisted_1$12 = ["innerHTML"];
var _hoisted_2$9 = { key: 1 };
// node_modules/element-plus/es/components/tooltip/index.mjs
var ElTooltip = withInstall(/*@__PURE__*/ defineComponent({
	name: "ElTooltip",
	__name: "tooltip",
	props: useTooltipProps,
	emits: tooltipEmits,
	setup(__props, { expose: __expose, emit: __emit }) {
		const props = __props;
		const emit = __emit;
		usePopperContainer();
		const ns = useNamespace("tooltip");
		const id = useId();
		const popperRef = /* @__PURE__ */ ref();
		const contentRef = /* @__PURE__ */ ref();
		const updatePopper = () => {
			const popperComponent = unref(popperRef);
			if (popperComponent) popperComponent.popperInstanceRef?.update();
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
				if (unref(open)) onClose(event);
				else onOpen(event);
			},
			onShow: () => {
				emit("show", toggleReason.value);
			},
			onHide: () => {
				emit("hide", toggleReason.value);
			},
			onBeforeShow: () => {
				emit("before-show", toggleReason.value);
			},
			onBeforeHide: () => {
				emit("before-hide", toggleReason.value);
			},
			updatePopper
		});
		watch(() => props.disabled, (disabled) => {
			if (disabled && open.value) open.value = false;
			if (!disabled && isBoolean(props.visible)) open.value = props.visible;
		});
		const isFocusInsideContent = (event) => {
			return contentRef.value?.isFocusInsideContent(event);
		};
		onDeactivated(() => open.value && hide());
		onBeforeUnmount(() => {
			toggleReason.value = void 0;
		});
		__expose({
			/**
			* @description el-popper component instance
			*/
			popperRef,
			/**
			* @description el-tooltip-content component instance
			*/
			contentRef,
			/**
			* @description validate current focus event is trigger inside el-tooltip-content
			*/
			isFocusInsideContent,
			/**
			* @description update el-popper component instance
			*/
			updatePopper,
			/**
			* @description expose onOpen function to mange el-tooltip open state
			*/
			onOpen,
			/**
			* @description expose onClose function to manage el-tooltip close state
			*/
			onClose,
			/**
			* @description expose hide function
			*/
			hide
		});
		return (_ctx, _cache) => {
			return openBlock(), createBlock(unref(ElPopper), {
				ref_key: "popperRef",
				ref: popperRef,
				role: __props.role
			}, {
				default: withCtx(() => [createVNode(trigger_default, {
					disabled: __props.disabled,
					trigger: __props.trigger,
					"trigger-keys": __props.triggerKeys,
					"virtual-ref": __props.virtualRef,
					"virtual-triggering": __props.virtualTriggering,
					"focus-on-target": __props.focusOnTarget
				}, {
					default: withCtx(() => [_ctx.$slots.default ? renderSlot(_ctx.$slots, "default", { key: 0 }) : createCommentVNode("v-if", true)]),
					_: 3
				}, 8, [
					"disabled",
					"trigger",
					"trigger-keys",
					"virtual-ref",
					"virtual-triggering",
					"focus-on-target"
				]), createVNode(content_default, {
					ref_key: "contentRef",
					ref: contentRef,
					"aria-label": __props.ariaLabel,
					"boundaries-padding": __props.boundariesPadding,
					content: __props.content,
					disabled: __props.disabled,
					effect: __props.effect,
					enterable: __props.enterable,
					"fallback-placements": __props.fallbackPlacements,
					"hide-after": __props.hideAfter,
					"gpu-acceleration": __props.gpuAcceleration,
					offset: __props.offset,
					persistent: __props.persistent,
					"popper-class": kls.value,
					"popper-style": __props.popperStyle,
					placement: __props.placement,
					"popper-options": __props.popperOptions,
					"arrow-offset": __props.arrowOffset,
					pure: __props.pure,
					"raw-content": __props.rawContent,
					"reference-el": __props.referenceEl,
					"trigger-target-el": __props.triggerTargetEl,
					"show-after": __props.showAfter,
					strategy: __props.strategy,
					teleported: __props.teleported,
					transition: __props.transition,
					"virtual-triggering": __props.virtualTriggering,
					"z-index": __props.zIndex,
					"append-to": __props.appendTo,
					loop: __props.loop
				}, {
					default: withCtx(() => [renderSlot(_ctx.$slots, "content", {}, () => [__props.rawContent ? (openBlock(), createElementBlock("span", {
						key: 0,
						innerHTML: __props.content
					}, null, 8, _hoisted_1$12)) : (openBlock(), createElementBlock("span", _hoisted_2$9, toDisplayString(__props.content), 1))]), __props.showArrow ? (openBlock(), createBlock(unref(arrow_default), { key: 0 })) : createCommentVNode("v-if", true)]),
					_: 3
				}, 8, [
					"aria-label",
					"boundaries-padding",
					"content",
					"disabled",
					"effect",
					"enterable",
					"fallback-placements",
					"hide-after",
					"gpu-acceleration",
					"offset",
					"persistent",
					"popper-class",
					"popper-style",
					"placement",
					"popper-options",
					"arrow-offset",
					"pure",
					"raw-content",
					"reference-el",
					"trigger-target-el",
					"show-after",
					"strategy",
					"teleported",
					"transition",
					"virtual-triggering",
					"z-index",
					"append-to",
					"loop"
				])]),
				_: 3
			}, 8, ["role"]);
		};
	}
}));
// node_modules/element-plus/es/components/scrollbar/src/util.mjs
var BAR_MAP = {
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
var renderThumbStyle = ({ move, size, bar }) => ({
	[bar.size]: size,
	transform: `translate${bar.axis}(${move}%)`
});
// node_modules/element-plus/es/components/scrollbar/src/thumb.mjs
/**
* @deprecated Removed after 3.0.0, Use `ThumbProps` instead.
*/
var thumbProps = buildProps({
	vertical: Boolean,
	size: String,
	move: Number,
	ratio: {
		type: Number,
		required: true
	},
	always: Boolean
});
// node_modules/element-plus/es/components/scrollbar/src/constants.mjs
var scrollbarContextKey = Symbol("scrollbarContextKey");
// node_modules/element-plus/es/utils/numbers.mjs
/**
* Due to browser rendering and calculation precision loss issues,
* boundary checks cannot be based solely on value equality;
* a certain range of fluctuation is permissible.
*/
function isGreaterThan(a, b, epsilon = .03) {
	return a - b > epsilon;
}
// node_modules/element-plus/es/components/scrollbar/src/bar.mjs
/**
* @deprecated Removed after 3.0.0, Use `BarProps` instead.
*/
var barProps = buildProps({
	always: {
		type: Boolean,
		default: true
	},
	minSize: {
		type: Number,
		required: true
	}
});
// node_modules/@floating-ui/utils/dist/floating-ui.utils.mjs
var min = Math.min;
var max = Math.max;
var round = Math.round;
var createCoords = (v) => ({
	x: v,
	y: v
});
function rectToClientRect(rect) {
	const { x, y, width, height } = rect;
	return {
		width,
		height,
		top: y,
		left: x,
		right: x + width,
		bottom: y + height,
		x,
		y
	};
}
// node_modules/@floating-ui/utils/dist/floating-ui.utils.dom.mjs
function hasWindow() {
	return typeof window !== "undefined";
}
function getNodeName(node) {
	if (isNode(node)) return (node.nodeName || "").toLowerCase();
	return "#document";
}
function getWindow(node) {
	var _node$ownerDocument;
	return (node == null || (_node$ownerDocument = node.ownerDocument) == null ? void 0 : _node$ownerDocument.defaultView) || window;
}
function getDocumentElement(node) {
	var _ref;
	return (_ref = (isNode(node) ? node.ownerDocument : node.document) || window.document) == null ? void 0 : _ref.documentElement;
}
function isNode(value) {
	if (!hasWindow()) return false;
	return value instanceof Node || value instanceof getWindow(value).Node;
}
function isElement(value) {
	if (!hasWindow()) return false;
	return value instanceof Element || value instanceof getWindow(value).Element;
}
function isHTMLElement(value) {
	if (!hasWindow()) return false;
	return value instanceof HTMLElement || value instanceof getWindow(value).HTMLElement;
}
function isShadowRoot(value) {
	if (!hasWindow() || typeof ShadowRoot === "undefined") return false;
	return value instanceof ShadowRoot || value instanceof getWindow(value).ShadowRoot;
}
function isOverflowElement(element) {
	const { overflow, overflowX, overflowY, display } = getComputedStyle$1(element);
	return /auto|scroll|overlay|hidden|clip/.test(overflow + overflowY + overflowX) && display !== "inline" && display !== "contents";
}
function isTableElement(element) {
	return /^(table|td|th)$/.test(getNodeName(element));
}
var topLayerSelectors = [":popover-open", ":modal"];
function isTopLayer(element) {
	if (typeof element.matches !== "function") return false;
	for (let i = 0; i < topLayerSelectors.length;) try {
		if (element.matches(topLayerSelectors[i])) return true;
		i++;
	} catch (_e) {
		topLayerSelectors.splice(i, 1);
	}
	return false;
}
var willChangeRe = /transform|translate|scale|rotate|perspective|filter/;
var containRe = /paint|layout|strict|content/;
var isNotNone = (value) => !!value && value !== "none";
var isWebKitValue;
function isContainingBlock(elementOrCss) {
	const css = isElement(elementOrCss) ? getComputedStyle$1(elementOrCss) : elementOrCss;
	return isNotNone(css.transform) || isNotNone(css.translate) || isNotNone(css.scale) || isNotNone(css.rotate) || isNotNone(css.perspective) || !isWebKit() && (isNotNone(css.backdropFilter) || isNotNone(css.filter)) || willChangeRe.test(css.willChange || "") || containRe.test(css.contain || "");
}
function getContainingBlock(element) {
	let currentNode = getParentNode(element);
	while (isHTMLElement(currentNode) && !isLastTraversableNode(currentNode)) {
		if (isContainingBlock(currentNode)) return currentNode;
		else if (isTopLayer(currentNode)) return null;
		currentNode = getParentNode(currentNode);
	}
	return null;
}
function isWebKit() {
	if (isWebKitValue == null) isWebKitValue = typeof CSS !== "undefined" && CSS.supports && CSS.supports("-webkit-backdrop-filter", "none");
	return isWebKitValue;
}
function isLastTraversableNode(node) {
	return /^(html|body|#document)$/.test(getNodeName(node));
}
function getComputedStyle$1(element) {
	return getWindow(element).getComputedStyle(element);
}
function getNodeScroll(element) {
	if (isElement(element)) return {
		scrollLeft: element.scrollLeft,
		scrollTop: element.scrollTop
	};
	return {
		scrollLeft: element.scrollX,
		scrollTop: element.scrollY
	};
}
function getParentNode(node) {
	if (getNodeName(node) === "html") return node;
	const result = node.assignedSlot || node.parentNode || isShadowRoot(node) && node.host || getDocumentElement(node);
	return isShadowRoot(result) ? result.host : result;
}
function getNearestOverflowAncestor(node) {
	const parentNode = getParentNode(node);
	if (isLastTraversableNode(parentNode)) return (node.ownerDocument || node).body || getDocumentElement(node);
	if (isHTMLElement(parentNode) && isOverflowElement(parentNode)) return parentNode;
	return getNearestOverflowAncestor(parentNode);
}
function getOverflowAncestors(node, list, traverseIframes) {
	var _node$ownerDocument2;
	if (list === void 0) list = [];
	if (traverseIframes === void 0) traverseIframes = true;
	const scrollableAncestor = getNearestOverflowAncestor(node);
	const isBody = scrollableAncestor === ((_node$ownerDocument2 = node.ownerDocument) == null ? void 0 : _node$ownerDocument2.body) || scrollableAncestor === getDocumentElement(node);
	const win = getWindow(scrollableAncestor);
	if (isBody) {
		const frameElement = getFrameElement(win);
		return list.concat(win, win.visualViewport || [], scrollableAncestor && isOverflowElement(scrollableAncestor) ? scrollableAncestor : [], frameElement && traverseIframes ? getOverflowAncestors(frameElement) : []);
	} else return list.concat(scrollableAncestor, getOverflowAncestors(scrollableAncestor, [], traverseIframes));
}
function getFrameElement(win) {
	return win.parent && Object.getPrototypeOf(win.parent) ? win.frameElement : null;
}
// node_modules/@floating-ui/dom/dist/floating-ui.dom.mjs
function getCssDimensions(element) {
	const css = getComputedStyle$1(element);
	let width = parseFloat(css.width) || 0;
	let height = parseFloat(css.height) || 0;
	const hasOffset = isHTMLElement(element);
	const offsetWidth = hasOffset ? element.offsetWidth : width;
	const offsetHeight = hasOffset ? element.offsetHeight : height;
	const shouldFallback = round(width) !== offsetWidth || round(height) !== offsetHeight;
	if (shouldFallback) {
		width = offsetWidth;
		height = offsetHeight;
	}
	return {
		width,
		height,
		$: shouldFallback
	};
}
function unwrapElement(element) {
	return !isElement(element) ? element.contextElement : element;
}
function getScale(element) {
	const domElement = unwrapElement(element);
	if (!isHTMLElement(domElement)) return createCoords(1);
	const rect = domElement.getBoundingClientRect();
	const { width, height, $ } = getCssDimensions(domElement);
	const x = ($ ? round(rect.width) : rect.width) / width;
	const y = ($ ? round(rect.height) : rect.height) / height;
	return {
		x: x && Number.isFinite(x) ? x : 1,
		y: y && Number.isFinite(y) ? y : 1
	};
}
var noOffsets = /*#__PURE__*/ createCoords(0);
function getVisualOffsets(element) {
	const win = getWindow(element);
	if (!isWebKit() || !win.visualViewport) return noOffsets;
	return {
		x: win.visualViewport.offsetLeft,
		y: win.visualViewport.offsetTop
	};
}
function shouldAddVisualOffsets(element, isFixed, floatingOffsetParent) {
	if (isFixed === void 0) isFixed = false;
	return !!floatingOffsetParent && isFixed && floatingOffsetParent === getWindow(element);
}
function getBoundingClientRect(element, includeScale, isFixedStrategy, offsetParent) {
	if (includeScale === void 0) includeScale = false;
	if (isFixedStrategy === void 0) isFixedStrategy = false;
	const clientRect = element.getBoundingClientRect();
	const domElement = unwrapElement(element);
	const scale = includeScale && (!offsetParent || isElement(offsetParent)) ? getScale(offsetParent || element) : createCoords(1);
	const visualOffsets = shouldAddVisualOffsets(domElement, isFixedStrategy, offsetParent) ? getVisualOffsets(domElement) : createCoords(0);
	let x = (clientRect.left + visualOffsets.x) / scale.x;
	let y = (clientRect.top + visualOffsets.y) / scale.y;
	let width = clientRect.width / scale.x;
	let height = clientRect.height / scale.y;
	if (domElement && offsetParent) {
		const win = getWindow(domElement);
		const offsetWin = isElement(offsetParent) ? getWindow(offsetParent) : offsetParent;
		let currentWin = win;
		let currentIFrame = getFrameElement(currentWin);
		while (currentIFrame && offsetWin !== currentWin) {
			const iframeScale = getScale(currentIFrame);
			const iframeRect = currentIFrame.getBoundingClientRect();
			const css = getComputedStyle$1(currentIFrame);
			const left = iframeRect.left + (currentIFrame.clientLeft + parseFloat(css.paddingLeft)) * iframeScale.x;
			const top = iframeRect.top + (currentIFrame.clientTop + parseFloat(css.paddingTop)) * iframeScale.y;
			x *= iframeScale.x;
			y *= iframeScale.y;
			width *= iframeScale.x;
			height *= iframeScale.y;
			x += left;
			y += top;
			currentWin = getWindow(currentIFrame);
			currentIFrame = getFrameElement(currentWin);
		}
	}
	return rectToClientRect({
		width,
		height,
		x,
		y
	});
}
function getCurrentCSSZoom(element) {
	return element.currentCSSZoom || 1;
}
function getWindowScrollBarX(html, rect) {
	if (rect === void 0) rect = html.getBoundingClientRect();
	return rect.left + html.scrollLeft;
}
function getHTMLOffset(documentElement, scroll) {
	const htmlRect = documentElement.getBoundingClientRect();
	return {
		x: htmlRect.left + scroll.scrollLeft - getWindowScrollBarX(documentElement, htmlRect),
		y: htmlRect.top + scroll.scrollTop
	};
}
function convertOffsetParentRelativeRectToViewportRelativeRect(_ref) {
	let { elements, rect, offsetParent, strategy } = _ref;
	const isFixed = strategy === "fixed";
	const documentElement = getDocumentElement(offsetParent);
	if (offsetParent === documentElement) return rect;
	let scroll = {
		scrollLeft: 0,
		scrollTop: 0
	};
	let scale = createCoords(1);
	let offsetX = 0;
	let offsetY = 0;
	const isOffsetParentAnHTMLElement = isHTMLElement(offsetParent);
	if (isOffsetParentAnHTMLElement || !isFixed) {
		if (getNodeName(offsetParent) !== "body" || isOverflowElement(documentElement)) scroll = getNodeScroll(offsetParent);
		if (isOffsetParentAnHTMLElement) {
			const offsetRect = getBoundingClientRect(offsetParent);
			scale = getScale(offsetParent);
			offsetX = offsetRect.x + offsetParent.clientLeft * scale.x;
			offsetY = offsetRect.y + offsetParent.clientTop * scale.y;
		}
	}
	const htmlOffset = !isOffsetParentAnHTMLElement && !isFixed ? getHTMLOffset(documentElement, scroll) : createCoords(0);
	if (!isElement(offsetParent) && elements) scale = createCoords(getCurrentCSSZoom(elements.floating));
	return {
		width: rect.width * scale.x,
		height: rect.height * scale.y,
		x: rect.x * scale.x - scroll.scrollLeft * (isOffsetParentAnHTMLElement ? scale.x : 1) + offsetX + htmlOffset.x,
		y: rect.y * scale.y - scroll.scrollTop * (isOffsetParentAnHTMLElement ? scale.y : 1) + offsetY + htmlOffset.y
	};
}
function getClientRects(element) {
	return element.getClientRects ? Array.from(element.getClientRects()) : [];
}
function getDocumentRect(html) {
	const scroll = getNodeScroll(html);
	const body = html.ownerDocument.body || html;
	const width = max(html.scrollWidth, html.clientWidth, body.scrollWidth, body.clientWidth);
	const height = max(html.scrollHeight, html.clientHeight, body.scrollHeight, body.clientHeight);
	let x = -scroll.scrollLeft + getWindowScrollBarX(html);
	const y = -scroll.scrollTop;
	if (getComputedStyle$1(body).direction === "rtl") x += max(html.clientWidth, body.clientWidth) - width;
	return {
		width,
		height,
		x,
		y
	};
}
var SCROLLBAR_MAX = 25;
function getViewportRect(element, strategy, rootBoundary) {
	if (rootBoundary === void 0) rootBoundary = "viewport";
	const isLayoutViewport = rootBoundary === "layoutViewport";
	const win = getWindow(element);
	const html = getDocumentElement(element);
	const visualViewport = win.visualViewport;
	let width = html.clientWidth;
	let height = html.clientHeight;
	let x = 0;
	let y = 0;
	if (visualViewport) {
		const layoutRelativeClientCoords = !isWebKit() || strategy === "fixed";
		if (isLayoutViewport) {
			if (!layoutRelativeClientCoords) {
				x = -visualViewport.offsetLeft;
				y = -visualViewport.offsetTop;
			}
		} else {
			width = visualViewport.width;
			height = visualViewport.height;
			if (layoutRelativeClientCoords) {
				x = visualViewport.offsetLeft;
				y = visualViewport.offsetTop;
			}
		}
	}
	const windowScrollbarX = getWindowScrollBarX(html, html.getBoundingClientRect());
	const reservedWidth = win.document.compatMode === "BackCompat" ? width - html.clientWidth : html.clientWidth - html.offsetWidth * getCurrentCSSZoom(html);
	if (windowScrollbarX <= 0 && reservedWidth > 0 && reservedWidth / getCurrentCSSZoom(html.ownerDocument.body || html) <= SCROLLBAR_MAX) {
		const scrollbarGutter = getComputedStyle$1(html).scrollbarGutter;
		if (scrollbarGutter && scrollbarGutter !== "auto") width -= reservedWidth;
	}
	return {
		width,
		height,
		x,
		y
	};
}
function getInnerBoundingClientRect(element, strategy) {
	const clientRect = getBoundingClientRect(element, true, strategy === "fixed");
	const top = clientRect.top + element.clientTop;
	const left = clientRect.left + element.clientLeft;
	const scale = getScale(element);
	return {
		width: element.clientWidth * scale.x,
		height: element.clientHeight * scale.y,
		x: left * scale.x,
		y: top * scale.y
	};
}
function getClientRectFromClippingAncestor(element, clippingAncestor, strategy) {
	let rect;
	if (clippingAncestor === "viewport" || clippingAncestor === "layoutViewport") rect = getViewportRect(element, strategy, clippingAncestor);
	else if (clippingAncestor === "document") rect = getDocumentRect(getDocumentElement(element));
	else if (isElement(clippingAncestor)) rect = getInnerBoundingClientRect(clippingAncestor, strategy);
	else {
		const visualOffsets = getVisualOffsets(element);
		rect = {
			x: clippingAncestor.x - visualOffsets.x,
			y: clippingAncestor.y - visualOffsets.y,
			width: clippingAncestor.width,
			height: clippingAncestor.height
		};
	}
	return rectToClientRect(rect);
}
function getClippingElementAncestors(element, cache) {
	const cachedResult = cache.get(element);
	if (cachedResult) return cachedResult;
	let result = getOverflowAncestors(element, [], false).filter((el) => isElement(el) && !isLastTraversableNode(el));
	let lastKeptComputedStyle = null;
	const elementIsFixed = getComputedStyle$1(element).position === "fixed";
	let currentNode = elementIsFixed ? getParentNode(element) : element;
	while (isElement(currentNode) && !isLastTraversableNode(currentNode)) {
		const computedStyle = getComputedStyle$1(currentNode);
		const currentNodeIsContaining = isContainingBlock(currentNode);
		const lastPosition = lastKeptComputedStyle ? lastKeptComputedStyle.position : elementIsFixed ? "fixed" : "";
		if (!currentNodeIsContaining && (lastPosition === "fixed" || lastPosition === "absolute" && computedStyle.position === "static")) result = result.filter((ancestor) => ancestor !== currentNode);
		else lastKeptComputedStyle = computedStyle;
		if (isTopLayer(currentNode)) {
			const externalAncestors = getOverflowAncestors(currentNode, [], false);
			result = result.filter((ancestor) => !externalAncestors.includes(ancestor));
			break;
		}
		currentNode = getParentNode(currentNode);
	}
	cache.set(element, result);
	return result;
}
function getClippingRect(_ref) {
	let { element, boundary, rootBoundary, strategy } = _ref;
	const clippingAncestors = [...boundary === "clippingAncestors" ? isTopLayer(element) ? [] : getClippingElementAncestors(element, this._c) : [].concat(boundary), rootBoundary];
	const firstRect = getClientRectFromClippingAncestor(element, clippingAncestors[0], strategy);
	let top = firstRect.top;
	let right = firstRect.right;
	let bottom = firstRect.bottom;
	let left = firstRect.left;
	for (let i = 1; i < clippingAncestors.length; i++) {
		const rect = getClientRectFromClippingAncestor(element, clippingAncestors[i], strategy);
		top = max(rect.top, top);
		right = min(rect.right, right);
		bottom = min(rect.bottom, bottom);
		left = max(rect.left, left);
	}
	return {
		width: right - left,
		height: bottom - top,
		x: left,
		y: top
	};
}
function getDimensions(element) {
	const { width, height } = getCssDimensions(element);
	return {
		width,
		height
	};
}
function getRectRelativeToOffsetParent(element, offsetParent, strategy, floating) {
	const isOffsetParentAnHTMLElement = isHTMLElement(offsetParent);
	const documentElement = getDocumentElement(offsetParent);
	const isFixed = strategy === "fixed";
	const rect = getBoundingClientRect(element, true, isFixed, offsetParent);
	let scroll = {
		scrollLeft: 0,
		scrollTop: 0
	};
	let offsetX = 0;
	let offsetY = 0;
	if (isOffsetParentAnHTMLElement || !isFixed) {
		if (getNodeName(offsetParent) !== "body" || isOverflowElement(documentElement)) scroll = getNodeScroll(offsetParent);
		if (isOffsetParentAnHTMLElement) {
			const offsetRect = getBoundingClientRect(offsetParent, true, isFixed, offsetParent);
			offsetX = offsetRect.x + offsetParent.clientLeft;
			offsetY = offsetRect.y + offsetParent.clientTop;
		}
	}
	if (!isOffsetParentAnHTMLElement) offsetX = getWindowScrollBarX(documentElement);
	const htmlOffset = !isOffsetParentAnHTMLElement && !isFixed ? getHTMLOffset(documentElement, scroll) : createCoords(0);
	const zoom = isElement(offsetParent) ? 1 : getCurrentCSSZoom(floating);
	return {
		x: (rect.left + scroll.scrollLeft - offsetX - htmlOffset.x) / zoom,
		y: (rect.top + scroll.scrollTop - offsetY - htmlOffset.y) / zoom,
		width: rect.width / zoom,
		height: rect.height / zoom
	};
}
function isStaticPositioned(element) {
	return getComputedStyle$1(element).position === "static";
}
function getTrueOffsetParent(element, polyfill) {
	if (!isHTMLElement(element) || getComputedStyle$1(element).position === "fixed") return null;
	if (polyfill) return polyfill(element);
	let rawOffsetParent = element.offsetParent;
	if (getDocumentElement(element) === rawOffsetParent) rawOffsetParent = rawOffsetParent.ownerDocument.body;
	return rawOffsetParent;
}
function getOffsetParent(element, polyfill) {
	const win = getWindow(element);
	if (isTopLayer(element)) return win;
	if (!isHTMLElement(element)) {
		let svgOffsetParent = getParentNode(element);
		while (svgOffsetParent && !isLastTraversableNode(svgOffsetParent)) {
			if (isElement(svgOffsetParent) && !isStaticPositioned(svgOffsetParent)) return svgOffsetParent;
			svgOffsetParent = getParentNode(svgOffsetParent);
		}
		return win;
	}
	let offsetParent = getTrueOffsetParent(element, polyfill);
	while (offsetParent && isTableElement(offsetParent) && isStaticPositioned(offsetParent)) offsetParent = getTrueOffsetParent(offsetParent, polyfill);
	if (offsetParent && isLastTraversableNode(offsetParent) && isStaticPositioned(offsetParent) && !isContainingBlock(offsetParent)) return win;
	return offsetParent || getContainingBlock(element) || win;
}
var getElementRects = async function(data) {
	const getOffsetParentFn = this.getOffsetParent || getOffsetParent;
	const floatingDimensions = await (0, this.getDimensions)(data.floating);
	return {
		reference: getRectRelativeToOffsetParent(data.reference, await getOffsetParentFn(data.floating), data.strategy, data.floating),
		floating: {
			x: 0,
			y: 0,
			width: floatingDimensions.width,
			height: floatingDimensions.height
		}
	};
};
function isRTL(element) {
	return getComputedStyle$1(element).direction === "rtl";
}
var platform = {
	convertOffsetParentRelativeRectToViewportRelativeRect,
	getDocumentElement,
	getClippingRect,
	getOffsetParent,
	getElementRects,
	getClientRects,
	getDimensions,
	getScale,
	isElement,
	isRTL
};
// node_modules/element-plus/es/components/scrollbar/src/thumb.vue_vue_type_script_setup_true_lang.mjs
var COMPONENT_NAME$3 = "Thumb";
// node_modules/element-plus/es/components/scrollbar/src/thumb2.mjs
var thumb_default = /*@__PURE__*/ defineComponent({
	__name: "thumb",
	props: thumbProps,
	setup(__props) {
		const props = __props;
		const scrollbar = inject(scrollbarContextKey);
		const ns = useNamespace("scrollbar");
		if (!scrollbar) throwError(COMPONENT_NAME$3, "can not inject scrollbar context");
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
		const getScale = () => {
			const { x, y } = platform.getScale(instance.value);
			return props.vertical ? y : x;
		};
		const clickThumbHandler = (e) => {
			e.stopPropagation();
			if (e.ctrlKey || [1, 2].includes(e.button)) return;
			window.getSelection()?.removeAllRanges();
			startDrag(e);
			const el = e.currentTarget;
			if (!el) return;
			thumbState.value[bar.value.axis] = el[bar.value.offset] - (e[bar.value.client] - el.getBoundingClientRect()[bar.value.direction]) / getScale();
		};
		const clickTrackHandler = (e) => {
			if (!thumb.value || !instance.value || !scrollbar.wrapElement) return;
			const thumbPositionPercentage = (Math.abs(e.target.getBoundingClientRect()[bar.value.direction] - e[bar.value.client]) / getScale() - thumb.value[bar.value.offset] / 2) * 100 * offsetRatio.value / instance.value[bar.value.offset];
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
			if (!instance.value || !thumb.value) return;
			if (cursorDown === false) return;
			const prevPage = thumbState.value[bar.value.axis];
			if (!prevPage) return;
			const thumbPositionPercentage = ((e[bar.value.client] - instance.value.getBoundingClientRect()[bar.value.direction]) / getScale() - (thumb.value[bar.value.offset] - prevPage)) * 100 * offsetRatio.value / instance.value[bar.value.offset];
			if (bar.value.scroll === "scrollLeft") scrollbar.wrapElement[bar.value.scroll] = thumbPositionPercentage * baseScrollWidth / 100;
			else scrollbar.wrapElement[bar.value.scroll] = thumbPositionPercentage * baseScrollHeight / 100;
		};
		const mouseUpDocumentHandler = () => {
			cursorDown = false;
			thumbState.value[bar.value.axis] = 0;
			document.removeEventListener("mousemove", mouseMoveDocumentHandler);
			document.removeEventListener("mouseup", mouseUpDocumentHandler);
			restoreOnselectstart();
			if (cursorLeave) visible.value = false;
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
			if (document.onselectstart !== originalOnSelectStart) document.onselectstart = originalOnSelectStart;
		};
		useEventListener(/* @__PURE__ */ toRef(scrollbar, "scrollbarElement"), "mousemove", mouseMoveScrollbarHandler);
		useEventListener(/* @__PURE__ */ toRef(scrollbar, "scrollbarElement"), "mouseleave", mouseLeaveScrollbarHandler);
		return (_ctx, _cache) => {
			return openBlock(), createBlock(Transition, {
				name: unref(ns).b("fade"),
				persisted: ""
			}, {
				default: withCtx(() => [withDirectives(createBaseVNode("div", {
					ref_key: "instance",
					ref: instance,
					class: normalizeClass([unref(ns).e("bar"), unref(ns).is(bar.value.key)]),
					onMousedown: clickTrackHandler,
					onClick: _cache[0] || (_cache[0] = withModifiers(() => {}, ["stop"]))
				}, [createBaseVNode("div", {
					ref_key: "thumb",
					ref: thumb,
					class: normalizeClass(unref(ns).e("thumb")),
					style: normalizeStyle(thumbStyle.value),
					onMousedown: clickThumbHandler
				}, null, 38)], 34), [[vShow, __props.always || visible.value]])]),
				_: 1
			}, 8, ["name"]);
		};
	}
});
// node_modules/element-plus/es/components/scrollbar/src/bar2.mjs
var bar_default = /*@__PURE__*/ defineComponent({
	__name: "bar",
	props: barProps,
	setup(__props, { expose: __expose }) {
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
				const offsetHeight = wrap.offsetHeight - 4;
				const offsetWidth = wrap.offsetWidth - 4;
				moveY.value = wrap.scrollTop * 100 / offsetHeight * ratioY.value;
				moveX.value = wrap.scrollLeft * 100 / offsetWidth * ratioX.value;
			}
		};
		const update = () => {
			const wrap = scrollbar?.wrapElement;
			if (!wrap) return;
			const offsetHeight = wrap.offsetHeight - 4;
			const offsetWidth = wrap.offsetWidth - 4;
			const originalHeight = offsetHeight ** 2 / wrap.scrollHeight;
			const originalWidth = offsetWidth ** 2 / wrap.scrollWidth;
			const height = Math.max(originalHeight, props.minSize);
			const width = Math.max(originalWidth, props.minSize);
			ratioY.value = originalHeight / (offsetHeight - originalHeight) / (height / (offsetHeight - height));
			ratioX.value = originalWidth / (offsetWidth - originalWidth) / (width / (offsetWidth - width));
			sizeHeight.value = height + 4 < offsetHeight ? `${height}px` : "";
			sizeWidth.value = width + 4 < offsetWidth ? `${width}px` : "";
		};
		__expose({
			handleScroll,
			update
		});
		return (_ctx, _cache) => {
			return openBlock(), createElementBlock(Fragment, null, [createVNode(thumb_default, {
				move: moveX.value,
				ratio: ratioX.value,
				size: sizeWidth.value,
				always: __props.always
			}, null, 8, [
				"move",
				"ratio",
				"size",
				"always"
			]), createVNode(thumb_default, {
				move: moveY.value,
				ratio: ratioY.value,
				size: sizeHeight.value,
				vertical: "",
				always: __props.always
			}, null, 8, [
				"move",
				"ratio",
				"size",
				"always"
			])], 64);
		};
	}
});
// node_modules/element-plus/es/components/scrollbar/src/mask-utils.mjs
var cachedRTLResult = null;
function getRTLOffsetType(recalculate = false) {
	if (!isClient) return "negative";
	if (cachedRTLResult === null || recalculate) {
		const outerDiv = document.createElement("div");
		const outerStyle = outerDiv.style;
		outerStyle.width = "50px";
		outerStyle.height = "50px";
		outerStyle.overflow = "scroll";
		outerStyle.direction = "rtl";
		outerStyle.position = "absolute";
		outerStyle.visibility = "hidden";
		outerStyle.top = "-9999px";
		const innerDiv = document.createElement("div");
		const innerStyle = innerDiv.style;
		innerStyle.width = "100px";
		innerStyle.height = "100px";
		outerDiv.appendChild(innerDiv);
		document.body.appendChild(outerDiv);
		if (outerDiv.scrollLeft > 0) cachedRTLResult = "positive-descending";
		else {
			outerDiv.scrollLeft = 1;
			cachedRTLResult = outerDiv.scrollLeft === 0 ? "negative" : "positive-ascending";
		}
		document.body.removeChild(outerDiv);
	}
	return cachedRTLResult;
}
// node_modules/element-plus/es/components/scrollbar/src/mask.mjs
var mask_default = /*@__PURE__*/ defineComponent({
	__name: "mask",
	props: { mask: {
		type: [Boolean, String],
		required: true
	} },
	setup(__props, { expose: __expose }) {
		const ns = useNamespace("scrollbar");
		const scrollbar = inject(scrollbarContextKey);
		const edges = [
			"top",
			"bottom",
			"left",
			"right"
		];
		const visible = /* @__PURE__ */ shallowReactive({
			top: false,
			bottom: false,
			left: false,
			right: false
		});
		const styles = /* @__PURE__ */ shallowRef({});
		const handleScroll = () => {
			const wrap = scrollbar.wrapElement;
			if (!wrap) return;
			const { clientHeight, scrollHeight, scrollTop, clientWidth, scrollWidth, scrollLeft } = wrap;
			const maxTop = scrollHeight - clientHeight;
			const maxLeft = scrollWidth - clientWidth;
			const hasVerticalOverflow = clientHeight > 0 && maxTop > 1;
			const hasHorizontalOverflow = clientWidth > 0 && maxLeft > 1;
			let left = scrollLeft;
			if (hasHorizontalOverflow && getStyle(wrap, "direction") === "rtl") switch (getRTLOffsetType()) {
				case "negative":
					left = maxLeft + scrollLeft;
					break;
				case "positive-ascending": left = maxLeft - scrollLeft;
			}
			visible.top = hasVerticalOverflow && scrollTop > 1;
			visible.bottom = hasVerticalOverflow && maxTop - scrollTop > 1;
			visible.left = hasHorizontalOverflow && left > 1;
			visible.right = hasHorizontalOverflow && maxLeft - left > 1;
		};
		const update = () => {
			const { wrapElement: wrap, scrollbarElement } = scrollbar;
			if (!wrap || !scrollbarElement) return;
			const { offsetLeft, offsetTop, clientLeft, clientTop, clientWidth, clientHeight } = wrap;
			const left = offsetLeft + clientLeft;
			const top = offsetTop + clientTop;
			const verticalStyle = {
				left: `${left}px`,
				width: `${clientWidth}px`,
				maxHeight: `${clientHeight}px`
			};
			const horizontalStyle = {
				top: `${top}px`,
				height: `${clientHeight}px`,
				maxWidth: `${clientWidth}px`
			};
			styles.value = {
				top: {
					...verticalStyle,
					top: `${top}px`
				},
				bottom: {
					...verticalStyle,
					bottom: `${scrollbarElement.clientHeight - top - clientHeight}px`
				},
				left: {
					...horizontalStyle,
					left: `${left}px`
				},
				right: {
					...horizontalStyle,
					right: `${scrollbarElement.clientWidth - left - clientWidth}px`
				}
			};
			handleScroll();
		};
		__expose({
			update,
			handleScroll
		});
		return (_ctx, _cache) => {
			return openBlock(), createElementBlock("div", {
				class: normalizeClass(unref(ns).e("mask")),
				"aria-hidden": "true"
			}, [(openBlock(), createElementBlock(Fragment, null, renderList(edges, (edge) => {
				return createVNode(Transition, {
					key: edge,
					name: unref(ns).b("mask-fade")
				}, {
					default: withCtx(() => [__props.mask === true || __props.mask === edge ? withDirectives((openBlock(), createElementBlock("div", {
						key: 0,
						class: normalizeClass(unref(ns).e(`${edge}-mask`)),
						style: normalizeStyle(styles.value[edge]),
						"aria-hidden": "true"
					}, null, 6)), [[vShow, unref(visible)[edge]]]) : createCommentVNode("v-if", true)]),
					_: 2
				}, 1032, ["name"]);
			}), 64))], 2);
		};
	}
});
// node_modules/element-plus/es/components/scrollbar/src/scrollbar.vue_vue_type_script_setup_true_lang.mjs
var _hoisted_1$11 = ["tabindex"];
var COMPONENT_NAME$2 = "ElScrollbar";
// node_modules/element-plus/es/components/scrollbar/index.mjs
var ElScrollbar = withInstall(/*@__PURE__*/ defineComponent({
	name: COMPONENT_NAME$2,
	__name: "scrollbar",
	props: scrollbarProps,
	emits: scrollbarEmits,
	setup(__props, { expose: __expose, emit: __emit }) {
		const props = __props;
		const emit = __emit;
		const ns = useNamespace("scrollbar");
		let stopResizeObserver = void 0;
		let stopWrapResizeObserver = void 0;
		let stopResizeListener = void 0;
		let rafId = 0;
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
		const maskRef = /* @__PURE__ */ ref();
		const wrapStyle = computed(() => {
			const style = {};
			const height = addUnit(props.height);
			const maxHeight = addUnit(props.maxHeight);
			if (height) style.height = height;
			if (maxHeight) style.maxHeight = maxHeight;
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
		const shouldSkipDirection = (direction) => {
			return distanceScrollState[direction] ?? false;
		};
		const DIRECTION_PAIRS = {
			top: "bottom",
			bottom: "top",
			left: "right",
			right: "left"
		};
		const updateTriggerStatus = (arrivedStates) => {
			const oppositeDirection = DIRECTION_PAIRS[direction];
			if (!oppositeDirection) return;
			const arrived = arrivedStates[direction];
			const oppositeArrived = arrivedStates[oppositeDirection];
			if (arrived && !distanceScrollState[direction]) distanceScrollState[direction] = true;
			if (!oppositeArrived && distanceScrollState[oppositeDirection]) distanceScrollState[oppositeDirection] = false;
		};
		const handleScroll = () => {
			if (wrapRef.value) {
				barRef.value?.handleScroll(wrapRef.value);
				maskRef.value?.handleScroll();
				const prevTop = wrapScrollTop;
				const prevLeft = wrapScrollLeft;
				wrapScrollTop = wrapRef.value.scrollTop;
				wrapScrollLeft = wrapRef.value.scrollLeft;
				const arrivedStates = {
					bottom: !isGreaterThan(wrapRef.value.scrollHeight - props.distance, wrapRef.value.clientHeight + wrapScrollTop),
					top: wrapScrollTop <= props.distance && prevTop !== 0,
					right: !isGreaterThan(wrapRef.value.scrollWidth - props.distance, wrapRef.value.clientWidth + wrapScrollLeft) && prevLeft !== wrapScrollLeft,
					left: wrapScrollLeft <= props.distance && prevLeft !== 0
				};
				emit("scroll", {
					scrollTop: wrapScrollTop,
					scrollLeft: wrapScrollLeft
				});
				if (prevTop !== wrapScrollTop) direction = wrapScrollTop > prevTop ? "bottom" : "top";
				if (prevLeft !== wrapScrollLeft) direction = wrapScrollLeft > prevLeft ? "right" : "left";
				if (props.distance > 0) {
					if (shouldSkipDirection(direction)) return;
					updateTriggerStatus(arrivedStates);
				}
				if (arrivedStates[direction]) emit("end-reached", direction);
			}
		};
		function scrollTo(arg1, arg2) {
			if (isObject$2(arg1)) wrapRef.value.scrollTo(arg1);
			else if (isNumber(arg1) && isNumber(arg2)) wrapRef.value.scrollTo(arg1, arg2);
		}
		const setScrollTop = (value) => {
			if (!isNumber(value)) {
				debugWarn(COMPONENT_NAME$2, "value must be a number");
				return;
			}
			wrapRef.value.scrollTop = value;
		};
		const setScrollLeft = (value) => {
			if (!isNumber(value)) {
				debugWarn(COMPONENT_NAME$2, "value must be a number");
				return;
			}
			wrapRef.value.scrollLeft = value;
		};
		const update = () => {
			barRef.value?.update();
			maskRef.value?.update();
			distanceScrollState[direction] = false;
			if (wrapRef.value) barRef.value?.handleScroll(wrapRef.value);
		};
		const updateBar = () => {
			if (rafId) return;
			rafId = requestAnimationFrame(() => {
				rafId = 0;
				if (!wrapRef.value) return;
				barRef.value?.update();
				barRef.value?.handleScroll(wrapRef.value);
				maskRef.value?.update();
			});
		};
		watch(() => props.noresize, (noresize) => {
			if (noresize) {
				stopResizeObserver?.();
				stopWrapResizeObserver?.();
				stopResizeListener?.();
			} else {
				({stop: stopResizeObserver} = useResizeObserver(resizeRef, update));
				({stop: stopWrapResizeObserver} = useResizeObserver(wrapRef, update));
				stopResizeListener = useEventListener("resize", update);
			}
		}, { immediate: true });
		watch(() => [props.maxHeight, props.height], () => {
			if (!props.native || props.mask) nextTick(() => {
				update();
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
				maskRef.value?.update();
			}
		});
		onMounted(() => {
			if (!props.native || props.mask) nextTick(() => {
				update();
			});
		});
		onUpdated(() => update());
		__expose({
			/** @description scrollbar wrap ref */
			wrapRef,
			/** @description update scrollbar state manually */
			update,
			/** @description scrolls to a particular set of coordinates */
			scrollTo,
			/** @description set distance to scroll top */
			setScrollTop,
			/** @description set distance to scroll left */
			setScrollLeft,
			/** @description handle scroll event */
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
					class: normalizeClass(wrapKls.value),
					style: normalizeStyle(wrapStyle.value),
					tabindex: __props.tabindex,
					onScroll: handleScroll,
					onTransitionend: updateBar,
					onAnimationend: updateBar
				}, [(openBlock(), createBlock(resolveDynamicComponent(__props.tag), {
					id: __props.id,
					ref_key: "resizeRef",
					ref: resizeRef,
					class: normalizeClass(resizeKls.value),
					style: normalizeStyle(__props.viewStyle),
					role: __props.role,
					"aria-label": __props.ariaLabel,
					"aria-orientation": __props.ariaOrientation
				}, {
					default: withCtx(() => [renderSlot(_ctx.$slots, "default")]),
					_: 3
				}, 8, [
					"id",
					"class",
					"style",
					"role",
					"aria-label",
					"aria-orientation"
				]))], 46, _hoisted_1$11),
				createVNode(Transition, { name: unref(ns).b("mask-fade") }, {
					default: withCtx(() => [__props.mask ? (openBlock(), createBlock(mask_default, {
						key: 0,
						ref_key: "maskRef",
						ref: maskRef,
						mask: __props.mask
					}, null, 8, ["mask"])) : createCommentVNode("v-if", true)]),
					_: 1
				}, 8, ["name"]),
				!__props.native ? (openBlock(), createBlock(bar_default, {
					key: 0,
					ref_key: "barRef",
					ref: barRef,
					always: __props.always,
					"min-size": __props.minSize
				}, null, 8, ["always", "min-size"])) : createCommentVNode("v-if", true)
			], 2);
		};
	}
}));
// node_modules/element-plus/es/directives/click-outside/index.mjs
var nodeList = /* @__PURE__ */ new Map();
if (isClient) {
	let startClick;
	document.addEventListener("mousedown", (e) => startClick = e);
	document.addEventListener("mouseup", (e) => {
		if (startClick) {
			for (const handlers of nodeList.values()) for (const { documentHandler } of handlers) documentHandler(e, startClick);
			startClick = void 0;
		}
	});
}
function createDocumentHandler(el, binding) {
	let excludes = [];
	if (isArray$1(binding.arg)) excludes = binding.arg;
	else if (isElement$1(binding.arg)) excludes.push(binding.arg);
	return function(mouseup, mousedown) {
		const popperRef = binding.instance.popperRef;
		const mouseUpTarget = mouseup.target;
		const mouseDownTarget = mousedown?.target;
		const isBound = !binding || !binding.instance;
		const isTargetExists = !mouseUpTarget || !mouseDownTarget;
		const isContainedByEl = el.contains(mouseUpTarget) || el.contains(mouseDownTarget);
		const isSelf = el === mouseUpTarget;
		const isTargetExcluded = excludes.length && excludes.some((item) => item?.contains(mouseUpTarget)) || excludes.length && excludes.includes(mouseDownTarget);
		const isContainedByPopper = popperRef && (popperRef.contains(mouseUpTarget) || popperRef.contains(mouseDownTarget));
		if (isBound || isTargetExists || isContainedByEl || isSelf || isTargetExcluded || isContainedByPopper) return;
		binding.value(mouseup, mousedown);
	};
}
var ClickOutside = {
	beforeMount(el, binding) {
		if (!nodeList.has(el)) nodeList.set(el, []);
		nodeList.get(el).push({
			documentHandler: createDocumentHandler(el, binding),
			bindingFn: binding.value
		});
	},
	updated(el, binding) {
		if (!nodeList.has(el)) nodeList.set(el, []);
		const handlers = nodeList.get(el);
		const oldHandlerIndex = handlers.findIndex((item) => item.bindingFn === binding.oldValue);
		const newHandler = {
			documentHandler: createDocumentHandler(el, binding),
			bindingFn: binding.value
		};
		if (oldHandlerIndex >= 0) handlers.splice(oldHandlerIndex, 1, newHandler);
		else handlers.push(newHandler);
	},
	unmounted(el) {
		nodeList.delete(el);
	}
};
// node_modules/element-plus/es/locale/lang/en.mjs
var en_default = {
	name: "en",
	el: {
		breadcrumb: { label: "Breadcrumb" },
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
			quarterTablePrompt: "Use the arrow keys and enter to select the quarter",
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
		input: { characters: "{count} / {max} characters" },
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
		mention: { loading: "Loading" },
		dropdown: { toggleDropdown: "Toggle Dropdown" },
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
		dialog: { close: "Close this dialog" },
		drawer: { close: "Close this dialog" },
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
			sumText: "Sum",
			selectAllLabel: "Select all rows",
			selectRowLabel: "Select this row",
			expandRowLabel: "Expand this row",
			collapseRowLabel: "Collapse this row",
			sortLabel: "Sort by {column}",
			filterLabel: "Filter by {column}"
		},
		tag: { close: "Close this tag" },
		tour: {
			next: "Next",
			previous: "Previous",
			finish: "Finish",
			close: "Close this dialog"
		},
		tree: { emptyText: "No Data" },
		transfer: {
			noMatch: "No matching data",
			noData: "No data",
			titles: ["List 1", "List 2"],
			filterPlaceholder: "Enter keyword",
			noCheckedFormat: "{total} items",
			hasCheckedFormat: "{checked}/{total} checked"
		},
		image: { error: "FAILED" },
		pageHeader: { title: "Back" },
		popconfirm: {
			confirmButtonText: "Yes",
			cancelButtonText: "No"
		},
		carousel: {
			leftArrow: "Carousel arrow left",
			rightArrow: "Carousel arrow right",
			indicator: "Carousel switch to index {index}"
		},
		inputOTP: {
			groupLabel: "OTP Input",
			defaultLabel: "Please enter OTP character {index}"
		}
	}
};
// node_modules/element-plus/es/hooks/use-locale/index.mjs
var buildTranslator = (locale) => (path, option) => translate(path, option, unref(locale));
var translate = (path, option, locale) => get(locale, path, path).replace(/\{(\w+)\}/g, (_, key) => `${option?.[key] ?? `{${key}}`}`);
var buildLocaleContext = (locale) => {
	return {
		lang: computed(() => unref(locale).name),
		locale: /* @__PURE__ */ isRef(locale) ? locale : /* @__PURE__ */ ref(locale),
		t: buildTranslator(locale)
	};
};
var localeContextKey = Symbol("localeContextKey");
var useLocale = (localeOverrides) => {
	const locale = localeOverrides || inject(localeContextKey, /* @__PURE__ */ ref());
	return buildLocaleContext(computed(() => locale.value || en_default));
};
// node_modules/element-plus/es/hooks/use-prop/index.mjs
var useProp = (name) => {
	const vm = getCurrentInstance();
	return computed(() => (vm?.proxy?.$props)?.[name]);
};
// node_modules/element-plus/es/components/form/src/hooks/use-form-common-props.mjs
var useFormSize = (fallback, ignore = {}) => {
	const emptyRef = /* @__PURE__ */ ref(void 0);
	const size = ignore.prop ? emptyRef : useProp("size");
	const globalConfig = ignore.global ? emptyRef : useGlobalSize();
	const form = ignore.form ? { size: void 0 } : inject(formContextKey, void 0);
	const formItem = ignore.formItem ? { size: void 0 } : inject(formItemContextKey, void 0);
	return computed(() => size.value || unref(fallback) || formItem?.size || form?.size || globalConfig.value || "");
};
var useFormDisabled = (fallback) => {
	const disabled = useProp("disabled");
	const form = inject(formContextKey, void 0);
	return computed(() => {
		return disabled.value ?? unref(fallback) ?? form?.disabled ?? false;
	});
};
// node_modules/element-plus/es/components/tag/src/tag.vue_vue_type_script_setup_true_lang.mjs
var _hoisted_1$10 = ["aria-label"];
var _hoisted_2$8 = ["aria-label"];
// node_modules/element-plus/es/components/tag/index.mjs
var ElTag = withInstall(/*@__PURE__*/ defineComponent({
	name: "ElTag",
	__name: "tag",
	props: tagProps,
	emits: tagEmits,
	setup(__props, { emit: __emit }) {
		const props = __props;
		const emit = __emit;
		const tagSize = useFormSize();
		const { t } = useLocale();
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
			emit("close", event);
		};
		const handleClick = (event) => {
			emit("click", event);
		};
		const handleVNodeMounted = (vnode) => {
			if (vnode?.component?.subTree?.component?.bum) vnode.component.subTree.component.bum = null;
		};
		return (_ctx, _cache) => {
			return __props.disableTransitions ? (openBlock(), createElementBlock("span", {
				key: 0,
				class: normalizeClass(containerKls.value),
				style: normalizeStyle({ backgroundColor: __props.color }),
				onClick: handleClick
			}, [createBaseVNode("span", { class: normalizeClass(unref(ns).e("content")) }, [renderSlot(_ctx.$slots, "default")], 2), __props.closable ? (openBlock(), createElementBlock("button", {
				key: 0,
				"aria-label": unref(t)("el.tag.close"),
				class: normalizeClass(unref(ns).e("close")),
				type: "button",
				onClick: withModifiers(handleClose, ["stop"])
			}, [createVNode(unref(ElIcon), null, {
				default: withCtx(() => [createVNode(unref(close_default))]),
				_: 1
			})], 10, _hoisted_1$10)) : createCommentVNode("v-if", true)], 6)) : (openBlock(), createBlock(Transition, {
				key: 1,
				name: `${unref(ns).namespace.value}-zoom-in-center`,
				appear: "",
				onVnodeMounted: handleVNodeMounted
			}, {
				default: withCtx(() => [createBaseVNode("span", {
					class: normalizeClass(containerKls.value),
					style: normalizeStyle({ backgroundColor: __props.color }),
					onClick: handleClick
				}, [createBaseVNode("span", { class: normalizeClass(unref(ns).e("content")) }, [renderSlot(_ctx.$slots, "default")], 2), __props.closable ? (openBlock(), createElementBlock("button", {
					key: 0,
					"aria-label": unref(t)("el.tag.close"),
					class: normalizeClass(unref(ns).e("close")),
					type: "button",
					onClick: withModifiers(handleClose, ["stop"])
				}, [createVNode(unref(ElIcon), null, {
					default: withCtx(() => [createVNode(unref(close_default))]),
					_: 1
				})], 10, _hoisted_2$8)) : createCommentVNode("v-if", true)], 6)]),
				_: 3
			}, 8, ["name"]));
		};
	}
}));
// node_modules/element-plus/es/utils/raf.mjs
var rAF = (fn) => isClient ? window.requestAnimationFrame(fn) : setTimeout(fn, 16);
var cAF = (handle) => isClient ? window.cancelAnimationFrame(handle) : clearTimeout(handle);
// node_modules/element-plus/es/components/select/src/select-dropdown.mjs
function _sfc_render$1(_ctx, _cache, $props, $setup, $data, $options) {
	return openBlock(), createElementBlock("div", {
		class: normalizeClass([
			_ctx.ns.b("dropdown"),
			_ctx.ns.is("multiple", _ctx.isMultiple),
			_ctx.popperClass
		]),
		style: normalizeStyle({ [_ctx.isFitInputWidth ? "width" : "minWidth"]: _ctx.minWidth })
	}, [
		_ctx.$slots.header ? (openBlock(), createElementBlock("div", {
			key: 0,
			class: normalizeClass(_ctx.ns.be("dropdown", "header"))
		}, [renderSlot(_ctx.$slots, "header")], 2)) : createCommentVNode("v-if", true),
		renderSlot(_ctx.$slots, "default"),
		_ctx.$slots.footer ? (openBlock(), createElementBlock("div", {
			key: 1,
			class: normalizeClass(_ctx.ns.be("dropdown", "footer"))
		}, [renderSlot(_ctx.$slots, "footer")], 2)) : createCommentVNode("v-if", true)
	], 6);
}
var select_dropdown_default = /*#__PURE__*/ _plugin_vue_export_helper_default$1(/* @__PURE__ */ defineComponent({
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
			const offsetWidth = select.selectRef?.offsetWidth;
			if (offsetWidth) minWidth.value = `${offsetWidth - 2}px`;
			else minWidth.value = "";
		}
		onMounted(() => {
			updateMinWidth();
			useResizeObserver(select.selectRef, () => {
				rAF(updateMinWidth);
			});
		});
		return {
			ns,
			minWidth,
			popperClass,
			isMultiple,
			isFitInputWidth
		};
	}
}), [["render", _sfc_render$1]]);
// node_modules/element-plus/es/utils/dom/scroll.mjs
var scrollBarWidth;
var getScrollBarWidth = (namespace) => {
	if (!isClient) return 0;
	if (scrollBarWidth !== void 0) return scrollBarWidth;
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
	outer.parentNode?.removeChild(outer);
	scrollBarWidth = widthNoScroll - widthWithScroll;
	return scrollBarWidth;
};
/**
* Scroll with in the container element, positioning the **selected** element at the top
* of the container
*/
function scrollIntoView(container, selected) {
	if (!isClient) return;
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
	if (top < viewRectTop) container.scrollTop = top;
	else if (bottom > viewRectBottom) container.scrollTop = bottom - container.clientHeight;
}
// node_modules/element-plus/es/hooks/use-focus-controller/index.mjs
function useFocusController(target, { disabled, beforeFocus, afterFocus, beforeBlur, afterBlur } = {}) {
	const { emit } = getCurrentInstance();
	const wrapperRef = /* @__PURE__ */ shallowRef();
	const isFocused = /* @__PURE__ */ ref(false);
	const handleFocus = (event) => {
		const cancelFocus = isFunction$1(beforeFocus) ? beforeFocus(event) : false;
		if (unref(disabled) || isFocused.value || cancelFocus) return;
		isFocused.value = true;
		emit("focus", event);
		afterFocus?.();
	};
	const handleBlur = (event) => {
		const cancelBlur = isFunction$1(beforeBlur) ? beforeBlur(event) : false;
		if (event.relatedTarget && wrapperRef.value?.contains(event.relatedTarget) || cancelBlur) return;
		isFocused.value = false;
		emit("blur", event);
		afterBlur?.();
	};
	const handleClick = (event) => {
		if (unref(disabled) || isFocusable(event.target) || wrapperRef.value?.contains(document.activeElement) && wrapperRef.value !== document.activeElement) return;
		target.value?.focus();
	};
	watch([wrapperRef, () => unref(disabled)], ([el, disabled]) => {
		if (!el) return;
		if (disabled) el.removeAttribute("tabindex");
		else el.setAttribute("tabindex", "-1");
	});
	useEventListener(wrapperRef, "focus", handleFocus, true);
	useEventListener(wrapperRef, "blur", handleBlur, true);
	useEventListener(wrapperRef, "click", handleClick, true);
	return {
		isFocused,
		/** Avoid using wrapperRef and handleFocus/handleBlur together */
		wrapperRef,
		handleFocus,
		handleBlur
	};
}
// node_modules/element-plus/es/hooks/use-composition/index.mjs
function useComposition({ afterComposition, emit }) {
	const isComposing = /* @__PURE__ */ ref(false);
	const handleCompositionStart = (event) => {
		emit?.("compositionstart", event);
		isComposing.value = true;
	};
	const handleCompositionUpdate = (event) => {
		emit?.("compositionupdate", event);
		isComposing.value = true;
	};
	const handleCompositionEnd = (event) => {
		emit?.("compositionend", event);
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
// node_modules/element-plus/es/components/form/src/hooks/use-form-item.mjs
var useFormItem = () => {
	return {
		form: inject(formContextKey, void 0),
		formItem: inject(formItemContextKey, void 0)
	};
};
var useFormItemInputId = (props, { formItemContext, disableIdGeneration, disableIdManagement }) => {
	if (!disableIdGeneration) disableIdGeneration = /* @__PURE__ */ ref(false);
	if (!disableIdManagement) disableIdManagement = /* @__PURE__ */ ref(false);
	const instance = getCurrentInstance();
	const inLabel = () => {
		let parent = instance?.parent;
		while (parent) {
			if (parent.type.name === "ElFormItem") return false;
			if (parent.type.name === "ElLabelWrap") return true;
			parent = parent.parent;
		}
		return false;
	};
	const inputId = /* @__PURE__ */ ref();
	let idUnwatch = void 0;
	const isLabeledByFormItem = computed(() => {
		return !!(!(props.label || props.ariaLabel) && formItemContext && formItemContext.inputIds && formItemContext.inputIds?.length <= 1);
	});
	onMounted(() => {
		idUnwatch = watch([/* @__PURE__ */ toRef(props, "id"), disableIdGeneration], ([id, disableIdGeneration]) => {
			const newId = id ?? (!disableIdGeneration ? useId().value : void 0);
			if (newId !== inputId.value) {
				if (formItemContext?.removeInputId && !inLabel()) {
					inputId.value && formItemContext.removeInputId(inputId.value);
					if (!disableIdManagement?.value && !disableIdGeneration && newId) formItemContext.addInputId(newId);
				}
				inputId.value = newId;
			}
		}, { immediate: true });
	});
	onUnmounted(() => {
		idUnwatch && idUnwatch();
		if (formItemContext?.removeInputId) inputId.value && formItemContext.removeInputId(inputId.value);
	});
	return {
		isLabeledByFormItem,
		inputId
	};
};
// node_modules/element-plus/es/components/select/src/useSelect.mjs
var useSelect = (props, emit) => {
	const { t } = useLocale();
	const slots = useSlots();
	const contentId = useId();
	const nsSelect = useNamespace("select");
	const nsInput = useNamespace("input");
	const states = /* @__PURE__ */ reactive({
		inputValue: "",
		options: /* @__PURE__ */ new Map(),
		cachedOptions: /* @__PURE__ */ new Map(),
		optionValues: [],
		selected: [],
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
	const { inputId } = useFormItemInputId(props, { formItemContext: formItem });
	const { valueOnClear, isEmptyValue } = useEmptyValues(props);
	const { isComposing, handleCompositionStart, handleCompositionUpdate, handleCompositionEnd } = useComposition({ afterComposition: (e) => onInput(e) });
	const selectDisabled = useFormDisabled();
	const { wrapperRef, isFocused, handleBlur } = useFocusController(inputRef, {
		disabled: selectDisabled,
		afterFocus() {
			if (props.automaticDropdown && !expanded.value) {
				expanded.value = true;
				states.menuVisibleOnFocus = true;
			}
		},
		beforeBlur(event) {
			return tooltipRef.value?.isFocusInsideContent(event) || tagTooltipRef.value?.isFocusInsideContent(event);
		},
		afterBlur() {
			expanded.value = false;
			states.menuVisibleOnFocus = false;
			if (props.validateEvent) formItem?.validate?.("blur").catch(NOOP);
		}
	});
	const hasModelValue = computed(() => {
		return isArray$1(props.modelValue) ? props.modelValue.length > 0 : !isEmptyValue(props.modelValue);
	});
	const needStatusIcon = computed(() => form?.statusIcon ?? false);
	const showClearBtn = computed(() => {
		return props.clearable && !selectDisabled.value && hasModelValue.value && (isFocused.value || states.inputHovering);
	});
	const iconComponent = computed(() => props.remote && props.filterable && !props.remoteShowSuffix ? "" : props.suffixIcon);
	const iconReverse = computed(() => nsSelect.is("reverse", !!(iconComponent.value && expanded.value)));
	const validateState = computed(() => formItem?.validateState || "");
	const validateIcon = computed(() => validateState.value && ValidateComponentsMap[validateState.value]);
	const debounce = computed(() => props.remote ? props.debounce : 0);
	const isRemoteSearchEmpty = computed(() => props.remote && !states.inputValue && states.options.size === 0);
	const emptyText = computed(() => {
		if (props.loading) return props.loadingText || t("el.select.loading");
		else {
			if (props.filterable && states.inputValue && states.options.size > 0 && filteredOptionsCount.value === 0) return props.noMatchText || t("el.select.noMatch");
			if (states.options.size === 0) return props.noDataText || t("el.select.noData");
		}
		return null;
	});
	const filteredOptionsCount = computed(() => optionsArray.value.filter((option) => option.visible).length);
	const optionsArray = computed(() => {
		const list = Array.from(states.options.values());
		const newList = [];
		states.optionValues.forEach((item) => {
			const index = list.findIndex((i) => i.value === item);
			if (index > -1) newList.push(list[index]);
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
		if (props.filterable && isFunction$1(props.filterMethod)) return;
		if (props.filterable && props.remote && isFunction$1(props.remoteMethod)) return;
		optionsArray.value.forEach((option) => {
			option.updateOption?.(states.inputValue);
		});
	};
	const selectSize = useFormSize();
	const collapseTagSize = computed(() => ["small"].includes(selectSize.value) ? "small" : "default");
	const dropdownMenuVisible = computed({
		get() {
			return expanded.value && (props.loading || !isRemoteSearchEmpty.value || props.remote && !!slots.empty) && (!debouncing.value || !isEmpty(states.previousQuery) || states.options.size > 0);
		},
		set(val) {
			expanded.value = val;
		}
	});
	const shouldShowPlaceholder = computed(() => {
		if (props.multiple && !isUndefined(props.modelValue)) return castArray$1(props.modelValue).length === 0 && !states.inputValue;
		const value = isArray$1(props.modelValue) ? props.modelValue[0] : props.modelValue;
		return props.filterable || isUndefined(value) ? !states.inputValue : true;
	});
	const currentPlaceholder = computed(() => {
		const _placeholder = props.placeholder ?? t("el.select.placeholder");
		return props.multiple || !hasModelValue.value ? _placeholder : states.selectedLabel;
	});
	const mouseEnterEventName = isIOS ? null : "mouseenter";
	watch(() => props.modelValue, (val, oldVal) => {
		if (props.multiple) {
			if (props.filterable && !props.reserveKeyword) {
				states.inputValue = "";
				handleQueryChange("");
			}
		}
		setSelected();
		if (!isEqual(val, oldVal) && props.validateEvent) formItem?.validate("change").catch(NOOP);
	}, {
		flush: "post",
		deep: true
	});
	watch(() => expanded.value, (val) => {
		if (val) handleQueryChange(states.inputValue);
		else {
			states.inputValue = "";
			states.previousQuery = null;
			states.isBeforeHide = true;
			states.menuVisibleOnFocus = false;
		}
	});
	watch(() => states.options.entries(), () => {
		if (!isClient) return;
		setSelected();
		if (props.defaultFirstOption && (props.filterable || props.remote) && filteredOptionsCount.value) checkDefaultFirstOption();
	}, { flush: "post" });
	watch([() => states.hoveringIndex, optionsArray], ([val]) => {
		if (isNumber(val) && val > -1) hoverOption.value = optionsArray.value[val] || {};
		else hoverOption.value = {};
		optionsArray.value.forEach((option) => {
			option.hover = hoverOption.value === option;
		});
	});
	watchEffect(() => {
		if (states.isBeforeHide) return;
		updateOptions();
	});
	const handleQueryChange = (val) => {
		if (states.previousQuery === val || isComposing.value) return;
		states.previousQuery = val;
		if (props.filterable && isFunction$1(props.filterMethod)) props.filterMethod(val);
		else if (props.filterable && props.remote && isFunction$1(props.remoteMethod)) props.remoteMethod(val);
		if (props.defaultFirstOption && (props.filterable || props.remote) && filteredOptionsCount.value) nextTick(checkDefaultFirstOption);
		else nextTick(updateHoveringIndex);
	};
	/**
	* find and highlight first option as default selected
	* @remark
	* - if the first option in dropdown list is user-created,
	*   it would be at the end of the optionsArray
	*   so find it and set hover.
	*   (NOTE: there must be only one user-created option in dropdown list with query)
	* - if there's no user-created option in list, just find the first one as usual
	*   (NOTE: exclude options that are disabled or in disabled-group)
	*/
	const checkDefaultFirstOption = () => {
		const optionsInDropdown = optionsArray.value.filter((n) => n.visible && !n.disabled && !n.states.groupDisabled);
		const userCreatedOption = optionsInDropdown.find((n) => n.created);
		const firstOriginOption = optionsInDropdown[0];
		const valueList = optionsArray.value.map((item) => item.value);
		states.hoveringIndex = getValueIndex(valueList, userCreatedOption || firstOriginOption);
	};
	const setSelected = () => {
		if (!props.multiple) {
			const value = isArray$1(props.modelValue) ? props.modelValue[0] : props.modelValue;
			const option = getOption(value);
			states.selectedLabel = option.currentLabel;
			states.selected = [option];
			return;
		} else states.selectedLabel = "";
		const result = [];
		if (!isUndefined(props.modelValue)) castArray$1(props.modelValue).forEach((value) => {
			result.push(getOption(value));
		});
		states.selected = result;
	};
	const getOption = (value) => {
		let option;
		const isObjectValue = isPlainObject$1(value);
		const cachedOptions = cachedOptionsArray.value;
		for (let i = cachedOptions.length - 1; i >= 0; i--) {
			const cachedOption = cachedOptions[i];
			if (isObjectValue ? get(cachedOption.value, props.valueKey) === get(value, props.valueKey) : cachedOption.value === value) {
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
		if (option) return option;
		const existingSelected = states.selected.find((item) => isObjectValue ? get(item.value, props.valueKey) === get(value, props.valueKey) : item.value === value);
		return {
			index: -1,
			value,
			currentLabel: isObjectValue ? value.label : existingSelected ? existingSelected.currentLabel : value ?? ""
		};
	};
	const updateHoveringIndex = () => {
		const length = states.selected.length;
		if (length > 0) {
			const lastOption = states.selected[length - 1];
			states.hoveringIndex = optionsArray.value.findIndex((item) => getValueKey(lastOption) === getValueKey(item));
		} else states.hoveringIndex = -1;
	};
	const resetCollapseItemWidth = () => {
		states.collapseItemWidth = collapseItemRef.value.getBoundingClientRect().width;
	};
	const updateTooltip = () => {
		tooltipRef.value?.updatePopper?.();
	};
	const updateTagTooltip = () => {
		tagTooltipRef.value?.updatePopper?.();
	};
	const onInputChange = () => {
		if (states.inputValue.length > 0 && !expanded.value) expanded.value = true;
		handleQueryChange(states.inputValue);
	};
	const onInput = (event) => {
		states.inputValue = event.target.value;
		if (props.remote) {
			debouncing.value = true;
			debouncedOnInputChange();
		} else return onInputChange();
	};
	const debouncedOnInputChange = useDebounceFn(() => {
		onInputChange();
		debouncing.value = false;
	}, debounce);
	const emitChange = (val) => {
		if (!isEqual(props.modelValue, val)) emit(CHANGE_EVENT, val);
	};
	const getLastNotDisabledIndex = (value) => findLastIndex(value, (it) => {
		const option = states.cachedOptions.get(it);
		return !option?.disabled && !option?.states.groupDisabled;
	});
	const deletePrevTag = (e) => {
		const code = getEventCode(e);
		if (!props.multiple) return;
		if (code === EVENT_CODE.delete) return;
		if (e.target.value.length <= 0) {
			const value = castArray$1(props.modelValue).slice();
			const lastNotDisabledIndex = getLastNotDisabledIndex(value);
			if (lastNotDisabledIndex < 0) return;
			const removeTagValue = value[lastNotDisabledIndex];
			value.splice(lastNotDisabledIndex, 1);
			emit(UPDATE_MODEL_EVENT, value);
			emitChange(value);
			emit("remove-tag", removeTagValue);
		}
	};
	const deleteTag = (event, tag) => {
		const index = states.selected.indexOf(tag);
		if (index > -1 && !selectDisabled.value) {
			const value = castArray$1(props.modelValue).slice();
			value.splice(index, 1);
			emit(UPDATE_MODEL_EVENT, value);
			emitChange(value);
			emit("remove-tag", tag.value);
		}
		event.stopPropagation();
		focus();
	};
	const deleteSelected = (event) => {
		event.stopPropagation();
		const value = props.multiple ? [] : valueOnClear.value;
		if (props.multiple) {
			for (const item of states.selected) if (item.isDisabled) value.push(item.value);
		}
		emit(UPDATE_MODEL_EVENT, value);
		emitChange(value);
		states.hoveringIndex = -1;
		expanded.value = false;
		emit("clear");
		focus();
	};
	const handleOptionSelect = (option) => {
		if (selectDisabled.value) return;
		if (props.multiple) {
			const value = castArray$1(props.modelValue ?? []).slice();
			const optionIndex = getValueIndex(value, option);
			if (optionIndex > -1) value.splice(optionIndex, 1);
			else if (props.multipleLimit <= 0 || value.length < props.multipleLimit) value.push(option.value);
			emit(UPDATE_MODEL_EVENT, value);
			emitChange(value);
			if (option.created) handleQueryChange("");
			if (props.filterable && (option.created || !props.reserveKeyword)) states.inputValue = "";
		} else {
			!isEqual(props.modelValue, option.value) && emit("update:modelValue", option.value);
			emitChange(option.value);
			expanded.value = false;
		}
		focus();
		if (expanded.value) return;
		nextTick(() => {
			scrollToOption(option);
		});
	};
	const getValueIndex = (arr, option) => {
		if (isUndefined(option)) return -1;
		if (!isObject$2(option.value)) return arr.indexOf(option.value);
		return arr.findIndex((item) => {
			return isEqual(get(item, props.valueKey), getValueKey(option));
		});
	};
	const scrollToOption = (option) => {
		const targetOption = isArray$1(option) ? option[option.length - 1] : option;
		let target = null;
		if (!isNil(targetOption?.value)) {
			const options = optionsArray.value.filter((item) => item.value === targetOption.value);
			if (options.length > 0) target = options[0].$el;
		}
		if (tooltipRef.value && target) {
			const menu = tooltipRef.value?.popperRef?.contentRef?.querySelector?.(`.${nsSelect.be("dropdown", "wrap")}`);
			if (menu) scrollIntoView(menu, target);
		}
		scrollbarRef.value?.handleScroll();
	};
	const onOptionCreate = (vm) => {
		states.options.set(vm.value, vm);
		states.cachedOptions.set(vm.value, vm);
	};
	const onOptionDestroy = (key, vm) => {
		if (states.options.get(key) === vm) states.options.delete(key);
	};
	const popperRef = computed(() => {
		return tooltipRef.value?.popperRef?.contentRef;
	});
	const handleMenuEnter = () => {
		states.isBeforeHide = false;
		nextTick(() => {
			scrollbarRef.value?.update();
			scrollToOption(states.selected);
		});
	};
	const focus = () => {
		inputRef.value?.focus();
	};
	const blur = () => {
		if (expanded.value) {
			expanded.value = false;
			nextTick(() => inputRef.value?.blur());
			return;
		}
		inputRef.value?.blur();
	};
	const handleClearClick = (event) => {
		deleteSelected(event);
	};
	const handleClickOutside = (event) => {
		expanded.value = false;
		if (isFocused.value) {
			const _event = new FocusEvent("blur", event);
			nextTick(() => handleBlur(_event));
		}
	};
	const handleEsc = () => {
		if (states.inputValue.length > 0) states.inputValue = "";
		else expanded.value = false;
	};
	const toggleMenu = (event) => {
		if (selectDisabled.value || props.filterable && expanded.value && event && !suffixRef.value?.contains(event.target)) return;
		if (isIOS) states.inputHovering = true;
		if (states.menuVisibleOnFocus) states.menuVisibleOnFocus = false;
		else expanded.value = !expanded.value;
	};
	const selectOption = () => {
		if (!expanded.value) toggleMenu();
		else {
			const option = optionsArray.value[states.hoveringIndex];
			if (option && !option.isDisabled) handleOptionSelect(option);
		}
	};
	const getValueKey = (item) => {
		return isObject$2(item.value) ? get(item.value, props.valueKey) : item.value;
	};
	const optionsAllDisabled = computed(() => optionsArray.value.filter((option) => option.visible).every((option) => option.isDisabled));
	const showTagList = computed(() => {
		if (!props.multiple) return [];
		return props.collapseTags ? states.selected.slice(0, props.maxCollapseTags) : states.selected;
	});
	const collapseTagList = computed(() => {
		if (!props.multiple) return [];
		return props.collapseTags ? states.selected.slice(props.maxCollapseTags) : [];
	});
	const navigateOptions = (direction) => {
		if (!expanded.value) {
			expanded.value = true;
			return;
		}
		if (states.options.size === 0 || filteredOptionsCount.value === 0 || isComposing.value) return;
		if (!optionsAllDisabled.value) {
			if (direction === "next") {
				states.hoveringIndex++;
				if (states.hoveringIndex === states.options.size) states.hoveringIndex = 0;
			} else if (direction === "prev") {
				states.hoveringIndex--;
				if (states.hoveringIndex < 0) states.hoveringIndex = states.options.size - 1;
			}
			const option = optionsArray.value[states.hoveringIndex];
			if (option.isDisabled || !option.visible) navigateOptions(direction);
			nextTick(() => scrollToOption(hoverOption.value));
		}
	};
	const findFocusableIndex = (arr, start, step, len) => {
		for (let i = start; i >= 0 && i < len; i += step) {
			const obj = arr[i];
			if (!obj?.isDisabled && obj?.visible) return i;
		}
		return null;
	};
	const focusOption = (targetIndex, mode) => {
		const len = states.options.size;
		if (len === 0) return;
		const start = clamp(targetIndex, 0, len - 1);
		const options = optionsArray.value;
		const direction = mode === "up" ? -1 : 1;
		const newIndex = findFocusableIndex(options, start, direction, len) ?? findFocusableIndex(options, start - direction, -direction, len);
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
				if (!isComposing.value) selectOption();
				break;
			case EVENT_CODE.esc:
				handleEsc();
				break;
			case EVENT_CODE.backspace:
				isPreventDefault = false;
				deletePrevTag(e);
				return;
			case EVENT_CODE.home:
				if (!expanded.value) return;
				focusOption(0, "down");
				break;
			case EVENT_CODE.end:
				if (!expanded.value) return;
				focusOption(states.options.size - 1, "up");
				break;
			case EVENT_CODE.pageUp:
				if (!expanded.value) return;
				focusOption(states.hoveringIndex - 10, "up");
				break;
			case EVENT_CODE.pageDown:
				if (!expanded.value) return;
				focusOption(states.hoveringIndex + 10, "down");
				break;
			default: isPreventDefault = false;
		}
		if (isPreventDefault) {
			e.preventDefault();
			e.stopPropagation();
		}
	};
	const getGapWidth = () => {
		if (!selectionRef.value) return 0;
		const style = window.getComputedStyle(selectionRef.value);
		return Number.parseFloat(style.gap || "6px");
	};
	const tagStyle = computed(() => {
		const gapWidth = getGapWidth();
		return { maxWidth: `calc(100% - ${(props.filterable && !selectDisabled.value ? gapWidth + 11 : 0) + (collapseItemRef.value && props.maxCollapseTags === 1 ? states.collapseItemWidth + gapWidth : 0)}px)` };
	});
	const popupScroll = (data) => {
		emit("popup-scroll", data);
	};
	const endReached = (direction) => {
		emit("end-reached", direction);
	};
	useResizeObserver(wrapperRef, updateTooltip);
	useResizeObserver(tagMenuRef, updateTagTooltip);
	useResizeObserver(collapseItemRef, resetCollapseItemWidth);
	let stop;
	watch(() => dropdownMenuVisible.value, (newVal) => {
		if (newVal) stop = useResizeObserver(menuRef, updateTooltip).stop;
		else {
			stop?.();
			stop = void 0;
		}
		emit("visible-change", newVal);
	});
	onMounted(() => {
		setSelected();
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
		setSelected,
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
		endReached,
		tagStyle,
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
// node_modules/element-plus/es/components/select/src/options.mjs
var options_default = /* @__PURE__ */ defineComponent({
	name: "ElOptions",
	setup(_, { slots }) {
		const select = inject(selectKey);
		let cachedValueList = [];
		return () => {
			const children = slots.default?.();
			const valueList = [];
			function filterOptions(children) {
				if (!isArray$1(children)) return;
				children.forEach((item) => {
					const name = (item?.type || {})?.name;
					if (name === "ElOptionGroup") filterOptions(!isString(item.children) && !isArray$1(item.children) && isFunction$1(item.children?.default) ? item.children?.default() : item.children);
					else if (name === "ElOption") valueList.push(item.props?.value);
					else if (isArray$1(item.children)) filterOptions(item.children);
				});
			}
			if (children.length) filterOptions(children[0]?.children);
			if (!isEqual(valueList, cachedValueList)) {
				cachedValueList = valueList;
				if (select) select.states.optionValues = valueList;
			}
			return children;
		};
	}
});
// node_modules/element-plus/es/components/select/src/select.vue_vue_type_script_lang.mjs
var COMPONENT_NAME$1 = "ElSelect";
var warnHandlerMap = /* @__PURE__ */ new WeakMap();
var createSelectWarnHandler = (appContext) => {
	return (...args) => {
		const message = args[0];
		if (!message || message.includes("Slot \"default\" invoked outside of the render function") && args[2]?.includes("ElTreeSelect")) return;
		const original = warnHandlerMap.get(appContext)?.originalWarnHandler;
		if (original) {
			original(...args);
			return;
		}
		console.warn(...args);
	};
};
var getWarnHandlerRecord = (appContext) => {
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
var select_vue_vue_type_script_lang_default = /* @__PURE__ */ defineComponent({
	name: COMPONENT_NAME$1,
	componentName: COMPONENT_NAME$1,
	components: {
		ElSelectMenu: select_dropdown_default,
		ElOption: option_default,
		ElOptions: options_default,
		ElOptionGroup: option_group_default,
		ElTag,
		ElScrollbar,
		ElTooltip,
		ElIcon
	},
	directives: { ClickOutside },
	props: selectProps,
	emits: selectEmits,
	setup(props, { emit, slots }) {
		const instance = getCurrentInstance();
		const warnRecord = getWarnHandlerRecord(instance.appContext);
		warnRecord.count += 1;
		instance.appContext.config.warnHandler = warnRecord.handler;
		const modelValue = computed(() => {
			const { modelValue: rawModelValue, multiple } = props;
			const fallback = multiple ? [] : void 0;
			if (isArray$1(rawModelValue)) return multiple ? rawModelValue : fallback;
			return multiple ? fallback : rawModelValue;
		});
		const _props = /* @__PURE__ */ reactive({
			.../* @__PURE__ */ toRefs(props),
			modelValue
		});
		const API = useSelect(_props, emit);
		const { calculatorRef, inputStyle } = useCalcInputWidth();
		const { getLabel, getValue, getOptions, getDisabled } = useProps(props);
		const getOptionProps = (option) => ({
			label: getLabel(option),
			value: getValue(option),
			disabled: getDisabled(option)
		});
		const flatTreeSelectData = (data) => {
			return data.reduce((acc, item) => {
				acc.push(item);
				if (item.children && item.children.length > 0) acc.push(...flatTreeSelectData(item.children));
				return acc;
			}, []);
		};
		const manuallyRenderSlots = (vnodes) => {
			flattedChildren(vnodes || []).forEach((item) => {
				if (isObject$2(item) && (item.type.name === "ElOption" || item.type.name === "ElTree")) {
					const _name = item.type.name;
					if (_name === "ElTree") {
						const treeData = item.props?.data || [];
						flatTreeSelectData(treeData).forEach((treeItem) => {
							treeItem.currentLabel = treeItem.label ?? (isObject$2(treeItem.value) ? "" : treeItem.value);
							API.onOptionCreate(treeItem);
						});
					} else if (_name === "ElOption") {
						const obj = { ...item.props };
						obj.currentLabel = obj.label ?? (isObject$2(obj.value) ? "" : obj.value);
						API.onOptionCreate(obj);
					}
				}
			});
		};
		watch(() => [props.persistent || API.expanded.value || !slots.default ? void 0 : slots.default?.(), modelValue.value], () => {
			if (props.persistent || API.expanded.value) return;
			if (!slots.default) return;
			API.states.options.clear();
			manuallyRenderSlots(slots.default?.());
		}, { immediate: true });
		provide(selectKey, /* @__PURE__ */ reactive({
			selectDisabled: API.selectDisabled,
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
			if (!props.multiple) return API.states.selectedLabel;
			return API.states.selected.map((i) => i.currentLabel);
		});
		onBeforeUnmount(() => {
			const record = warnHandlerMap.get(instance.appContext);
			if (!record) return;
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
			getValue,
			getOptions,
			getDisabled,
			getOptionProps
		};
	}
});
// node_modules/element-plus/es/components/select/src/select2.mjs
var _hoisted_1$9 = [
	"id",
	"value",
	"name",
	"disabled",
	"autocomplete",
	"tabindex",
	"readonly",
	"aria-activedescendant",
	"aria-controls",
	"aria-expanded",
	"aria-label"
];
var _hoisted_2$7 = ["textContent"];
var _hoisted_3$5 = { key: 1 };
function _sfc_render(_ctx, _cache, $props, $setup, $data, $options) {
	const _component_el_tag = resolveComponent("el-tag");
	const _component_el_tooltip = resolveComponent("el-tooltip");
	const _component_el_icon = resolveComponent("el-icon");
	const _component_el_option = resolveComponent("el-option");
	const _component_el_option_group = resolveComponent("el-option-group");
	const _component_el_options = resolveComponent("el-options");
	const _component_el_scrollbar = resolveComponent("el-scrollbar");
	const _component_el_select_menu = resolveComponent("el-select-menu");
	const _directive_click_outside = resolveDirective("click-outside");
	return withDirectives((openBlock(), createElementBlock("div", mergeProps({
		ref: "selectRef",
		class: [_ctx.nsSelect.b(), _ctx.nsSelect.m(_ctx.selectSize)]
	}, { [toHandlerKey(_ctx.mouseEnterEventName)]: _cache[11] || (_cache[11] = ($event) => _ctx.states.inputHovering = true) }, { onMouseleave: _cache[12] || (_cache[12] = ($event) => _ctx.states.inputHovering = false) }), [createVNode(_component_el_tooltip, {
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
		onHide: _cache[10] || (_cache[10] = ($event) => _ctx.states.isBeforeHide = false)
	}, {
		default: withCtx(() => [createBaseVNode("div", {
			ref: "wrapperRef",
			class: normalizeClass([
				_ctx.nsSelect.e("wrapper"),
				_ctx.nsSelect.is("focused", _ctx.isFocused),
				_ctx.nsSelect.is("hovering", _ctx.states.inputHovering),
				_ctx.nsSelect.is("filterable", _ctx.filterable),
				_ctx.nsSelect.is("disabled", _ctx.selectDisabled)
			]),
			onClick: _cache[7] || (_cache[7] = withModifiers((...args) => _ctx.toggleMenu && _ctx.toggleMenu(...args), ["prevent"]))
		}, [
			_ctx.$slots.prefix ? (openBlock(), createElementBlock("div", {
				key: 0,
				ref: "prefixRef",
				class: normalizeClass(_ctx.nsSelect.e("prefix"))
			}, [renderSlot(_ctx.$slots, "prefix")], 2)) : createCommentVNode("v-if", true),
			createBaseVNode("div", {
				ref: "selectionRef",
				class: normalizeClass([_ctx.nsSelect.e("selection"), _ctx.nsSelect.is("near", _ctx.multiple && !_ctx.$slots.prefix && !!_ctx.states.selected.length)])
			}, [
				_ctx.multiple ? renderSlot(_ctx.$slots, "tag", {
					key: 0,
					data: _ctx.states.selected,
					deleteTag: _ctx.deleteTag,
					selectDisabled: _ctx.selectDisabled
				}, () => [(openBlock(true), createElementBlock(Fragment, null, renderList(_ctx.showTagList, (item) => {
					return openBlock(), createElementBlock("div", {
						key: _ctx.getValueKey(item),
						class: normalizeClass(_ctx.nsSelect.e("selected-item")),
						style: normalizeStyle(_ctx.tagStyle)
					}, [createVNode(_component_el_tag, {
						closable: !_ctx.selectDisabled && !item.isDisabled,
						size: _ctx.collapseTagSize,
						type: _ctx.tagType,
						effect: _ctx.tagEffect,
						"disable-transitions": "",
						onClose: ($event) => _ctx.deleteTag($event, item)
					}, {
						default: withCtx(() => [createBaseVNode("span", { class: normalizeClass(_ctx.nsSelect.e("tags-text")) }, [renderSlot(_ctx.$slots, "label", {
							index: item.index,
							label: item.currentLabel,
							value: item.value
						}, () => [createTextVNode(toDisplayString(item.currentLabel), 1)])], 2)]),
						_: 2
					}, 1032, [
						"closable",
						"size",
						"type",
						"effect",
						"onClose"
					])], 6);
				}), 128)), _ctx.collapseTags && _ctx.states.selected.length > _ctx.maxCollapseTags ? (openBlock(), createBlock(_component_el_tooltip, {
					key: 0,
					ref: "tagTooltipRef",
					disabled: _ctx.dropdownMenuVisible || !_ctx.collapseTagsTooltip,
					"fallback-placements": _ctx.tagTooltip?.fallbackPlacements ?? [
						"bottom",
						"top",
						"right",
						"left"
					],
					effect: _ctx.tagTooltip?.effect ?? _ctx.effect,
					placement: _ctx.tagTooltip?.placement ?? "bottom",
					"popper-class": _ctx.tagTooltip?.popperClass ?? _ctx.popperClass,
					"popper-style": _ctx.tagTooltip?.popperStyle ?? _ctx.popperStyle,
					teleported: _ctx.tagTooltip?.teleported ?? _ctx.teleported,
					"append-to": _ctx.tagTooltip?.appendTo ?? _ctx.appendTo,
					"popper-options": _ctx.tagTooltip?.popperOptions ?? _ctx.popperOptions,
					transition: _ctx.tagTooltip?.transition,
					"show-after": _ctx.tagTooltip?.showAfter,
					"hide-after": _ctx.tagTooltip?.hideAfter,
					"auto-close": _ctx.tagTooltip?.autoClose,
					offset: _ctx.tagTooltip?.offset
				}, {
					default: withCtx(() => [createBaseVNode("div", {
						ref: "collapseItemRef",
						class: normalizeClass([_ctx.nsSelect.e("selected-item"), _ctx.nsSelect.e("collapse-item")])
					}, [createVNode(_component_el_tag, {
						closable: false,
						size: _ctx.collapseTagSize,
						type: _ctx.tagType,
						effect: _ctx.tagEffect,
						"disable-transitions": ""
					}, {
						default: withCtx(() => [createBaseVNode("span", { class: normalizeClass(_ctx.nsSelect.e("tags-text")) }, " + " + toDisplayString(_ctx.states.selected.length - _ctx.maxCollapseTags), 3)]),
						_: 1
					}, 8, [
						"size",
						"type",
						"effect"
					])], 2)]),
					content: withCtx(() => [createBaseVNode("div", {
						ref: "tagMenuRef",
						class: normalizeClass(_ctx.nsSelect.e("selection"))
					}, [(openBlock(true), createElementBlock(Fragment, null, renderList(_ctx.collapseTagList, (item) => {
						return openBlock(), createElementBlock("div", {
							key: _ctx.getValueKey(item),
							class: normalizeClass(_ctx.nsSelect.e("selected-item"))
						}, [createVNode(_component_el_tag, {
							class: "in-tooltip",
							closable: !_ctx.selectDisabled && !item.isDisabled,
							size: _ctx.collapseTagSize,
							type: _ctx.tagType,
							effect: _ctx.tagEffect,
							"disable-transitions": "",
							onClose: ($event) => _ctx.deleteTag($event, item)
						}, {
							default: withCtx(() => [createBaseVNode("span", { class: normalizeClass(_ctx.nsSelect.e("tags-text")) }, [renderSlot(_ctx.$slots, "label", {
								index: item.index,
								label: item.currentLabel,
								value: item.value
							}, () => [createTextVNode(toDisplayString(item.currentLabel), 1)])], 2)]),
							_: 2
						}, 1032, [
							"closable",
							"size",
							"type",
							"effect",
							"onClose"
						])], 2);
					}), 128))], 2)]),
					_: 3
				}, 8, [
					"disabled",
					"fallback-placements",
					"effect",
					"placement",
					"popper-class",
					"popper-style",
					"teleported",
					"append-to",
					"popper-options",
					"transition",
					"show-after",
					"hide-after",
					"auto-close",
					"offset"
				])) : createCommentVNode("v-if", true)]) : createCommentVNode("v-if", true),
				createBaseVNode("div", { class: normalizeClass([
					_ctx.nsSelect.e("selected-item"),
					_ctx.nsSelect.e("input-wrapper"),
					_ctx.nsSelect.is("hidden", !_ctx.filterable || _ctx.selectDisabled || _ctx.multiple && !_ctx.states.inputValue && !_ctx.isFocused)
				]) }, [createBaseVNode("input", {
					id: _ctx.inputId,
					ref: "inputRef",
					value: _ctx.states.inputValue,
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
					"aria-activedescendant": _ctx.hoverOption?.id || void 0,
					"aria-controls": _ctx.contentId,
					"aria-expanded": _ctx.dropdownMenuVisible,
					"aria-label": _ctx.ariaLabel,
					"aria-autocomplete": "none",
					"aria-haspopup": "listbox",
					onKeydown: _cache[0] || (_cache[0] = (...args) => _ctx.handleKeydown && _ctx.handleKeydown(...args)),
					onCompositionstart: _cache[1] || (_cache[1] = (...args) => _ctx.handleCompositionStart && _ctx.handleCompositionStart(...args)),
					onCompositionupdate: _cache[2] || (_cache[2] = (...args) => _ctx.handleCompositionUpdate && _ctx.handleCompositionUpdate(...args)),
					onCompositionend: _cache[3] || (_cache[3] = (...args) => _ctx.handleCompositionEnd && _ctx.handleCompositionEnd(...args)),
					onInput: _cache[4] || (_cache[4] = (...args) => _ctx.onInput && _ctx.onInput(...args)),
					onChange: _cache[5] || (_cache[5] = withModifiers(() => {}, ["stop"])),
					onClick: _cache[6] || (_cache[6] = withModifiers((...args) => _ctx.toggleMenu && _ctx.toggleMenu(...args), ["stop"]))
				}, null, 46, _hoisted_1$9), _ctx.filterable ? (openBlock(), createElementBlock("span", {
					key: 0,
					ref: "calculatorRef",
					"aria-hidden": "true",
					class: normalizeClass(_ctx.nsSelect.e("input-calculator")),
					textContent: toDisplayString(_ctx.states.inputValue)
				}, null, 10, _hoisted_2$7)) : createCommentVNode("v-if", true)], 2),
				_ctx.shouldShowPlaceholder ? (openBlock(), createElementBlock("div", {
					key: 1,
					class: normalizeClass([
						_ctx.nsSelect.e("selected-item"),
						_ctx.nsSelect.e("placeholder"),
						_ctx.nsSelect.is("transparent", !_ctx.hasModelValue || _ctx.expanded && !_ctx.states.inputValue)
					])
				}, [_ctx.hasModelValue ? renderSlot(_ctx.$slots, "label", {
					key: 0,
					index: _ctx.getOption(_ctx.modelValue).index,
					label: _ctx.currentPlaceholder,
					value: _ctx.modelValue
				}, () => [createBaseVNode("span", null, toDisplayString(_ctx.currentPlaceholder), 1)]) : (openBlock(), createElementBlock("span", _hoisted_3$5, toDisplayString(_ctx.currentPlaceholder), 1))], 2)) : createCommentVNode("v-if", true)
			], 2),
			createBaseVNode("div", {
				ref: "suffixRef",
				class: normalizeClass(_ctx.nsSelect.e("suffix"))
			}, [
				_ctx.iconComponent && !_ctx.showClearBtn ? (openBlock(), createBlock(_component_el_icon, {
					key: 0,
					class: normalizeClass([
						_ctx.nsSelect.e("caret"),
						_ctx.nsSelect.e("icon"),
						_ctx.iconReverse
					])
				}, {
					default: withCtx(() => [(openBlock(), createBlock(resolveDynamicComponent(_ctx.iconComponent)))]),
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
					default: withCtx(() => [(openBlock(), createBlock(resolveDynamicComponent(_ctx.clearIcon)))]),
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
					default: withCtx(() => [(openBlock(), createBlock(resolveDynamicComponent(_ctx.validateIcon)))]),
					_: 1
				}, 8, ["class"])) : createCommentVNode("v-if", true)
			], 2)
		], 2)]),
		content: withCtx(() => [createVNode(_component_el_select_menu, { ref: "menuRef" }, {
			default: withCtx(() => [
				_ctx.$slots.header ? (openBlock(), createElementBlock("div", {
					key: 0,
					class: normalizeClass(_ctx.nsSelect.be("dropdown", "header")),
					onClick: _cache[8] || (_cache[8] = withModifiers(() => {}, ["stop"]))
				}, [renderSlot(_ctx.$slots, "header")], 2)) : createCommentVNode("v-if", true),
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
					onScroll: _ctx.popupScroll,
					onEndReached: _ctx.endReached
				}, {
					default: withCtx(() => [_ctx.showNewOption ? (openBlock(), createBlock(_component_el_option, {
						key: 0,
						value: _ctx.states.inputValue,
						created: true
					}, null, 8, ["value"])) : createCommentVNode("v-if", true), createVNode(_component_el_options, null, {
						default: withCtx(() => [renderSlot(_ctx.$slots, "default", {}, () => [(openBlock(true), createElementBlock(Fragment, null, renderList(_ctx.options, (option, index) => {
							return openBlock(), createElementBlock(Fragment, { key: index }, [_ctx.getOptions(option)?.length ? (openBlock(), createBlock(_component_el_option_group, {
								key: 0,
								label: _ctx.getLabel(option),
								disabled: _ctx.getDisabled(option)
							}, {
								default: withCtx(() => [(openBlock(true), createElementBlock(Fragment, null, renderList(_ctx.getOptions(option), (item) => {
									return openBlock(), createBlock(_component_el_option, mergeProps({ key: _ctx.getValue(item) }, { ref_for: true }, _ctx.getOptionProps(item)), null, 16);
								}), 128))]),
								_: 2
							}, 1032, ["label", "disabled"])) : (openBlock(), createBlock(_component_el_option, mergeProps({
								key: 1,
								ref_for: true
							}, _ctx.getOptionProps(option)), null, 16))], 64);
						}), 128))])]),
						_: 3
					})]),
					_: 3
				}, 8, [
					"id",
					"wrap-class",
					"view-class",
					"class",
					"aria-label",
					"onScroll",
					"onEndReached"
				]), [[vShow, _ctx.states.options.size > 0 && !_ctx.loading]]),
				_ctx.$slots.loading && _ctx.loading ? (openBlock(), createElementBlock("div", {
					key: 1,
					class: normalizeClass(_ctx.nsSelect.be("dropdown", "loading"))
				}, [renderSlot(_ctx.$slots, "loading")], 2)) : _ctx.loading || _ctx.filteredOptionsCount === 0 ? (openBlock(), createElementBlock("div", {
					key: 2,
					class: normalizeClass(_ctx.nsSelect.be("dropdown", "empty"))
				}, [renderSlot(_ctx.$slots, "empty", {}, () => [createBaseVNode("span", null, toDisplayString(_ctx.emptyText), 1)])], 2)) : createCommentVNode("v-if", true),
				_ctx.$slots.footer ? (openBlock(), createElementBlock("div", {
					key: 3,
					class: normalizeClass(_ctx.nsSelect.be("dropdown", "footer")),
					onClick: _cache[9] || (_cache[9] = withModifiers(() => {}, ["stop"]))
				}, [renderSlot(_ctx.$slots, "footer")], 2)) : createCommentVNode("v-if", true)
			]),
			_: 3
		}, 512)]),
		_: 3
	}, 8, [
		"visible",
		"placement",
		"teleported",
		"popper-class",
		"popper-style",
		"popper-options",
		"fallback-placements",
		"effect",
		"transition",
		"persistent",
		"append-to",
		"show-arrow",
		"offset",
		"onBeforeShow"
	])], 16)), [[
		_directive_click_outside,
		_ctx.handleClickOutside,
		_ctx.popperRef
	]]);
}
// node_modules/element-plus/es/components/select/index.mjs
var ElSelect = withInstall(/*#__PURE__*/ _plugin_vue_export_helper_default$1(select_vue_vue_type_script_lang_default, [["render", _sfc_render]]), {
	Option: option_default,
	OptionGroup: option_group_default
});
var ElOption = withNoopInstall(option_default);
withNoopInstall(option_group_default);
// node_modules/element-plus/es/components/config-provider/src/constants.mjs
var configProviderContextKey = Symbol();
// node_modules/element-plus/es/components/config-provider/src/hooks/use-global-config.mjs
var globalConfig = /* @__PURE__ */ ref();
function useGlobalConfig(key, defaultValue = void 0) {
	const config = getCurrentInstance() ? inject(configProviderContextKey, globalConfig) : globalConfig;
	if (key) return computed(() => config.value?.[key] ?? defaultValue);
	else return config;
}
var provideGlobalConfig = (config, app, global = false) => {
	const inSetup = !!getCurrentInstance();
	const oldConfig = inSetup ? useGlobalConfig() : void 0;
	const provideFn = app?.provide ?? (inSetup ? provide : void 0);
	if (!provideFn) {
		debugWarn("provideGlobalConfig", "provideGlobalConfig() can only be used inside setup().");
		return;
	}
	const context = computed(() => {
		const cfg = unref(config);
		if (!oldConfig?.value) return cfg;
		return mergeConfig(oldConfig.value, cfg);
	});
	provideFn(configProviderContextKey, context);
	provideFn(localeContextKey, computed(() => context.value.locale));
	provideFn(namespaceContextKey, computed(() => context.value.namespace));
	provideFn(zIndexContextKey, computed(() => context.value.zIndex));
	provideFn(SIZE_INJECTION_KEY, { size: computed(() => context.value.size || "") });
	provideFn(emptyValuesContextKey, computed(() => ({
		emptyValues: context.value.emptyValues,
		valueOnClear: context.value.valueOnClear
	})));
	if (global || !globalConfig.value) globalConfig.value = context.value;
	return context;
};
var mergeConfig = (a, b) => {
	const keys = [.../* @__PURE__ */ new Set([...keysOf(a), ...keysOf(b)])];
	const obj = {};
	for (const key of keys) obj[key] = b[key] !== void 0 ? b[key] : a[key];
	return obj;
};
// node_modules/element-plus/es/components/config-provider/src/config-provider-props.mjs
var configProviderProps = buildProps({
	/**
	* @description Controlling if the users want a11y features
	*/
	a11y: {
		type: Boolean,
		default: true
	},
	/**
	* @description Locale Object
	*/
	locale: { type: definePropType(Object) },
	/**
	* @description global component size
	*/
	size: useSizeProp,
	/**
	* @description button related configuration, [see the following table](https://element-plus.org/en-US/component/config-provider.html#button-attribute)
	*/
	button: { type: definePropType(Object) },
	/**
	* @description card related configuration, [see the following table](https://element-plus.org/en-US/component/config-provider.html#card-attribute)
	*/
	card: { type: definePropType(Object) },
	/**
	* @description dialog related configuration, [see the following table](https://element-plus.org/en-US/component/config-provider.html#dialog-attribute)
	*/
	dialog: { type: definePropType(Object) },
	/**
	* @description link related configuration, [see the following table](https://element-plus.org/en-US/component/config-provider.html#link-attribute)
	*/
	link: { type: definePropType(Object) },
	/**
	* @description features at experimental stage to be added, all features are default to be set to false, [see the following table](https://element-plus.org/en-US/component/config-provider.html#experimental-features)                                                                            | ^[object]
	*/
	experimentalFeatures: { type: definePropType(Object) },
	/**
	* @description Controls if we should handle keyboard navigation
	*/
	keyboardNavigation: {
		type: Boolean,
		default: true
	},
	/**
	* @description message related configuration, [see the following table](https://element-plus.org/en-US/component/config-provider.html#message-attribute)
	*/
	message: { type: definePropType(Object) },
	/**
	* @description global Initial zIndex
	*/
	zIndex: Number,
	/**
	* @description global component className prefix (cooperated with [$namespace](https://github.com/element-plus/element-plus/blob/dev/packages/theme-chalk/src/mixins/config.scss#L1)) | ^[string]
	*/
	namespace: {
		type: String,
		default: "el"
	},
	/**
	* @description table related configuration, [see the following table](https://element-plus.org/en-US/component/config-provider.html#table-attribute)
	*/
	table: { type: definePropType(Object) },
	...useEmptyValuesProps
});
// node_modules/element-plus/es/components/config-provider/src/config-provider.mjs
var messageConfig = { placement: "top" };
// node_modules/element-plus/es/components/config-provider/index.mjs
var ElConfigProvider = withInstall(/* @__PURE__ */ defineComponent({
	name: "ElConfigProvider",
	props: configProviderProps,
	setup(props, { slots }) {
		const config = provideGlobalConfig(props);
		watch(() => props.message, (val) => {
			Object.assign(messageConfig, config?.value?.message ?? {}, val ?? {});
		}, {
			immediate: true,
			deep: true
		});
		return () => renderSlot(slots, "default", { config: config?.value });
	}
}));
// node_modules/element-plus/es/components/pagination/src/constants.mjs
var elPaginationKey = Symbol("elPaginationKey");
// node_modules/element-plus/es/utils/typescript.mjs
var mutable = (val) => val;
// node_modules/element-plus/es/hooks/use-deprecated/index.mjs
var useDeprecated = ({ from, replacement, scope, version, ref, type = "API" }, condition) => {
	watch(() => unref(condition), (val) => {
		if (val) debugWarn(scope, `[${type}] ${from} is about to be deprecated in version ${version}, please use ${replacement} instead.
For more detail, please visit: ${ref}
`);
	}, { immediate: true });
};
// node_modules/element-plus/es/components/pagination/src/components/prev.mjs
var paginationPrevProps = buildProps({
	disabled: Boolean,
	currentPage: {
		type: Number,
		default: 1
	},
	prevText: { type: String },
	prevIcon: { type: iconPropType }
});
var paginationPrevEmits = { click: (evt) => evt instanceof MouseEvent };
// node_modules/element-plus/es/components/pagination/src/components/prev.vue_vue_type_script_setup_true_lang.mjs
var _hoisted_1$8 = [
	"disabled",
	"aria-label",
	"aria-disabled"
];
var _hoisted_2$6 = { key: 0 };
// node_modules/element-plus/es/components/pagination/src/components/prev2.mjs
var prev_default = /*@__PURE__*/ defineComponent({
	name: "ElPaginationPrev",
	__name: "prev",
	props: paginationPrevProps,
	emits: paginationPrevEmits,
	setup(__props) {
		const props = __props;
		const { t } = useLocale();
		const internalDisabled = computed(() => props.disabled || props.currentPage <= 1);
		return (_ctx, _cache) => {
			return openBlock(), createElementBlock("button", {
				type: "button",
				class: "btn-prev",
				disabled: internalDisabled.value,
				"aria-label": _ctx.prevText || unref(t)("el.pagination.prev"),
				"aria-disabled": internalDisabled.value,
				onClick: _cache[0] || (_cache[0] = ($event) => _ctx.$emit("click", $event))
			}, [_ctx.prevText ? (openBlock(), createElementBlock("span", _hoisted_2$6, toDisplayString(_ctx.prevText), 1)) : (openBlock(), createBlock(unref(ElIcon), { key: 1 }, {
				default: withCtx(() => [(openBlock(), createBlock(resolveDynamicComponent(_ctx.prevIcon)))]),
				_: 1
			}))], 8, _hoisted_1$8);
		};
	}
});
// node_modules/element-plus/es/components/pagination/src/components/next.mjs
var paginationNextProps = buildProps({
	disabled: Boolean,
	currentPage: {
		type: Number,
		default: 1
	},
	pageCount: {
		type: Number,
		default: 50
	},
	nextText: { type: String },
	nextIcon: { type: iconPropType }
});
// node_modules/element-plus/es/components/pagination/src/components/next.vue_vue_type_script_setup_true_lang.mjs
var _hoisted_1$7 = [
	"disabled",
	"aria-label",
	"aria-disabled"
];
var _hoisted_2$5 = { key: 0 };
// node_modules/element-plus/es/components/pagination/src/components/next2.mjs
var next_default = /*@__PURE__*/ defineComponent({
	name: "ElPaginationNext",
	__name: "next",
	props: paginationNextProps,
	emits: ["click"],
	setup(__props) {
		const props = __props;
		const { t } = useLocale();
		const internalDisabled = computed(() => props.disabled || props.currentPage === props.pageCount || props.pageCount === 0);
		return (_ctx, _cache) => {
			return openBlock(), createElementBlock("button", {
				type: "button",
				class: "btn-next",
				disabled: internalDisabled.value,
				"aria-label": _ctx.nextText || unref(t)("el.pagination.next"),
				"aria-disabled": internalDisabled.value,
				onClick: _cache[0] || (_cache[0] = ($event) => _ctx.$emit("click", $event))
			}, [_ctx.nextText ? (openBlock(), createElementBlock("span", _hoisted_2$5, toDisplayString(_ctx.nextText), 1)) : (openBlock(), createBlock(unref(ElIcon), { key: 1 }, {
				default: withCtx(() => [(openBlock(), createBlock(resolveDynamicComponent(_ctx.nextIcon)))]),
				_: 1
			}))], 8, _hoisted_1$7);
		};
	}
});
// node_modules/element-plus/es/components/pagination/src/usePagination.mjs
var usePagination = () => inject(elPaginationKey, {});
// node_modules/element-plus/es/components/pagination/src/components/sizes2.mjs
var sizes_default = /*@__PURE__*/ defineComponent({
	name: "ElPaginationSizes",
	__name: "sizes",
	props: buildProps({
		pageSize: {
			type: Number,
			required: true
		},
		pageSizes: {
			type: definePropType(Array),
			default: () => mutable([
				10,
				20,
				30,
				40,
				50,
				100
			])
		},
		popperClass: {
			type: definePropType([
				String,
				Array,
				Object,
				Boolean
			]),
			default: void 0
		},
		popperStyle: {
			type: definePropType([
				String,
				Array,
				Object,
				Boolean
			]),
			default: void 0
		},
		disabled: Boolean,
		teleported: Boolean,
		size: {
			type: String,
			values: componentSizes
		},
		appendSizeTo: String
	}),
	emits: ["page-size-change"],
	setup(__props, { emit: __emit }) {
		const props = __props;
		const emit = __emit;
		const { t } = useLocale();
		const ns = useNamespace("pagination");
		const pagination = usePagination();
		const innerPageSize = /* @__PURE__ */ ref(props.pageSize);
		watch(() => props.pageSizes, (newVal, oldVal) => {
			if (isEqual(newVal, oldVal)) return;
			if (isArray$1(newVal)) {
				const pageSize = newVal.includes(props.pageSize) ? props.pageSize : props.pageSizes[0];
				emit("page-size-change", pageSize);
			}
		});
		watch(() => props.pageSize, (newVal) => {
			innerPageSize.value = newVal;
		});
		const innerPageSizes = computed(() => props.pageSizes);
		function handleChange(val) {
			if (val !== innerPageSize.value) {
				innerPageSize.value = val;
				pagination.handleSizeChange?.(Number(val));
			}
		}
		return (_ctx, _cache) => {
			return openBlock(), createElementBlock("span", { class: normalizeClass(unref(ns).e("sizes")) }, [createVNode(unref(ElSelect), {
				"model-value": innerPageSize.value,
				disabled: _ctx.disabled,
				"popper-class": _ctx.popperClass,
				"popper-style": _ctx.popperStyle,
				size: _ctx.size,
				teleported: _ctx.teleported,
				"validate-event": false,
				"append-to": _ctx.appendSizeTo,
				onChange: handleChange
			}, {
				default: withCtx(() => [(openBlock(true), createElementBlock(Fragment, null, renderList(innerPageSizes.value, (item) => {
					return openBlock(), createBlock(unref(ElOption), {
						key: item,
						value: item,
						label: item + unref(t)("el.pagination.pagesize")
					}, null, 8, ["value", "label"]);
				}), 128))]),
				_: 1
			}, 8, [
				"model-value",
				"disabled",
				"popper-class",
				"popper-style",
				"size",
				"teleported",
				"append-to"
			])], 2);
		};
	}
});
// node_modules/element-plus/es/components/input/src/input.mjs
/**
* @deprecated Removed after 3.0.0, Use `InputProps` instead.
*/
var inputProps = buildProps({
	/**
	* @description native input id
	*/
	id: {
		type: String,
		default: void 0
	},
	/**
	* @description input box size
	*/
	size: useSizeProp,
	/**
	* @description whether to disable
	*/
	disabled: {
		type: Boolean,
		default: void 0
	},
	/**
	* @description binding value
	*/
	modelValue: {
		type: definePropType([
			String,
			Number,
			Object
		]),
		default: ""
	},
	/**
	* @description v-model modifiers, reference [Vue modifiers](https://vuejs.org/guide/essentials/forms.html#modifiers)
	*/
	modelModifiers: {
		type: definePropType(Object),
		default: () => ({})
	},
	/**
	* @description same as `maxlength` in native input
	*/
	maxlength: { type: [String, Number] },
	/**
	* @description same as `minlength` in native input
	*/
	minlength: { type: [String, Number] },
	/**
	* @description type of input, see more in [MDN](https://developer.mozilla.org/en-US/docs/Web/HTML/Element/input#Form_%3Cinput%3E_types)
	*/
	type: {
		type: definePropType(String),
		default: "text"
	},
	/**
	* @description control the resizability
	*/
	resize: {
		type: String,
		values: [
			"none",
			"both",
			"horizontal",
			"vertical"
		]
	},
	/**
	* @description whether textarea has an adaptive height
	*/
	autosize: {
		type: definePropType([Boolean, Object]),
		default: false
	},
	/**
	* @description native input autocomplete
	*/
	autocomplete: {
		type: definePropType(String),
		default: "off"
	},
	/**
	* @description format content
	*/
	formatter: { type: Function },
	/**
	* @description parse content
	*/
	parser: { type: Function },
	/**
	* @description placeholder
	*/
	placeholder: { type: String },
	/**
	* @description native input form
	*/
	form: { type: String },
	/**
	* @description native input readonly
	*/
	readonly: Boolean,
	/**
	* @description whether to show clear button
	*/
	clearable: Boolean,
	/**
	* @description custom clear icon component
	*/
	clearIcon: {
		type: iconPropType,
		default: circle_close_default
	},
	/**
	* @description toggleable password input
	*/
	showPassword: Boolean,
	/**
	* @description word count
	*/
	showWordLimit: Boolean,
	/**
	* @description word count position, valid when `show-word-limit` is true
	*/
	wordLimitPosition: {
		type: String,
		values: ["inside", "outside"],
		default: "inside"
	},
	/**
	* @description suffix icon
	*/
	suffixIcon: { type: iconPropType },
	/**
	* @description prefix icon
	*/
	prefixIcon: { type: iconPropType },
	/**
	* @description container role, internal properties provided for use by the picker component
	*/
	containerRole: {
		type: String,
		default: void 0
	},
	/**
	* @description input tabindex
	*/
	tabindex: {
		type: [String, Number],
		default: 0
	},
	/**
	* @description whether to trigger form validation
	*/
	validateEvent: {
		type: Boolean,
		default: true
	},
	/**
	* @description input or textarea element style
	*/
	inputStyle: {
		type: definePropType([
			Object,
			Array,
			String,
			Boolean
		]),
		default: () => mutable({})
	},
	/**
	* @description Count graphemes of input value. If it's set, native maxlength and minlength won't be used.
	*/
	countGraphemes: { type: definePropType(Function) },
	/**
	* @description native input autofocus
	*/
	autofocus: Boolean,
	rows: {
		type: Number,
		default: 2
	},
	...useAriaProps(["ariaLabel"]),
	/**
	* @description native input mode for virtual keyboards
	*/
	inputmode: {
		type: definePropType(String),
		default: void 0
	},
	/**
	* @description same as `name` in native input
	*/
	name: String
});
var inputEmits = {
	[UPDATE_MODEL_EVENT]: (value) => isString(value),
	input: (value) => isString(value),
	change: (value, evt) => isString(value) && (evt instanceof Event || evt === void 0),
	focus: (evt) => evt instanceof FocusEvent,
	blur: (evt) => evt instanceof FocusEvent,
	clear: (evt) => evt === void 0 || evt instanceof MouseEvent,
	mouseleave: (evt) => evt instanceof MouseEvent,
	mouseenter: (evt) => evt instanceof MouseEvent,
	keydown: (evt) => evt instanceof Event,
	compositionstart: (evt) => evt instanceof CompositionEvent,
	compositionupdate: (evt) => evt instanceof CompositionEvent,
	compositionend: (evt) => evt instanceof CompositionEvent
};
markRaw(circle_close_default);
// node_modules/element-plus/es/hooks/use-attrs/index.mjs
var DEFAULT_EXCLUDE_KEYS = ["class", "style"];
var LISTENER_PREFIX = /^on[A-Z]/;
var useAttrs = (params = {}) => {
	const { excludeListeners = false, excludeKeys } = params;
	const allExcludeKeys = computed(() => {
		return (excludeKeys?.value || []).concat(DEFAULT_EXCLUDE_KEYS);
	});
	const instance = getCurrentInstance();
	if (!instance) {
		debugWarn("use-attrs", "getCurrentInstance() returned null. useAttrs() must be called at the top of a setup function");
		return computed(() => ({}));
	}
	return computed(() => fromPairs(Object.entries(instance.proxy?.$attrs).filter(([key]) => !allExcludeKeys.value.includes(key) && !(excludeListeners && LISTENER_PREFIX.test(key)))));
};
// node_modules/element-plus/es/hooks/use-cursor/index.mjs
function useCursor(input) {
	let selectionInfo;
	function recordCursor() {
		if (input.value == void 0) return;
		const { selectionStart, selectionEnd, value } = input.value;
		if (selectionStart == null || selectionEnd == null) return;
		selectionInfo = {
			selectionStart,
			selectionEnd,
			value,
			beforeTxt: value.slice(0, Math.max(0, selectionStart)),
			afterTxt: value.slice(Math.max(0, selectionEnd))
		};
	}
	function setCursor() {
		if (input.value == void 0 || selectionInfo == void 0) return;
		const { value } = input.value;
		const { beforeTxt, afterTxt, selectionStart } = selectionInfo;
		if (beforeTxt == void 0 || afterTxt == void 0 || selectionStart == void 0) return;
		let startPos = value.length;
		if (value.endsWith(afterTxt)) startPos = value.length - afterTxt.length;
		else if (value.startsWith(beforeTxt)) startPos = beforeTxt.length;
		else {
			const beforeLastChar = beforeTxt[selectionStart - 1];
			const newIndex = value.indexOf(beforeLastChar, selectionStart - 1);
			if (newIndex !== -1) startPos = newIndex + 1;
		}
		input.value.setSelectionRange(startPos, startPos);
	}
	return [recordCursor, setCursor];
}
// node_modules/element-plus/es/components/input/src/utils.mjs
var hiddenTextarea = void 0;
var HIDDEN_STYLE = {
	height: "0",
	visibility: "hidden",
	overflow: isFirefox() ? "" : "hidden",
	position: "absolute",
	"z-index": "-1000",
	top: "0",
	right: "0"
};
var CONTEXT_STYLE = [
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
var looseToNumber = (val) => {
	const n = Number.parseFloat(val);
	return Number.isNaN(n) ? val : n;
};
function calculateNodeStyling(targetElement) {
	const style = window.getComputedStyle(targetElement);
	const boxSizing = style.getPropertyValue("box-sizing");
	const paddingSize = Number.parseFloat(style.getPropertyValue("padding-bottom")) + Number.parseFloat(style.getPropertyValue("padding-top"));
	const borderSize = Number.parseFloat(style.getPropertyValue("border-bottom-width")) + Number.parseFloat(style.getPropertyValue("border-top-width"));
	return {
		contextStyle: CONTEXT_STYLE.map((name) => [name, style.getPropertyValue(name)]),
		paddingSize,
		borderSize,
		boxSizing
	};
}
function calcTextareaHeight(targetElement, minRows = 1, maxRows) {
	if (!hiddenTextarea) {
		hiddenTextarea = document.createElement("textarea");
		let hostNode = document.body;
		if (!isFirefox() && targetElement.parentNode) hostNode = targetElement.parentNode;
		hostNode.appendChild(hiddenTextarea);
	}
	const { paddingSize, borderSize, boxSizing, contextStyle } = calculateNodeStyling(targetElement);
	contextStyle.forEach(([key, value]) => hiddenTextarea?.style.setProperty(key, value));
	Object.entries(HIDDEN_STYLE).forEach(([key, value]) => hiddenTextarea?.style.setProperty(key, value, "important"));
	hiddenTextarea.value = targetElement.value || targetElement.placeholder || "";
	let height = hiddenTextarea.scrollHeight;
	const result = {};
	if (boxSizing === "border-box") height = height + borderSize;
	else if (boxSizing === "content-box") height = height - paddingSize;
	hiddenTextarea.value = "";
	const singleRowHeight = hiddenTextarea.scrollHeight - paddingSize;
	if (isNumber(minRows)) {
		let minHeight = singleRowHeight * minRows;
		if (boxSizing === "border-box") minHeight = minHeight + paddingSize + borderSize;
		height = Math.max(minHeight, height);
		result.minHeight = `${minHeight}px`;
	}
	if (isNumber(maxRows)) {
		let maxHeight = singleRowHeight * maxRows;
		if (boxSizing === "border-box") maxHeight = maxHeight + paddingSize + borderSize;
		height = Math.min(maxHeight, height);
	}
	result.height = `${height}px`;
	hiddenTextarea.parentNode?.removeChild(hiddenTextarea);
	hiddenTextarea = void 0;
	return result;
}
// node_modules/element-plus/es/components/input/src/input.vue_vue_type_script_setup_true_lang.mjs
var _hoisted_1$6 = [
	"id",
	"name",
	"minlength",
	"maxlength",
	"type",
	"disabled",
	"readonly",
	"autocomplete",
	"tabindex",
	"aria-label",
	"placeholder",
	"form",
	"autofocus",
	"role",
	"inputmode"
];
var _hoisted_2$4 = ["aria-label"];
var _hoisted_3$4 = [
	"id",
	"name",
	"minlength",
	"maxlength",
	"tabindex",
	"disabled",
	"readonly",
	"autocomplete",
	"aria-label",
	"placeholder",
	"form",
	"autofocus",
	"rows",
	"role",
	"inputmode"
];
var _hoisted_4$3 = ["aria-label"];
var COMPONENT_NAME = "ElInput";
// node_modules/element-plus/es/components/input/index.mjs
var ElInput = withInstall(/*@__PURE__*/ defineComponent({
	name: COMPONENT_NAME,
	inheritAttrs: false,
	__name: "input",
	props: inputProps,
	emits: inputEmits,
	setup(__props, { expose: __expose, emit: __emit }) {
		const props = __props;
		const emit = __emit;
		const rawAttrs = useAttrs$1();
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
		const wrapperKls = computed(() => [nsInput.e("wrapper"), nsInput.is("focus", isFocused.value)]);
		const attrs = useAttrs();
		const maxlength = computed(() => props.maxlength?.toString());
		const { form: elForm, formItem: elFormItem } = useFormItem();
		const { inputId } = useFormItemInputId(props, { formItemContext: elFormItem });
		const inputSize = useFormSize();
		const inputDisabled = useFormDisabled();
		const nsInput = useNamespace("input");
		const nsTextarea = useNamespace("textarea");
		const { t } = useLocale();
		const input = /* @__PURE__ */ shallowRef();
		const textarea = /* @__PURE__ */ shallowRef();
		const hovering = /* @__PURE__ */ ref(false);
		const passwordVisible = /* @__PURE__ */ ref(false);
		const countStyle = /* @__PURE__ */ ref();
		const clearIconStyle = /* @__PURE__ */ ref();
		const textareaCalcStyle = /* @__PURE__ */ shallowRef(props.inputStyle);
		const saveValue = /* @__PURE__ */ ref("");
		let passwordFocusValue;
		const textareaHeight = /* @__PURE__ */ ref();
		const _ref = computed(() => input.value || textarea.value);
		const { wrapperRef, isFocused, handleFocus, handleBlur } = useFocusController(_ref, {
			disabled: inputDisabled,
			afterFocus() {
				if (props.showPassword) passwordFocusValue = _ref.value?.value;
			},
			beforeBlur(event) {
				if (props.showPassword) {
					const target = _ref.value;
					if (event.relatedTarget && target?.parentElement?.contains(event.relatedTarget)) return;
					const value = target?.value;
					if (!isNil(value) && !isNil(passwordFocusValue) && value !== passwordFocusValue) target?.dispatchEvent(new Event("change", { bubbles: true }));
					passwordFocusValue = void 0;
				}
			},
			afterBlur() {
				if (props.validateEvent) elFormItem?.validate?.("blur").catch(NOOP);
			}
		});
		const needStatusIcon = computed(() => elForm?.statusIcon ?? false);
		const validateState = computed(() => elFormItem?.validateState || "");
		const validateIcon = computed(() => validateState.value && ValidateComponentsMap[validateState.value]);
		const passwordIcon = computed(() => passwordVisible.value ? view_default : hide_default);
		const containerStyle = computed(() => [rawAttrs.style]);
		const textareaStyle = computed(() => [
			props.inputStyle,
			textareaCalcStyle.value,
			{ resize: props.resize },
			textareaHeight.value ? { height: textareaHeight.value } : void 0
		]);
		const nativeInputValue = computed(() => isNil(props.modelValue) ? "" : String(props.modelValue));
		const renderClear = computed(() => props.clearable && !inputDisabled.value && !props.readonly);
		const showClear = computed(() => renderClear.value && !!nativeInputValue.value && (isFocused.value || hovering.value));
		const renderPassword = computed(() => props.showPassword && !inputDisabled.value);
		const showPwdVisible = computed(() => renderPassword.value && !!nativeInputValue.value);
		const isWordLimitVisible = computed(() => props.showWordLimit && !!maxlength.value && (props.type === "text" || props.type === "textarea") && !inputDisabled.value && !props.readonly && !props.showPassword);
		const textLength = computed(() => {
			if (props.countGraphemes && props.showWordLimit) return props.countGraphemes(nativeInputValue.value);
			return nativeInputValue.value.length;
		});
		const wordLimitLabel = computed(() => t("el.input.characters", {
			count: textLength.value,
			max: maxlength.value ?? ""
		}));
		const inputExceed = computed(() => !!isWordLimitVisible.value && textLength.value > Number(maxlength.value));
		const suffixVisible = computed(() => !!slots.suffix || !!props.suffixIcon || props.clearable || props.showPassword || isWordLimitVisible.value || !!validateState.value && needStatusIcon.value);
		const hasModelModifiers = computed(() => !!Object.keys(props.modelModifiers).length);
		const [recordCursor, setCursor] = useCursor(input);
		let rAFId;
		useResizeObserver(textarea, (entries) => {
			onceInitSizeTextarea();
			if (!isWordLimitVisible.value && !renderClear.value || props.resize !== "both" && props.resize !== "horizontal") return;
			const { width } = entries[0].target.getBoundingClientRect();
			const updateStyle = () => {
				rAFId = void 0;
				countStyle.value = { 
				/** right: 100% - (width - right(10)) */
right: `calc(100% - ${width - 10}px)` };
				clearIconStyle.value = { 
				/** right: 100% - (width - right(11)) */
right: `calc(100% - ${width - 11}px)` };
			};
			rAFId && cAF(rAFId);
			rAFId = rAF(updateStyle);
		});
		const resizeTextarea = () => {
			const { type, autosize } = props;
			if (!isClient || type !== "textarea" || !textarea.value) return;
			if (autosize) {
				const minRows = isObject$2(autosize) ? autosize.minRows : void 0;
				const maxRows = isObject$2(autosize) ? autosize.maxRows : void 0;
				const textareaStyle = calcTextareaHeight(textarea.value, minRows, maxRows);
				textareaCalcStyle.value = {
					overflowY: "hidden",
					...textareaStyle
				};
				nextTick(() => {
					textarea.value.offsetHeight;
					textareaCalcStyle.value = textareaStyle;
				});
			} else textareaCalcStyle.value = { minHeight: calcTextareaHeight(textarea.value).minHeight };
		};
		const createOnceInitResize = (resizeTextarea) => {
			let isInit = false;
			return () => {
				if (isInit || !props.autosize) {
					if (props.resize !== "none") setTimeout(() => {
						textareaHeight.value = textarea.value?.style.height;
					});
					return;
				}
				if (!(textarea.value?.offsetParent === null)) {
					setTimeout(resizeTextarea);
					isInit = true;
				}
			};
		};
		const onceInitSizeTextarea = createOnceInitResize(resizeTextarea);
		const setNativeInputValue = () => {
			const input = _ref.value;
			const formatterValue = props.formatter ? props.formatter(nativeInputValue.value) : nativeInputValue.value;
			if (!input || input.value === formatterValue || props.type === "file") return;
			input.value = formatterValue;
		};
		const formatValue = (value) => {
			const { trim, number } = props.modelModifiers;
			if (trim) value = value.trim();
			if (number) value = `${looseToNumber(value)}`;
			if (props.formatter && props.parser) value = props.parser(value);
			return value;
		};
		const handleInput = async (event) => {
			if (isComposing.value) return;
			const { lazy } = props.modelModifiers;
			let { value } = event.target;
			let shouldForceNativeUpdate = false;
			if (lazy) {
				emit(INPUT_EVENT, value);
				return;
			}
			value = formatValue(value);
			if (props.countGraphemes && maxlength.value != null) {
				const limit = Number(maxlength.value);
				const graphemes = props.countGraphemes(value);
				const saveGraphemes = props.countGraphemes(saveValue.value);
				if (graphemes > limit && graphemes > saveGraphemes) {
					if (saveGraphemes > limit) {
						value = saveValue.value;
						shouldForceNativeUpdate = true;
					} else {
						const prevValue = saveValue.value;
						const nextValue = value;
						let prefixLen = 0;
						while (prefixLen < prevValue.length && prefixLen < nextValue.length && prevValue[prefixLen] === nextValue[prefixLen]) prefixLen++;
						let prevSuffixIndex = prevValue.length;
						let nextSuffixIndex = nextValue.length;
						while (prevSuffixIndex > prefixLen && nextSuffixIndex > prefixLen && prevValue[prevSuffixIndex - 1] === nextValue[nextSuffixIndex - 1]) {
							prevSuffixIndex--;
							nextSuffixIndex--;
						}
						const before = nextValue.slice(0, prefixLen);
						const removed = prevValue.slice(prefixLen, prevSuffixIndex);
						const inserted = nextValue.slice(prefixLen, nextSuffixIndex);
						const after = nextValue.slice(nextSuffixIndex);
						const baseCount = saveGraphemes - props.countGraphemes(removed);
						const availableInserted = Math.max(0, limit - baseCount);
						let acceptedInserted = "";
						if (availableInserted > 0) {
							if (typeof Intl !== "undefined" && "Segmenter" in Intl) {
								const segmenter = new Intl.Segmenter(void 0, { granularity: "grapheme" });
								for (const { segment } of segmenter.segment(inserted)) {
									const candidate = acceptedInserted + segment;
									if (props.countGraphemes(candidate) > availableInserted) break;
									acceptedInserted = candidate;
								}
							} else for (const char of Array.from(inserted)) {
								const candidate = acceptedInserted + char;
								if (props.countGraphemes(candidate) > availableInserted) break;
								acceptedInserted = candidate;
							}
						}
						value = before + acceptedInserted + after;
						shouldForceNativeUpdate = true;
					}
				}
			}
			if (String(value) === nativeInputValue.value) {
				if (props.formatter || shouldForceNativeUpdate) {
					const target = event.target;
					const blockedValue = target.value;
					const selectionStart = target.selectionStart;
					const selectionEnd = target.selectionEnd;
					setNativeInputValue();
					if (shouldForceNativeUpdate && _ref.value && selectionStart != null && selectionEnd != null) {
						const restoredValue = _ref.value.value;
						const afterTxt = blockedValue.slice(Math.max(0, selectionEnd));
						let caretPos = Math.min(selectionStart, restoredValue.length);
						if (afterTxt && restoredValue.endsWith(afterTxt)) caretPos = restoredValue.length - afterTxt.length;
						_ref.value.setSelectionRange(caretPos, caretPos);
					}
				}
				return;
			}
			saveValue.value = value;
			recordCursor();
			emit(UPDATE_MODEL_EVENT, value);
			emit(INPUT_EVENT, value);
			await nextTick();
			if (props.formatter && props.parser || !hasModelModifiers.value) setNativeInputValue();
			setCursor();
		};
		const handleChange = async (event) => {
			let { value } = event.target;
			if (props.showPassword) passwordFocusValue = value;
			value = formatValue(value);
			if (props.modelModifiers.lazy) emit(UPDATE_MODEL_EVENT, value);
			emit(CHANGE_EVENT, value, event);
			await nextTick();
			setNativeInputValue();
		};
		const { isComposing, handleCompositionStart, handleCompositionUpdate, handleCompositionEnd } = useComposition({
			emit,
			afterComposition: handleInput
		});
		const handlePasswordVisible = () => {
			passwordVisible.value = !passwordVisible.value;
		};
		const focus = () => _ref.value?.focus();
		const blur = () => _ref.value?.blur();
		const handleMouseLeave = (evt) => {
			hovering.value = false;
			emit("mouseleave", evt);
		};
		const handleMouseEnter = (evt) => {
			hovering.value = true;
			emit("mouseenter", evt);
		};
		const handleKeydown = (evt) => {
			emit("keydown", evt);
		};
		const select = () => {
			_ref.value?.select();
		};
		const clear = (evt) => {
			emit(UPDATE_MODEL_EVENT, "");
			passwordFocusValue = "";
			emit(CHANGE_EVENT, "");
			emit("clear", evt);
			emit(INPUT_EVENT, "");
		};
		watch(() => props.modelValue, () => {
			nextTick(() => {
				resizeTextarea();
				if (props.autosize) textareaHeight.value = void 0;
			});
			if (props.validateEvent) elFormItem?.validate?.("change").catch(NOOP);
		});
		watch(() => nativeInputValue.value, (val) => {
			saveValue.value = val;
		}, { immediate: true });
		watch(nativeInputValue, (newValue) => {
			if (!_ref.value) return;
			const { trim, number } = props.modelModifiers;
			const elValue = _ref.value.value;
			const displayValue = (number || props.type === "number") && !/^0\d/.test(elValue) ? `${looseToNumber(elValue)}` : elValue;
			if (displayValue === newValue) return;
			if (document.activeElement === _ref.value && _ref.value.type !== "range") {
				if (trim && displayValue.trim() === newValue) return;
			}
			setNativeInputValue();
		});
		watch(() => props.type, async () => {
			await nextTick();
			setNativeInputValue();
			resizeTextarea();
		});
		onMounted(() => {
			if (!props.formatter && props.parser) debugWarn(COMPONENT_NAME, "If you set the parser, you also need to set the formatter.");
			setNativeInputValue();
			nextTick(resizeTextarea);
		});
		onBeforeUnmount(() => {
			rAFId && cAF(rAFId);
		});
		__expose({
			/** @description HTML input element */
			input,
			/** @description HTML textarea element */
			textarea,
			/** @description HTML element, input or textarea */
			ref: _ref,
			/** @description style of textarea. */
			textareaStyle,
			/** @description from props (used on unit test) */
			autosize: /* @__PURE__ */ toRef(props, "autosize"),
			/** @description is input composing */
			isComposing,
			/** @description whether the password is visible */
			passwordVisible,
			/** @description HTML input element native method */
			focus,
			/** @description HTML input element native method */
			blur,
			/** @description HTML input element native method */
			select,
			/** @description clear input value */
			clear,
			/** @description resize textarea. */
			resizeTextarea
		});
		return (_ctx, _cache) => {
			return openBlock(), createElementBlock("div", {
				class: normalizeClass([containerKls.value, {
					[unref(nsInput).bm("group", "append")]: _ctx.$slots.append,
					[unref(nsInput).bm("group", "prepend")]: _ctx.$slots.prepend
				}]),
				style: normalizeStyle(containerStyle.value),
				onMouseenter: handleMouseEnter,
				onMouseleave: handleMouseLeave
			}, [createCommentVNode(" input "), __props.type !== "textarea" ? (openBlock(), createElementBlock(Fragment, { key: 0 }, [
				createCommentVNode(" prepend slot "),
				_ctx.$slots.prepend ? (openBlock(), createElementBlock("div", {
					key: 0,
					class: normalizeClass(unref(nsInput).be("group", "prepend"))
				}, [renderSlot(_ctx.$slots, "prepend")], 2)) : createCommentVNode("v-if", true),
				createBaseVNode("div", {
					ref_key: "wrapperRef",
					ref: wrapperRef,
					class: normalizeClass(wrapperKls.value)
				}, [
					createCommentVNode(" prefix slot "),
					_ctx.$slots.prefix || __props.prefixIcon ? (openBlock(), createElementBlock("span", {
						key: 0,
						class: normalizeClass(unref(nsInput).e("prefix"))
					}, [createBaseVNode("span", { class: normalizeClass(unref(nsInput).e("prefix-inner")) }, [renderSlot(_ctx.$slots, "prefix"), __props.prefixIcon ? (openBlock(), createBlock(unref(ElIcon), {
						key: 0,
						class: normalizeClass(unref(nsInput).e("icon"))
					}, {
						default: withCtx(() => [(openBlock(), createBlock(resolveDynamicComponent(__props.prefixIcon)))]),
						_: 1
					}, 8, ["class"])) : createCommentVNode("v-if", true)], 2)], 2)) : createCommentVNode("v-if", true),
					createBaseVNode("input", mergeProps({
						id: unref(inputId),
						ref_key: "input",
						ref: input,
						class: unref(nsInput).e("inner")
					}, unref(attrs), {
						name: __props.name,
						minlength: __props.countGraphemes ? void 0 : __props.minlength,
						maxlength: __props.countGraphemes ? void 0 : maxlength.value,
						type: __props.showPassword ? passwordVisible.value ? "text" : "password" : __props.type,
						disabled: unref(inputDisabled),
						readonly: __props.readonly,
						autocomplete: __props.autocomplete,
						tabindex: __props.tabindex,
						"aria-label": __props.ariaLabel,
						placeholder: __props.placeholder,
						style: __props.inputStyle,
						form: __props.form,
						autofocus: __props.autofocus,
						role: __props.containerRole,
						inputmode: __props.inputmode,
						onCompositionstart: _cache[0] || (_cache[0] = (...args) => unref(handleCompositionStart) && unref(handleCompositionStart)(...args)),
						onCompositionupdate: _cache[1] || (_cache[1] = (...args) => unref(handleCompositionUpdate) && unref(handleCompositionUpdate)(...args)),
						onCompositionend: _cache[2] || (_cache[2] = (...args) => unref(handleCompositionEnd) && unref(handleCompositionEnd)(...args)),
						onInput: handleInput,
						onChange: handleChange,
						onKeydown: handleKeydown
					}), null, 16, _hoisted_1$6),
					createCommentVNode(" suffix slot "),
					suffixVisible.value ? (openBlock(), createElementBlock("span", {
						key: 1,
						class: normalizeClass(unref(nsInput).e("suffix"))
					}, [createBaseVNode("span", { class: normalizeClass(unref(nsInput).e("suffix-inner")) }, [
						renderClear.value ? (openBlock(), createBlock(unref(ElIcon), {
							key: 0,
							class: normalizeClass([unref(nsInput).e("icon"), unref(nsInput).e("clear")]),
							style: normalizeStyle({ visibility: showClear.value ? "visible" : "hidden" }),
							onMousedown: withModifiers(unref(NOOP), ["prevent"]),
							onClick: clear
						}, {
							default: withCtx(() => [(openBlock(), createBlock(resolveDynamicComponent(__props.clearIcon)))]),
							_: 1
						}, 8, [
							"class",
							"style",
							"onMousedown"
						])) : createCommentVNode("v-if", true),
						!showClear.value || !showPwdVisible.value || !isWordLimitVisible.value ? (openBlock(), createElementBlock(Fragment, { key: 1 }, [renderSlot(_ctx.$slots, "suffix"), __props.suffixIcon ? (openBlock(), createBlock(unref(ElIcon), {
							key: 0,
							class: normalizeClass(unref(nsInput).e("icon"))
						}, {
							default: withCtx(() => [(openBlock(), createBlock(resolveDynamicComponent(__props.suffixIcon)))]),
							_: 1
						}, 8, ["class"])) : createCommentVNode("v-if", true)], 64)) : createCommentVNode("v-if", true),
						renderPassword.value ? (openBlock(), createBlock(unref(ElIcon), {
							key: 2,
							class: normalizeClass([unref(nsInput).e("icon"), unref(nsInput).e("password")]),
							style: normalizeStyle({ visibility: showPwdVisible.value ? "visible" : "hidden" }),
							onClick: handlePasswordVisible,
							onMousedown: withModifiers(unref(NOOP), ["prevent"]),
							onMouseup: withModifiers(unref(NOOP), ["prevent"])
						}, {
							default: withCtx(() => [renderSlot(_ctx.$slots, "password-icon", { visible: passwordVisible.value }, () => [(openBlock(), createBlock(resolveDynamicComponent(passwordIcon.value)))])]),
							_: 3
						}, 8, [
							"class",
							"style",
							"onMousedown",
							"onMouseup"
						])) : createCommentVNode("v-if", true),
						isWordLimitVisible.value ? (openBlock(), createElementBlock("span", {
							key: 3,
							class: normalizeClass([unref(nsInput).e("count"), unref(nsInput).is("outside", __props.wordLimitPosition === "outside")]),
							"aria-label": wordLimitLabel.value,
							role: "status"
						}, [createBaseVNode("span", { class: normalizeClass(unref(nsInput).e("count-inner")) }, toDisplayString(textLength.value) + " / " + toDisplayString(maxlength.value), 3)], 10, _hoisted_2$4)) : createCommentVNode("v-if", true),
						validateState.value && validateIcon.value && needStatusIcon.value ? (openBlock(), createBlock(unref(ElIcon), {
							key: 4,
							class: normalizeClass([
								unref(nsInput).e("icon"),
								unref(nsInput).e("validateIcon"),
								unref(nsInput).is("loading", validateState.value === "validating")
							])
						}, {
							default: withCtx(() => [(openBlock(), createBlock(resolveDynamicComponent(validateIcon.value)))]),
							_: 1
						}, 8, ["class"])) : createCommentVNode("v-if", true)
					], 2)], 2)) : createCommentVNode("v-if", true)
				], 2),
				createCommentVNode(" append slot "),
				_ctx.$slots.append ? (openBlock(), createElementBlock("div", {
					key: 1,
					class: normalizeClass(unref(nsInput).be("group", "append"))
				}, [renderSlot(_ctx.$slots, "append")], 2)) : createCommentVNode("v-if", true)
			], 64)) : (openBlock(), createElementBlock(Fragment, { key: 1 }, [
				createCommentVNode(" textarea "),
				createBaseVNode("textarea", mergeProps({
					id: unref(inputId),
					ref_key: "textarea",
					ref: textarea,
					class: [
						unref(nsTextarea).e("inner"),
						unref(nsInput).is("focus", unref(isFocused)),
						unref(nsTextarea).is("clearable", __props.clearable)
					]
				}, unref(attrs), {
					name: __props.name,
					minlength: __props.countGraphemes ? void 0 : __props.minlength,
					maxlength: __props.countGraphemes ? void 0 : maxlength.value,
					tabindex: __props.tabindex,
					disabled: unref(inputDisabled),
					readonly: __props.readonly,
					autocomplete: __props.autocomplete,
					style: textareaStyle.value,
					"aria-label": __props.ariaLabel,
					placeholder: __props.placeholder,
					form: __props.form,
					autofocus: __props.autofocus,
					rows: __props.rows,
					role: __props.containerRole,
					inputmode: __props.inputmode,
					onCompositionstart: _cache[3] || (_cache[3] = (...args) => unref(handleCompositionStart) && unref(handleCompositionStart)(...args)),
					onCompositionupdate: _cache[4] || (_cache[4] = (...args) => unref(handleCompositionUpdate) && unref(handleCompositionUpdate)(...args)),
					onCompositionend: _cache[5] || (_cache[5] = (...args) => unref(handleCompositionEnd) && unref(handleCompositionEnd)(...args)),
					onInput: handleInput,
					onFocus: _cache[6] || (_cache[6] = (...args) => unref(handleFocus) && unref(handleFocus)(...args)),
					onBlur: _cache[7] || (_cache[7] = (...args) => unref(handleBlur) && unref(handleBlur)(...args)),
					onChange: handleChange,
					onKeydown: handleKeydown
				}), null, 16, _hoisted_3$4),
				showClear.value ? (openBlock(), createBlock(unref(ElIcon), {
					key: 0,
					class: normalizeClass([unref(nsTextarea).e("icon"), unref(nsTextarea).e("clear")]),
					style: normalizeStyle(clearIconStyle.value),
					onMousedown: withModifiers(unref(NOOP), ["prevent"]),
					onClick: clear
				}, {
					default: withCtx(() => [(openBlock(), createBlock(resolveDynamicComponent(__props.clearIcon)))]),
					_: 1
				}, 8, [
					"class",
					"style",
					"onMousedown"
				])) : createCommentVNode("v-if", true),
				isWordLimitVisible.value ? (openBlock(), createElementBlock("span", {
					key: 1,
					style: normalizeStyle(countStyle.value),
					class: normalizeClass([unref(nsInput).e("count"), unref(nsInput).is("outside", __props.wordLimitPosition === "outside")]),
					"aria-label": wordLimitLabel.value,
					role: "status"
				}, toDisplayString(textLength.value) + " / " + toDisplayString(maxlength.value), 15, _hoisted_4$3)) : createCommentVNode("v-if", true)
			], 64))], 38);
		};
	}
}));
// node_modules/element-plus/es/components/pagination/src/components/jumper.mjs
var paginationJumperProps = buildProps({ size: {
	type: String,
	values: componentSizes
} });
// node_modules/element-plus/es/components/pagination/src/components/jumper.vue_vue_type_script_setup_true_lang.mjs
var _hoisted_1$5 = ["disabled"];
// node_modules/element-plus/es/components/pagination/src/components/jumper2.mjs
var jumper_default = /*@__PURE__*/ defineComponent({
	name: "ElPaginationJumper",
	__name: "jumper",
	props: paginationJumperProps,
	setup(__props) {
		const { t } = useLocale();
		const ns = useNamespace("pagination");
		const { pageCount, disabled, currentPage, changeEvent } = usePagination();
		const userInput = /* @__PURE__ */ ref();
		const innerValue = computed(() => userInput.value ?? currentPage?.value);
		function handleInput(val) {
			userInput.value = val ? +val : "";
		}
		function handleChange(val) {
			val = Math.trunc(+val);
			changeEvent?.(val);
			userInput.value = void 0;
		}
		return (_ctx, _cache) => {
			return openBlock(), createElementBlock("span", {
				class: normalizeClass(unref(ns).e("jump")),
				disabled: unref(disabled)
			}, [
				createBaseVNode("span", { class: normalizeClass([unref(ns).e("goto")]) }, toDisplayString(unref(t)("el.pagination.goto")), 3),
				createVNode(unref(ElInput), {
					size: _ctx.size,
					class: normalizeClass([unref(ns).e("editor"), unref(ns).is("in-pagination")]),
					min: 1,
					max: unref(pageCount),
					disabled: unref(disabled),
					"model-value": innerValue.value,
					"validate-event": false,
					"aria-label": unref(t)("el.pagination.page"),
					type: "number",
					"onUpdate:modelValue": handleInput,
					onChange: handleChange
				}, null, 8, [
					"size",
					"class",
					"max",
					"disabled",
					"model-value",
					"aria-label"
				]),
				createBaseVNode("span", { class: normalizeClass([unref(ns).e("classifier")]) }, toDisplayString(unref(t)("el.pagination.pageClassifier")), 3)
			], 10, _hoisted_1$5);
		};
	}
});
// node_modules/element-plus/es/components/pagination/src/components/total.mjs
var paginationTotalProps = buildProps({ total: {
	type: Number,
	default: 1e3
} });
// node_modules/element-plus/es/components/pagination/src/components/total.vue_vue_type_script_setup_true_lang.mjs
var _hoisted_1$4 = ["disabled"];
// node_modules/element-plus/es/components/pagination/src/components/total2.mjs
var total_default = /*@__PURE__*/ defineComponent({
	name: "ElPaginationTotal",
	__name: "total",
	props: paginationTotalProps,
	setup(__props) {
		const { t } = useLocale();
		const ns = useNamespace("pagination");
		const { disabled } = usePagination();
		return (_ctx, _cache) => {
			return openBlock(), createElementBlock("span", {
				class: normalizeClass(unref(ns).e("total")),
				disabled: unref(disabled)
			}, toDisplayString(unref(t)("el.pagination.total", { total: _ctx.total })), 11, _hoisted_1$4);
		};
	}
});
// node_modules/element-plus/es/components/pagination/src/components/pager.mjs
var paginationPagerProps = buildProps({
	currentPage: {
		type: Number,
		default: 1
	},
	pageCount: {
		type: Number,
		required: true
	},
	pagerCount: {
		type: Number,
		default: 7
	},
	disabled: Boolean
});
// node_modules/element-plus/es/components/pagination/src/components/pager.vue_vue_type_script_setup_true_lang.mjs
var _hoisted_1$3 = [
	"aria-current",
	"aria-label",
	"tabindex"
];
var _hoisted_2$3 = ["tabindex", "aria-label"];
var _hoisted_3$3 = [
	"aria-current",
	"aria-label",
	"tabindex"
];
var _hoisted_4$2 = ["tabindex", "aria-label"];
var _hoisted_5$2 = [
	"aria-current",
	"aria-label",
	"tabindex"
];
// node_modules/element-plus/es/components/pagination/src/components/pager2.mjs
var pager_default = /*@__PURE__*/ defineComponent({
	name: "ElPaginationPager",
	__name: "pager",
	props: paginationPagerProps,
	emits: [CHANGE_EVENT],
	setup(__props, { emit: __emit }) {
		const props = __props;
		const emit = __emit;
		const nsPager = useNamespace("pager");
		const nsIcon = useNamespace("icon");
		const { t } = useLocale();
		const showPrevMore = /* @__PURE__ */ ref(false);
		const showNextMore = /* @__PURE__ */ ref(false);
		const quickPrevHover = /* @__PURE__ */ ref(false);
		const quickNextHover = /* @__PURE__ */ ref(false);
		const quickPrevFocus = /* @__PURE__ */ ref(false);
		const quickNextFocus = /* @__PURE__ */ ref(false);
		const pagers = computed(() => {
			const pagerCount = props.pagerCount;
			const halfPagerCount = (pagerCount - 1) / 2;
			const currentPage = Number(props.currentPage);
			const pageCount = Number(props.pageCount);
			let showPrevMore = false;
			let showNextMore = false;
			if (pageCount > pagerCount) {
				if (currentPage > pagerCount - halfPagerCount) showPrevMore = true;
				if (currentPage < pageCount - halfPagerCount) showNextMore = true;
			}
			const array = [];
			if (showPrevMore && !showNextMore) {
				const startPage = pageCount - (pagerCount - 2);
				for (let i = startPage; i < pageCount; i++) array.push(i);
			} else if (!showPrevMore && showNextMore) for (let i = 2; i < pagerCount; i++) array.push(i);
			else if (showPrevMore && showNextMore) {
				const offset = Math.floor(pagerCount / 2) - 1;
				for (let i = currentPage - offset; i <= currentPage + offset; i++) array.push(i);
			} else for (let i = 2; i < pageCount; i++) array.push(i);
			return array;
		});
		const prevMoreKls = computed(() => [
			"more",
			"btn-quickprev",
			nsIcon.b(),
			nsPager.is("disabled", props.disabled)
		]);
		const nextMoreKls = computed(() => [
			"more",
			"btn-quicknext",
			nsIcon.b(),
			nsPager.is("disabled", props.disabled)
		]);
		const tabindex = computed(() => props.disabled ? -1 : 0);
		watch(() => [
			props.pageCount,
			props.pagerCount,
			props.currentPage
		], ([pageCount, pagerCount, currentPage]) => {
			const halfPagerCount = (pagerCount - 1) / 2;
			let showPrev = false;
			let showNext = false;
			if (pageCount > pagerCount) {
				showPrev = currentPage > pagerCount - halfPagerCount;
				showNext = currentPage < pageCount - halfPagerCount;
			}
			quickPrevHover.value &&= showPrev;
			quickNextHover.value &&= showNext;
			showPrevMore.value = showPrev;
			showNextMore.value = showNext;
		}, { immediate: true });
		function onMouseEnter(forward = false) {
			if (props.disabled) return;
			if (forward) quickPrevHover.value = true;
			else quickNextHover.value = true;
		}
		function onFocus(forward = false) {
			if (forward) quickPrevFocus.value = true;
			else quickNextFocus.value = true;
		}
		function onEnter(e) {
			const target = e.target;
			if (target.tagName.toLowerCase() === "li" && Array.from(target.classList).includes("number")) {
				const newPage = Number(target.textContent);
				if (newPage !== props.currentPage) emit(CHANGE_EVENT, newPage);
			} else if (target.tagName.toLowerCase() === "li" && Array.from(target.classList).includes("more")) onPagerClick(e);
		}
		function onPagerClick(event) {
			const target = event.target;
			if (target.tagName.toLowerCase() === "ul" || props.disabled) return;
			let newPage = Number(target.textContent);
			const pageCount = props.pageCount;
			const currentPage = props.currentPage;
			const pagerCountOffset = props.pagerCount - 2;
			if (target.className.includes("more")) {
				if (target.className.includes("quickprev")) newPage = currentPage - pagerCountOffset;
				else if (target.className.includes("quicknext")) newPage = currentPage + pagerCountOffset;
			}
			if (!Number.isNaN(+newPage)) {
				if (newPage < 1) newPage = 1;
				if (newPage > pageCount) newPage = pageCount;
			}
			if (newPage !== currentPage) emit(CHANGE_EVENT, newPage);
		}
		return (_ctx, _cache) => {
			return openBlock(), createElementBlock("ul", {
				class: normalizeClass(unref(nsPager).b()),
				onClick: onPagerClick,
				onKeyup: withKeys(onEnter, ["enter"])
			}, [
				_ctx.pageCount > 0 ? (openBlock(), createElementBlock("li", {
					key: 0,
					class: normalizeClass([[unref(nsPager).is("active", _ctx.currentPage === 1), unref(nsPager).is("disabled", _ctx.disabled)], "number"]),
					"aria-current": _ctx.currentPage === 1,
					"aria-label": unref(t)("el.pagination.currentPage", { pager: 1 }),
					tabindex: tabindex.value
				}, " 1 ", 10, _hoisted_1$3)) : createCommentVNode("v-if", true),
				showPrevMore.value ? (openBlock(), createElementBlock("li", {
					key: 1,
					class: normalizeClass(prevMoreKls.value),
					tabindex: tabindex.value,
					"aria-label": unref(t)("el.pagination.prevPages", { pager: _ctx.pagerCount - 2 }),
					onMouseenter: _cache[0] || (_cache[0] = ($event) => onMouseEnter(true)),
					onMouseleave: _cache[1] || (_cache[1] = ($event) => quickPrevHover.value = false),
					onFocus: _cache[2] || (_cache[2] = ($event) => onFocus(true)),
					onBlur: _cache[3] || (_cache[3] = ($event) => quickPrevFocus.value = false)
				}, [(quickPrevHover.value || quickPrevFocus.value) && !_ctx.disabled ? (openBlock(), createBlock(unref(d_arrow_left_default), { key: 0 })) : (openBlock(), createBlock(unref(more_filled_default), { key: 1 }))], 42, _hoisted_2$3)) : createCommentVNode("v-if", true),
				(openBlock(true), createElementBlock(Fragment, null, renderList(pagers.value, (pager) => {
					return openBlock(), createElementBlock("li", {
						key: pager,
						class: normalizeClass([[unref(nsPager).is("active", _ctx.currentPage === pager), unref(nsPager).is("disabled", _ctx.disabled)], "number"]),
						"aria-current": _ctx.currentPage === pager,
						"aria-label": unref(t)("el.pagination.currentPage", { pager }),
						tabindex: tabindex.value
					}, toDisplayString(pager), 11, _hoisted_3$3);
				}), 128)),
				showNextMore.value ? (openBlock(), createElementBlock("li", {
					key: 2,
					class: normalizeClass(nextMoreKls.value),
					tabindex: tabindex.value,
					"aria-label": unref(t)("el.pagination.nextPages", { pager: _ctx.pagerCount - 2 }),
					onMouseenter: _cache[4] || (_cache[4] = ($event) => onMouseEnter()),
					onMouseleave: _cache[5] || (_cache[5] = ($event) => quickNextHover.value = false),
					onFocus: _cache[6] || (_cache[6] = ($event) => onFocus()),
					onBlur: _cache[7] || (_cache[7] = ($event) => quickNextFocus.value = false)
				}, [(quickNextHover.value || quickNextFocus.value) && !_ctx.disabled ? (openBlock(), createBlock(unref(d_arrow_right_default), { key: 0 })) : (openBlock(), createBlock(unref(more_filled_default), { key: 1 }))], 42, _hoisted_4$2)) : createCommentVNode("v-if", true),
				_ctx.pageCount > 1 ? (openBlock(), createElementBlock("li", {
					key: 3,
					class: normalizeClass([[unref(nsPager).is("active", _ctx.currentPage === _ctx.pageCount), unref(nsPager).is("disabled", _ctx.disabled)], "number"]),
					"aria-current": _ctx.currentPage === _ctx.pageCount,
					"aria-label": unref(t)("el.pagination.currentPage", { pager: _ctx.pageCount }),
					tabindex: tabindex.value
				}, toDisplayString(_ctx.pageCount), 11, _hoisted_5$2)) : createCommentVNode("v-if", true)
			], 34);
		};
	}
});
// node_modules/element-plus/es/components/pagination/src/pagination.mjs
/**
* It it user's responsibility to guarantee that the value of props.total... is number
* (same as pageSize, defaultPageSize, currentPage, defaultCurrentPage, pageCount)
* Otherwise we can reasonable infer that the corresponding field is absent
*/
var isAbsent = (v) => typeof v !== "number";
var paginationProps = buildProps({
	/**
	* @description options of item count per page
	*/
	pageSize: Number,
	/**
	* @description default initial value of page size, not setting is the same as setting 10
	*/
	defaultPageSize: Number,
	/**
	* @description total item count
	*/
	total: Number,
	/**
	* @description total page count. Set either `total` or `page-count` and pages will be displayed; if you need `page-sizes`, `total` is required
	*/
	pageCount: Number,
	/**
	* @description number of pagers. Pagination collapses when the total page count exceeds this value
	*/
	pagerCount: {
		type: Number,
		validator: (value) => {
			return isNumber(value) && Math.trunc(value) === value && value > 4 && value < 22 && value % 2 === 1;
		},
		default: 7
	},
	/**
	* @description current page number
	*/
	currentPage: Number,
	/**
	* @description default initial value of current-page, not setting is the same as setting 1
	*/
	defaultCurrentPage: Number,
	/**
	* @description layout of Pagination, elements separated with a comma
	*/
	layout: {
		type: String,
		default: [
			"prev",
			"pager",
			"next",
			"jumper",
			"->",
			"total"
		].join(", ")
	},
	/**
	* @description item count of each page
	*/
	pageSizes: {
		type: definePropType(Array),
		default: () => mutable([
			10,
			20,
			30,
			40,
			50,
			100
		])
	},
	/**
	* @description custom class name for the page size Select's dropdown
	*/
	popperClass: {
		type: definePropType([
			String,
			Array,
			Object,
			Boolean
		]),
		default: ""
	},
	/**
	* @description custom style for the page size Select's dropdown
	*/
	popperStyle: {
		type: definePropType([
			String,
			Array,
			Object,
			Boolean
		]),
		default: void 0
	},
	/**
	* @description text for the prev button
	*/
	prevText: {
		type: String,
		default: ""
	},
	/**
	* @description icon for the prev button, higher priority of `prev-text`
	*/
	prevIcon: {
		type: iconPropType,
		default: () => arrow_left_default
	},
	/**
	* @description text for the next button
	*/
	nextText: {
		type: String,
		default: ""
	},
	/**
	* @description icon for the next button, higher priority of `next-text`
	*/
	nextIcon: {
		type: iconPropType,
		default: () => arrow_right_default
	},
	/**
	* @description whether Pagination size is teleported to body
	*/
	teleported: {
		type: Boolean,
		default: true
	},
	/**
	* @description whether to use small pagination
	*/
	small: Boolean,
	/**
	* @description set page size
	*/
	size: useSizeProp,
	/**
	* @description whether the buttons have a background color
	*/
	background: Boolean,
	/**
	* @description whether Pagination is disabled
	*/
	disabled: Boolean,
	/**
	* @description whether to hide when there's only one page
	*/
	hideOnSinglePage: Boolean,
	/**
	* @description which element the size dropdown appends to.
	*/
	appendSizeTo: String
});
var paginationEmits = {
	"update:current-page": (val) => isNumber(val),
	"update:page-size": (val) => isNumber(val),
	"size-change": (val) => isNumber(val),
	change: (currentPage, pageSize) => isNumber(currentPage) && isNumber(pageSize),
	"current-change": (val) => isNumber(val),
	"prev-click": (val) => isNumber(val),
	"next-click": (val) => isNumber(val)
};
var componentName = "ElPagination";
// node_modules/element-plus/es/components/pagination/index.mjs
var ElPagination = withInstall(/* @__PURE__ */ defineComponent({
	name: componentName,
	props: paginationProps,
	emits: paginationEmits,
	setup(props, { emit, slots }) {
		const { t } = useLocale();
		const ns = useNamespace("pagination");
		const vnodeProps = getCurrentInstance().vnode.props || {};
		const _globalSize = useGlobalSize();
		const _size = computed(() => props.small ? "small" : props.size ?? _globalSize.value);
		useDeprecated({
			from: "small",
			replacement: "size",
			version: "3.0.0",
			scope: "el-pagination",
			ref: "https://element-plus.org/zh-CN/component/pagination.html"
		}, computed(() => !!props.small));
		const hasCurrentPageListener = "onUpdate:currentPage" in vnodeProps || "onUpdate:current-page" in vnodeProps || "onCurrentChange" in vnodeProps;
		const hasPageSizeListener = "onUpdate:pageSize" in vnodeProps || "onUpdate:page-size" in vnodeProps || "onSizeChange" in vnodeProps;
		const assertValidUsage = computed(() => {
			if (isAbsent(props.total) && isAbsent(props.pageCount)) return false;
			if (!isAbsent(props.currentPage) && !hasCurrentPageListener) return false;
			if (props.layout.includes("sizes")) {
				if (!isAbsent(props.pageCount)) {
					if (!hasPageSizeListener) return false;
				} else if (!isAbsent(props.total)) {
					if (!isAbsent(props.pageSize)) {
						if (!hasPageSizeListener) return false;
					}
				}
			}
			return true;
		});
		const innerPageSize = /* @__PURE__ */ ref(isAbsent(props.defaultPageSize) ? 10 : props.defaultPageSize);
		const innerCurrentPage = /* @__PURE__ */ ref(isAbsent(props.defaultCurrentPage) ? 1 : props.defaultCurrentPage);
		const pageSizeBridge = computed({
			get() {
				return isAbsent(props.pageSize) ? innerPageSize.value : props.pageSize;
			},
			set(v) {
				if (isAbsent(props.pageSize)) innerPageSize.value = v;
				if (hasPageSizeListener) {
					emit("update:page-size", v);
					emit("size-change", v);
				}
			}
		});
		const pageCountBridge = computed(() => {
			let pageCount = 0;
			if (!isAbsent(props.pageCount)) pageCount = props.pageCount;
			else if (!isAbsent(props.total)) pageCount = Math.max(1, Math.ceil(props.total / pageSizeBridge.value));
			return pageCount;
		});
		const currentPageBridge = computed({
			get() {
				return isAbsent(props.currentPage) ? innerCurrentPage.value : props.currentPage;
			},
			set(v) {
				let newCurrentPage = v;
				if (v < 1) newCurrentPage = 1;
				else if (v > pageCountBridge.value) newCurrentPage = pageCountBridge.value;
				if (isAbsent(props.currentPage)) innerCurrentPage.value = newCurrentPage;
				if (hasCurrentPageListener) {
					emit("update:current-page", newCurrentPage);
					emit("current-change", newCurrentPage);
				}
			}
		});
		watch(pageCountBridge, (val) => {
			if (currentPageBridge.value > val) currentPageBridge.value = val;
		});
		watch([currentPageBridge, pageSizeBridge], (value) => {
			emit(CHANGE_EVENT, ...value);
		}, { flush: "post" });
		function handleCurrentChange(val) {
			currentPageBridge.value = val;
		}
		function handleSizeChange(val) {
			pageSizeBridge.value = val;
			const newPageCount = pageCountBridge.value;
			if (currentPageBridge.value > newPageCount) currentPageBridge.value = newPageCount;
		}
		function prev() {
			if (props.disabled) return;
			currentPageBridge.value -= 1;
			emit("prev-click", currentPageBridge.value);
		}
		function next() {
			if (props.disabled) return;
			currentPageBridge.value += 1;
			emit("next-click", currentPageBridge.value);
		}
		function addClass(element, cls) {
			if (element) {
				if (!element.props) element.props = {};
				element.props.class = [element.props.class, cls].join(" ");
			}
		}
		provide(elPaginationKey, {
			pageCount: pageCountBridge,
			disabled: computed(() => props.disabled),
			currentPage: currentPageBridge,
			changeEvent: handleCurrentChange,
			handleSizeChange
		});
		return () => {
			if (!assertValidUsage.value) {
				debugWarn(componentName, t("el.pagination.deprecationWarning"));
				return null;
			}
			if (!props.layout) return null;
			if (props.hideOnSinglePage && pageCountBridge.value <= 1) return null;
			const rootChildren = [];
			const rightWrapperChildren = [];
			const rightWrapperRoot = h("div", { class: ns.e("rightwrapper") }, rightWrapperChildren);
			const TEMPLATE_MAP = {
				prev: h(prev_default, {
					disabled: props.disabled,
					currentPage: currentPageBridge.value,
					prevText: props.prevText,
					prevIcon: props.prevIcon,
					onClick: prev
				}),
				jumper: h(jumper_default, { size: _size.value }),
				pager: h(pager_default, {
					currentPage: currentPageBridge.value,
					pageCount: pageCountBridge.value,
					pagerCount: props.pagerCount,
					onChange: handleCurrentChange,
					disabled: props.disabled
				}),
				next: h(next_default, {
					disabled: props.disabled,
					currentPage: currentPageBridge.value,
					pageCount: pageCountBridge.value,
					nextText: props.nextText,
					nextIcon: props.nextIcon,
					onClick: next
				}),
				sizes: h(sizes_default, {
					pageSize: pageSizeBridge.value,
					pageSizes: props.pageSizes,
					popperClass: props.popperClass,
					popperStyle: props.popperStyle,
					disabled: props.disabled,
					teleported: props.teleported,
					size: _size.value,
					appendSizeTo: props.appendSizeTo
				}),
				slot: slots?.default?.() ?? null,
				total: h(total_default, { total: isAbsent(props.total) ? 0 : props.total })
			};
			const components = props.layout.split(",").map((item) => item.trim());
			let haveRightWrapper = false;
			components.forEach((c) => {
				if (c === "->") {
					haveRightWrapper = true;
					return;
				}
				if (!haveRightWrapper) rootChildren.push(TEMPLATE_MAP[c]);
				else rightWrapperChildren.push(TEMPLATE_MAP[c]);
			});
			addClass(rootChildren[0], ns.is("first"));
			addClass(rootChildren[rootChildren.length - 1], ns.is("last"));
			if (haveRightWrapper && rightWrapperChildren.length > 0) {
				addClass(rightWrapperChildren[0], ns.is("first"));
				addClass(rightWrapperChildren[rightWrapperChildren.length - 1], ns.is("last"));
				rootChildren.push(rightWrapperRoot);
			}
			return h("div", { class: [
				ns.b(),
				ns.is("background", props.background),
				ns.m(_size.value)
			] }, rootChildren);
		};
	}
}));
// node_modules/element-plus/es/locale/lang/zh-cn.mjs
var zh_cn_default = {
	name: "zh-cn",
	el: {
		breadcrumb: { label: "面包屑" },
		colorpicker: {
			confirm: "确定",
			clear: "清空",
			defaultLabel: "颜色选择器",
			description: "当前颜色 {color}，按 Enter 键选择新颜色",
			alphaLabel: "选择透明度的值",
			alphaDescription: "透明度 {alpha}, 当前颜色 {color}",
			hueLabel: "选择色相值",
			hueDescription: "色相 {hue}, 当前颜色 {color}",
			svLabel: "选择饱和度与明度的值",
			svDescription: "饱和度 {saturation}, 明度 {brightness}, 当前颜色 {color}",
			predefineDescription: "选择 {value} 作为颜色"
		},
		datepicker: {
			now: "此刻",
			today: "今天",
			cancel: "取消",
			clear: "清空",
			confirm: "确定",
			dateTablePrompt: "使用方向键与 Enter 键可选择日期",
			monthTablePrompt: "使用方向键与 Enter 键可选择月份",
			quarterTablePrompt: "使用方向键与 Enter 键可选择季度",
			yearTablePrompt: "使用方向键与 Enter 键可选择年份",
			selectedDate: "已选日期",
			selectDate: "选择日期",
			selectTime: "选择时间",
			startDate: "开始日期",
			startTime: "开始时间",
			endDate: "结束日期",
			endTime: "结束时间",
			prevYear: "前一年",
			nextYear: "后一年",
			prevMonth: "上个月",
			nextMonth: "下个月",
			year: "年",
			month1: "1 月",
			month2: "2 月",
			month3: "3 月",
			month4: "4 月",
			month5: "5 月",
			month6: "6 月",
			month7: "7 月",
			month8: "8 月",
			month9: "9 月",
			month10: "10 月",
			month11: "11 月",
			month12: "12 月",
			weeks: {
				sun: "日",
				mon: "一",
				tue: "二",
				wed: "三",
				thu: "四",
				fri: "五",
				sat: "六"
			},
			weeksFull: {
				sun: "星期日",
				mon: "星期一",
				tue: "星期二",
				wed: "星期三",
				thu: "星期四",
				fri: "星期五",
				sat: "星期六"
			},
			months: {
				jan: "一月",
				feb: "二月",
				mar: "三月",
				apr: "四月",
				may: "五月",
				jun: "六月",
				jul: "七月",
				aug: "八月",
				sep: "九月",
				oct: "十月",
				nov: "十一月",
				dec: "十二月"
			}
		},
		input: { characters: "{count} / {max} 个字符" },
		inputNumber: {
			decrease: "减少数值",
			increase: "增加数值"
		},
		select: {
			loading: "加载中",
			noMatch: "无匹配数据",
			noData: "无数据",
			placeholder: "请选择"
		},
		mention: { loading: "加载中" },
		dropdown: { toggleDropdown: "切换下拉选项" },
		cascader: {
			noMatch: "无匹配数据",
			loading: "加载中",
			placeholder: "请选择",
			noData: "暂无数据"
		},
		pagination: {
			goto: "前往",
			pagesize: "条/页",
			total: "共 {total} 条",
			pageClassifier: "页",
			page: "页",
			prev: "上一页",
			next: "下一页",
			currentPage: "第 {pager} 页",
			prevPages: "向前 {pager} 页",
			nextPages: "向后 {pager} 页",
			deprecationWarning: "你使用了一些已被废弃的用法，请参考 el-pagination 的官方文档"
		},
		dialog: { close: "关闭此对话框" },
		drawer: { close: "关闭此对话框" },
		messagebox: {
			title: "提示",
			confirm: "确定",
			cancel: "取消",
			error: "输入的数据不合法!",
			close: "关闭此对话框"
		},
		upload: {
			deleteTip: "按 Delete 键可删除",
			delete: "删除",
			preview: "查看图片",
			continue: "继续上传"
		},
		slider: {
			defaultLabel: "滑块介于 {min} 至 {max}",
			defaultRangeStartLabel: "选择起始值",
			defaultRangeEndLabel: "选择结束值"
		},
		table: {
			emptyText: "暂无数据",
			confirmFilter: "筛选",
			resetFilter: "重置",
			clearFilter: "全部",
			sumText: "合计",
			selectAllLabel: "选择所有行",
			selectRowLabel: "选择当前行",
			expandRowLabel: "展开当前行",
			collapseRowLabel: "收起当前行",
			sortLabel: "按 {column} 排序",
			filterLabel: "按 {column} 过滤"
		},
		tag: { close: "关闭此标签" },
		tour: {
			next: "下一步",
			previous: "上一步",
			finish: "结束导览",
			close: "关闭此对话框"
		},
		tree: { emptyText: "暂无数据" },
		transfer: {
			noMatch: "无匹配数据",
			noData: "无数据",
			titles: ["列表 1", "列表 2"],
			filterPlaceholder: "请输入搜索内容",
			noCheckedFormat: "共 {total} 项",
			hasCheckedFormat: "已选 {checked}/{total} 项"
		},
		image: { error: "加载失败" },
		pageHeader: { title: "返回" },
		popconfirm: {
			confirmButtonText: "确定",
			cancelButtonText: "取消"
		},
		carousel: {
			leftArrow: "上一张幻灯片",
			rightArrow: "下一张幻灯片",
			indicator: "幻灯片切换至索引 {index}"
		},
		inputOTP: {
			groupLabel: "一次性密码输入框",
			defaultLabel: "请输入第 {index} 位 OTP 字符"
		}
	}
};
// src/Base.vue
var _hoisted_1$2 = { class: "list-pagination" };
var _hoisted_2$2 = { class: "page-controls" };
var _hoisted_3$2 = { class: "page-total" };
function statusSignal(parent) {
	return AbortSignal.any([parent, AbortSignal.timeout(8e3)]);
}
var formatCount = (value) => value == null ? "—" : value.toLocaleString("zh-CN");
var statusClock = new Intl.DateTimeFormat("zh-CN", {
	timeZone: "Asia/Shanghai",
	hour: "2-digit",
	minute: "2-digit",
	second: "2-digit",
	hourCycle: "h23"
});
function clock(seconds, precise = false) {
	const text = statusClock.format(seconds * 1e3);
	return precise ? text : text.slice(0, 5);
}
var stationClock = new Intl.DateTimeFormat("sv-SE", {
	timeZone: "Asia/Shanghai",
	dateStyle: "short",
	timeStyle: "medium"
});
function stationTime(value, ns) {
	if (typeof ns === "string" && /^\d{10,}$/.test(ns)) return stationClock.format(Number(ns.slice(0, -9)) * 1e3) + "." + ns.slice(-9, -3);
	if (!value) return "—";
	const local = typeof value === "string" && value.match(/^(\d{4}-\d\d-\d\d \d\d:\d\d:\d\d)(?:\.\d+)?$/);
	const time = local ? local[1] : stationClock.format(new Date(typeof value === "number" ? value * 1e3 : value));
	const fraction = String(value).match(/\.(\d{1,6})/)?.[1] || "";
	return time + "." + fraction.padEnd(6, "0");
}
function minuteTimeline(history, end, count = 60) {
	if (!history.length || end == null) return [];
	const byMinute = new Map(history.map((row) => [row.minute, row]));
	return Array.from({ length: count }, (_, i) => {
		const minute = end - (count - 1 - i) * 60;
		return {
			minute,
			sample: byMinute.get(minute)
		};
	});
}
function barHeight(value, peak, tone) {
	return Math.max(tone === "danger" || tone === "warning" ? 12 : 4, 100 * (Number(value) || 0) / Math.max(1, peak)) + "%";
}
function usePagedRows(rows, initialSize, resetOn) {
	const page = /* @__PURE__ */ ref(1);
	const pageSize = /* @__PURE__ */ ref(initialSize);
	const pages = computed(() => Math.max(1, Math.ceil(rows.value.length / pageSize.value)));
	const shown = computed(() => {
		const start = (page.value - 1) * pageSize.value;
		return rows.value.slice(start, start + pageSize.value);
	});
	watch([...resetOn, pageSize], () => {
		page.value = 1;
	});
	watch(pages, (count) => {
		page.value = Math.min(page.value, count);
	});
	return {
		page,
		pageSize,
		pages,
		shown
	};
}
function useStationList(rows, searchText) {
	const search = /* @__PURE__ */ ref("");
	const filter = /* @__PURE__ */ ref("all");
	const filtered = computed(() => {
		const term = search.value.trim().toUpperCase();
		const status = filter.value;
		if (!term && status === "all") return rows.value;
		return rows.value.filter((row) => (status === "all" || row.status === status) && (!term || searchText(row).toUpperCase().includes(term)));
	});
	return {
		search,
		filter,
		filtered,
		...usePagedRows(filtered, 200, [search, filter])
	};
}
var IngestLegend = /* @__PURE__ */ defineComponent({
	name: "IngestLegend",
	props: { labels: {
		type: Object,
		required: true
	} },
	setup(props) {
		return () => h("ul", {
			class: "ingest-legend",
			"aria-label": "采集状态图例"
		}, Object.entries(props.labels).map(([color, label]) => h("li", { key: color }, [h("i", {
			class: color,
			"aria-hidden": true
		}), label])));
	}
});
var MetricTrend = /* @__PURE__ */ defineComponent({
	name: "MetricTrend",
	props: {
		rows: {
			type: Array,
			required: true
		},
		metric: {
			type: Object,
			required: true
		}
	},
	setup(props) {
		const cursor = /* @__PURE__ */ ref(null);
		watch(() => props.metric.id, () => {
			cursor.value = null;
		});
		function stamp(i) {
			return clock(props.rows[i].minute, props.metric.live);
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
		function navigate(event) {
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
				default: return;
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
					opacity: v ? .85 : .25
				});
			});
		}
		function drawSeries(runs, i) {
			return h("g", { style: { color: props.metric.lines[i][2] } }, runs.flatMap((run) => [h("polygon", {
				points: run.fill,
				fill: "currentColor",
				opacity: .09
			}), h("polyline", {
				points: run.line,
				stroke: "currentColor",
				"stroke-width": 1.6,
				fill: "none",
				"stroke-linejoin": "round",
				"stroke-dasharray": i ? "6 3" : void 0
			})]));
		}
		function drawEndpoints(runs, i) {
			return runs.map(({ end }) => h("i", {
				class: "dot",
				style: {
					left: end[0] / 10 + "%",
					top: end[1] + "%",
					background: props.metric.lines[i][2]
				}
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
				onKeydown: navigate
			}, [
				h("svg", {
					viewBox: "0 0 1000 100",
					preserveAspectRatio: "none",
					"aria-hidden": true
				}, [h("path", {
					d: "M0 100H1000",
					stroke: "#dbe3ef",
					"stroke-dasharray": "4 4"
				}), ...props.metric.bars ? drawBars() : curves.value.map(drawSeries)]),
				...props.metric.bars ? [] : curves.value.flatMap(drawEndpoints),
				cursor.value != null && h("div", {
					class: "guide",
					style: { left: x(current.value) / 10 + "%" }
				}),
				cursor.value != null && h("output", { class: { right: current.value > props.rows.length / 2 } }, label)
			]);
		}
		return () => h("figure", {
			class: "metric-trend",
			"aria-label": props.metric.title + "历史"
		}, [peak.value < 0 ? h("div", { class: "trend-empty" }, props.metric.empty || "等待统计数据…") : h("div", { class: "trend-body" }, [plot()])]);
	}
});
function StationStatus({ status }) {
	if (status === "online") return h("span", { class: "badge good" }, "在线");
	if (status === "offline") return h("span", { class: "badge offline" }, "离线");
	return "—";
}
var LiveActions = /* @__PURE__ */ defineComponent({
	name: "LiveActions",
	props: {
		row: Object,
		selected: Boolean,
		count: Number,
		offlineCount: Number,
		confirming: Boolean,
		deleting: Boolean
	},
	emits: [
		"toggle",
		"preview",
		"clear",
		"remove",
		"cancel",
		"confirm"
	],
	setup(props, { emit }) {
		const icon = (component) => h(component, { "aria-hidden": true });
		const button = (label, image, action, disabled = false) => h("button", {
			type: "button",
			class: "file-action",
			"aria-label": label,
			disabled,
			onClick: () => emit(action)
		}, [icon(image)]);
		const bulkAction = (text, image, event, label = text) => h("button", {
			type: "button",
			class: ["live-compare", { "station-remove": event === "remove" }],
			"aria-label": label,
			onClick: () => emit(event)
		}, [icon(image), text]);
		return () => {
			const { row, count } = props;
			if (!row) {
				let actions;
				if (props.deleting) actions = "删除中…";
				else if (props.offlineCount && props.confirming) actions = [h("button", {
					type: "button",
					class: "link station-remove",
					onClick: () => emit("confirm")
				}, "确认删除"), h("button", {
					type: "button",
					class: "link",
					onClick: () => emit("cancel")
				}, "取消")];
				else if (props.offlineCount || count) actions = [props.offlineCount ? bulkAction(`删除（${props.offlineCount}）`, delete_default, "remove") : bulkAction(`波形（${count}）`, data_line_default, "preview", `实时波形（${count}）`), button("清空选择", close_default, "clear")];
				return h("th", {
					class: "live-actions-cell",
					scope: "col"
				}, actions ? h("div", { class: "live-bulk" }, actions) : "操作");
			}
			const disabled = row.status !== "online";
			const removable = row.status === "offline";
			const label = row.jopens ? "选择通道" : "选择台站";
			return h("td", { class: "live-actions-cell" }, [h("div", { class: "file-actions" }, [h("label", {
				class: "file-action file-choice",
				"data-tooltip": label
			}, [h("input", {
				type: "checkbox",
				"aria-label": label + " " + (row.jopens || row.station),
				disabled: props.deleting || disabled && !removable,
				checked: props.selected,
				onChange: () => emit("toggle")
			}), h("span", {
				class: "file-choice-mark",
				"aria-hidden": true
			}, [icon(check_default)])]), button("实时波形", data_line_default, "preview", disabled)])]);
		};
	}
});
var StationFilters = /* @__PURE__ */ defineComponent({
	name: "StationFilters",
	props: {
		label: String,
		search: String,
		filter: String
	},
	emits: ["update:search", "update:filter"],
	setup(props, { emit }) {
		const choices = [
			["all", "全部"],
			["online", "在线"],
			["offline", "离线"]
		];
		return () => h("div", { class: "filters station-filters" }, [h(ElInput, {
			modelValue: props.search,
			"onUpdate:modelValue": (value) => emit("update:search", value),
			prefixIcon: search_default,
			placeholder: "搜索台网、台站或分量",
			"aria-label": props.label,
			clearable: true
		}), h("div", {
			class: "choices",
			role: "group",
			"aria-label": "在线状态筛选"
		}, choices.map(([key, label]) => h("button", {
			key,
			type: "button",
			"aria-pressed": props.filter === key,
			onClick: () => emit("update:filter", key)
		}, label)))]);
	}
});
var _sfc_main$2 = /*@__PURE__*/ Object.assign({ name: "PageNavigation" }, {
	__name: "Base",
	props: {
		page: Number,
		pages: Number,
		total: Number,
		unit: String,
		size: Number,
		disabled: Boolean
	},
	emits: ["change", "resize"],
	setup(__props) {
		const pageSizes = [
			100,
			200,
			500,
			1e3
		];
		return (_ctx, _cache) => {
			return openBlock(), createElementBlock("footer", _hoisted_1$2, [createBaseVNode("div", _hoisted_2$2, [
				createBaseVNode("span", _hoisted_3$2, [
					_cache[2] || (_cache[2] = createTextVNode("共 ", -1)),
					createBaseVNode("strong", null, toDisplayString(formatCount(__props.total)), 1),
					createTextVNode(" " + toDisplayString(__props.unit), 1)
				]),
				createVNode(unref(ElSelect), {
					"model-value": __props.size,
					"aria-label": "每页显示数量",
					class: "page-size-select",
					placement: "top-start",
					"fallback-placements": ["top-end"],
					"onUpdate:modelValue": _cache[0] || (_cache[0] = ($event) => _ctx.$emit("resize", $event))
				}, {
					default: withCtx(() => [(openBlock(), createElementBlock(Fragment, null, renderList(pageSizes, (count) => {
						return createVNode(unref(ElOption), {
							key: count,
							value: count,
							label: count + " 条 / 页"
						}, null, 8, ["value", "label"]);
					}), 64))]),
					_: 1
				}, 8, ["model-value"]),
				__props.pages > 1 ? (openBlock(), createBlock(unref(ElConfigProvider), {
					key: 0,
					locale: unref(zh_cn_default)
				}, {
					default: withCtx(() => [createVNode(unref(ElPagination), {
						background: "",
						layout: "prev, pager, next, jumper",
						"pager-count": 5,
						"current-page": __props.page,
						"page-count": __props.pages,
						disabled: __props.disabled,
						"onUpdate:currentPage": _cache[1] || (_cache[1] = ($event) => _ctx.$emit("change", $event))
					}, null, 8, [
						"current-page",
						"page-count",
						"disabled"
					])]),
					_: 1
				}, 8, ["locale"])) : createCommentVNode("", true)
			])]);
		};
	}
});
/**
* @deprecated Removed after 3.0.0, Use `ButtonProps` instead.
*/
var buttonProps = buildProps({
	/**
	* @description button size
	*/
	size: useSizeProp,
	/**
	* @description disable the button
	*/
	disabled: {
		type: Boolean,
		default: void 0
	},
	/**
	* @description button type
	*/
	type: {
		type: String,
		values: [
			"default",
			"primary",
			"success",
			"warning",
			"info",
			"danger",
			"text",
			""
		],
		default: ""
	},
	/**
	* @description icon component
	*/
	icon: { type: iconPropType },
	/**
	* @description native button type
	*/
	nativeType: {
		type: String,
		values: [
			"button",
			"submit",
			"reset"
		],
		default: "button"
	},
	/**
	* @description determine whether it's loading
	*/
	loading: Boolean,
	/**
	* @description customize loading icon component
	*/
	loadingIcon: {
		type: iconPropType,
		default: () => loading_default
	},
	/**
	* @description determine whether it's a plain button
	*/
	plain: {
		type: Boolean,
		default: void 0
	},
	/**
	* @description determine whether it's a text button
	*/
	text: {
		type: Boolean,
		default: void 0
	},
	/**
	* @description determine whether it's a link button
	*/
	link: Boolean,
	/**
	* @description determine whether the text button background color is always on
	*/
	bg: Boolean,
	/**
	* @description native button autofocus
	*/
	autofocus: Boolean,
	/**
	* @description determine whether it's a round button
	*/
	round: {
		type: Boolean,
		default: void 0
	},
	/**
	* @description determine whether it's a circle button
	*/
	circle: Boolean,
	/**
	* @description determine whether it's a dashed button
	*/
	dashed: {
		type: Boolean,
		default: void 0
	},
	/**
	* @description custom button color, automatically calculate `hover` and `active` color
	*/
	color: String,
	/**
	* @description dark mode, which automatically converts `color` to dark mode colors
	*/
	dark: Boolean,
	/**
	* @description automatically insert a space between two chinese characters
	*/
	autoInsertSpace: {
		type: Boolean,
		default: void 0
	},
	/**
	* @description custom element tag
	*/
	tag: {
		type: definePropType([String, Object]),
		default: "button"
	}
});
var buttonEmits = { click: (evt) => evt instanceof MouseEvent };
// node_modules/element-plus/es/components/button/src/constants.mjs
var buttonGroupContextKey = Symbol("buttonGroupContextKey");
// node_modules/element-plus/es/components/button/src/use-button.mjs
var useButton = (props, emit) => {
	useDeprecated({
		from: "type.text",
		replacement: "link",
		version: "3.0.0",
		scope: "props",
		ref: "https://element-plus.org/en-US/component/button.html#button-attributes"
	}, computed(() => props.type === "text"));
	const buttonGroupContext = inject(buttonGroupContextKey, void 0);
	const globalConfig = useGlobalConfig("button");
	const { form } = useFormItem();
	const _size = useFormSize(computed(() => buttonGroupContext?.size));
	const _disabled = useFormDisabled();
	const _ref = /* @__PURE__ */ ref();
	const slots = useSlots();
	const _type = computed(() => props.type || buttonGroupContext?.type || globalConfig.value?.type || "");
	const autoInsertSpace = computed(() => props.autoInsertSpace ?? globalConfig.value?.autoInsertSpace ?? false);
	const _plain = computed(() => props.plain ?? globalConfig.value?.plain ?? false);
	const _round = computed(() => props.round ?? globalConfig.value?.round ?? false);
	const _text = computed(() => props.text ?? globalConfig.value?.text ?? false);
	const _dashed = computed(() => props.dashed ?? globalConfig.value?.dashed ?? false);
	const _props = computed(() => {
		if (props.tag === "button") return {
			ariaDisabled: _disabled.value || props.loading,
			disabled: _disabled.value || props.loading,
			autofocus: props.autofocus,
			type: props.nativeType
		};
		return {};
	});
	const shouldAddSpace = computed(() => {
		const defaultSlot = slots.default?.();
		if (autoInsertSpace.value && defaultSlot?.length === 1) {
			const slot = defaultSlot[0];
			if (slot?.type === Text) {
				const text = slot.children;
				return /^\p{Unified_Ideograph}{2}$/u.test(text.trim());
			}
		}
		return false;
	});
	const handleClick = (evt) => {
		if (_disabled.value || props.loading) {
			evt.stopPropagation();
			return;
		}
		if (props.nativeType === "reset") form?.resetFields();
		emit("click", evt);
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
		_dashed,
		shouldAddSpace,
		handleClick
	};
};
// node_modules/@ctrl/tinycolor/dist/module/util.js
/**
* Take input from [0, n] and return it as [0, 1]
* @hidden
*/
function bound01(n, max) {
	if (isOnePointZero(n)) n = "100%";
	const isPercent = isPercentage(n);
	const value = typeof n === "number" ? n : parseFloat(n);
	n = max === 360 ? value : Math.min(max, Math.max(0, value));
	if (isPercent) n = Math.trunc(n * max) / 100;
	if (Math.abs(n - max) < 1e-6) return 1;
	if (max === 360) {
		if (!Number.isFinite(n)) return 0;
		n = (n < 0 ? n % max + max : n % max) / max;
	} else n = n % max / max;
	return n;
}
/**
* Force a number between 0 and 1
* @hidden
*/
function clamp01(val) {
	return Math.min(1, Math.max(0, val));
}
/**
* Need to handle unitless 1.0 as 100%, since once it is a number, there is no difference between it and 1
* <http://stackoverflow.com/questions/7422072/javascript-how-to-detect-number-as-a-decimal-including-1-0>
* @hidden
*/
function isOnePointZero(n) {
	return typeof n === "string" && n.includes(".") && !/[%e]/i.test(n) && parseFloat(n) === 1;
}
/**
* Check to see if string passed in is a percentage
* @hidden
*/
function isPercentage(n) {
	return typeof n === "string" && n.indexOf("%") !== -1;
}
/**
* Return a valid alpha value [0,1] with all invalid values being set to 1
* @hidden
*/
function boundAlpha(a) {
	a = typeof a === "string" && a.trim().endsWith("%") ? parseFloat(a) / 100 : parseFloat(a);
	if (isNaN(a) || a < 0 || a > 1) a = 1;
	return a;
}
/**
* Scale HSL and HSV ratios to 0-100 without truncating through a percentage string.
* @hidden
*/
function convertToPercentageNumber(n) {
	const value = Number(n);
	return value <= 1 ? value * 100 : n;
}
/**
* Remove the floating point noise from a channel in [0, 255]. A channel that is exactly half,
* like 127.5, often comes out of a conversion as 127.49999999999999 and is rounded down
* @hidden
*/
function removeNoise(n) {
	return Math.round(n * 1e9) / 1e9;
}
/**
* Force a hex value to have 2 characters
* @hidden
*/
function pad2(c) {
	return c.length === 1 ? "0" + c : String(c);
}
// node_modules/@ctrl/tinycolor/dist/module/conversion.js
/**
* Handle bounds / percentage checking to conform to CSS color spec
* <http://www.w3.org/TR/css3-color/>
* *Assumes:* r, g, b in [0, 255] or [0, 1]
* *Returns:* { r, g, b } in [0, 255]
*/
function rgbToRgb(r, g, b) {
	return {
		r: bound01(r, 255) * 255,
		g: bound01(g, 255) * 255,
		b: bound01(b, 255) * 255
	};
}
/**
* Converts an RGB color value to HSL.
* *Assumes:* r, g, and b are contained in [0, 255] or [0, 1]
* *Returns:* { h, s, l } in [0,1]
*/
function rgbToHsl(r, g, b) {
	r = bound01(r, 255);
	g = bound01(g, 255);
	b = bound01(b, 255);
	const max = Math.max(r, g, b);
	const min = Math.min(r, g, b);
	let h = 0;
	let s;
	const l = (max + min) / 2;
	if (max === min) {
		s = 0;
		h = 0;
	} else {
		const d = max - min;
		s = l > .5 ? d / (2 - max - min) : d / (max + min);
		switch (max) {
			case r:
				h = (g - b) / d + (g < b ? 6 : 0);
				break;
			case g:
				h = (b - r) / d + 2;
				break;
			case b: h = (r - g) / d + 4;
		}
		h /= 6;
	}
	return {
		h,
		s,
		l
	};
}
function hue2rgb(p, q, t) {
	if (t < 0) t += 1;
	if (t > 1) t -= 1;
	if (t < 1 / 6) return p + (q - p) * (6 * t);
	if (t < .5) return q;
	if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
	return p;
}
/**
* Converts an HSL color value to RGB.
*
* *Assumes:* h is contained in [0, 1] or [0, 360] and s and l are contained [0, 1] or [0, 100]
* *Returns:* { r, g, b } in the set [0, 255]
*/
function hslToRgb(h, s, l) {
	let r;
	let g;
	let b;
	h = bound01(h, 360);
	s = bound01(s, 100);
	l = bound01(l, 100);
	if (s === 0) {
		g = l;
		b = l;
		r = l;
	} else {
		const q = l < .5 ? l * (1 + s) : l + s - l * s;
		const p = 2 * l - q;
		r = hue2rgb(p, q, h + 1 / 3);
		g = hue2rgb(p, q, h);
		b = hue2rgb(p, q, h - 1 / 3);
	}
	return {
		r: removeNoise(r * 255),
		g: removeNoise(g * 255),
		b: removeNoise(b * 255)
	};
}
/**
* Converts an RGB color value to HSV
*
* *Assumes:* r, g, and b are contained in the set [0, 255] or [0, 1]
* *Returns:* { h, s, v } in [0,1]
*/
function rgbToHsv(r, g, b) {
	r = bound01(r, 255);
	g = bound01(g, 255);
	b = bound01(b, 255);
	const max = Math.max(r, g, b);
	const min = Math.min(r, g, b);
	let h = 0;
	const v = max;
	const d = max - min;
	const s = max === 0 ? 0 : d / max;
	if (max === min) h = 0;
	else {
		switch (max) {
			case r:
				h = (g - b) / d + (g < b ? 6 : 0);
				break;
			case g:
				h = (b - r) / d + 2;
				break;
			case b: h = (r - g) / d + 4;
		}
		h /= 6;
	}
	return {
		h,
		s,
		v
	};
}
/**
* Converts an HSV color value to RGB.
*
* *Assumes:* h is contained in [0, 1] or [0, 360] and s and v are contained in [0, 1] or [0, 100]
* *Returns:* { r, g, b } in the set [0, 255]
*/
function hsvToRgb(h, s, v) {
	h = bound01(h, 360) * 6;
	s = bound01(s, 100);
	v = bound01(v, 100);
	const i = Math.floor(h);
	const f = h - i;
	const p = v * (1 - s);
	const q = v * (1 - f * s);
	const t = v * (1 - (1 - f) * s);
	const mod = i % 6;
	const r = [
		v,
		q,
		p,
		p,
		t,
		v
	][mod];
	const g = [
		t,
		v,
		v,
		q,
		p,
		p
	][mod];
	const b = [
		p,
		p,
		t,
		v,
		v,
		q
	][mod];
	return {
		r: removeNoise(r * 255),
		g: removeNoise(g * 255),
		b: removeNoise(b * 255)
	};
}
/** Char code of a hex digit 0-15, "0"-"9" then "a"-"f" */
function hexCharCode(digit) {
	return digit < 10 ? 48 + digit : 87 + digit;
}
/** Round a channel and convert it to two character hex, values outside 0-255 use toString */
function channelToHex(c) {
	const rounded = Math.round(c);
	if (rounded >= 0 && rounded <= 255) return String.fromCharCode(hexCharCode(rounded >> 4), hexCharCode(rounded & 15));
	return pad2(rounded.toString(16));
}
/** Same as `pad2(convertDecimalToHex(d))`, using channelToHex for the 0-255 fast path */
function decimalToHexPair(d) {
	return channelToHex(parseFloat(d) * 255);
}
/**
* Converts an RGB color to hex
*
* *Assumes:* r, g, and b are contained in the set [0, 255]
* *Returns:* a 3 or 6 character hex
*/
function rgbToHex(r, g, b, allow3Char) {
	const rHex = channelToHex(r);
	const gHex = channelToHex(g);
	const bHex = channelToHex(b);
	if (allow3Char && rHex.startsWith(rHex.charAt(1)) && gHex.startsWith(gHex.charAt(1)) && bHex.startsWith(bHex.charAt(1))) return rHex.charAt(0) + gHex.charAt(0) + bHex.charAt(0);
	return rHex + gHex + bHex;
}
/**
* Converts an RGBA color plus alpha transparency to hex
*
* *Assumes:* r, g, b are contained in the set [0, 255] and a in [0, 1]
* *Returns:* a 4 or 8 character rgba hex
*/
function rgbaToHex(r, g, b, a, allow4Char) {
	const rHex = channelToHex(r);
	const gHex = channelToHex(g);
	const bHex = channelToHex(b);
	const aHex = decimalToHexPair(a);
	if (allow4Char && rHex.startsWith(rHex.charAt(1)) && gHex.startsWith(gHex.charAt(1)) && bHex.startsWith(bHex.charAt(1)) && aHex.startsWith(aHex.charAt(1))) return rHex.charAt(0) + gHex.charAt(0) + bHex.charAt(0) + aHex.charAt(0);
	return rHex + gHex + bHex + aHex;
}
/**
* Converts CMYK to RBG
* Assumes c, m, y, k are in the set [0, 100]
*/
function cmykToRgb(c, m, y, k) {
	const cConv = c / 100;
	const mConv = m / 100;
	const yConv = y / 100;
	const kConv = k / 100;
	const r = 255 * (1 - cConv) * (1 - kConv);
	const g = 255 * (1 - mConv) * (1 - kConv);
	const b = 255 * (1 - yConv) * (1 - kConv);
	return {
		r: removeNoise(r),
		g: removeNoise(g),
		b: removeNoise(b)
	};
}
function rgbToCmyk(r, g, b) {
	let c = 1 - r / 255;
	let m = 1 - g / 255;
	let y = 1 - b / 255;
	let k = Math.min(c, m, y);
	if (k === 1) {
		c = 0;
		m = 0;
		y = 0;
	} else {
		c = (c - k) / (1 - k) * 100;
		m = (m - k) / (1 - k) * 100;
		y = (y - k) / (1 - k) * 100;
	}
	k *= 100;
	return {
		c: Math.round(c),
		m: Math.round(m),
		y: Math.round(y),
		k: Math.round(k)
	};
}
/**
* Converts an RGB color to OKLCH
*
* *Assumes:* r, g, and b are contained in the set [0, 255]
* *Returns:* { l, c, h } with l in [0, 1], c from 0 and h in [0, 360)
*/
function rgbToOklch(r, g, b) {
	const [l, labA, labB] = linearSrgbToOklab(srgbToLinear(r / 255), srgbToLinear(g / 255), srgbToLinear(b / 255));
	const c = Math.sqrt(labA * labA + labB * labB);
	if (c <= 4e-6) return {
		l: Math.min(1, l),
		c: 0,
		h: 0
	};
	const h = Math.atan2(labB, labA) * 180 / Math.PI;
	return {
		l: Math.min(1, l),
		c,
		h: h < 0 ? h + 360 : h
	};
}
/**
* Converts an OKLCH color to RGB. OKLCH can describe colors that sRGB can't show, those are
* gamut mapped like CSS Color 4: chroma is lowered, keeping lightness and hue, until clipping
* the rest is no longer noticeable. <https://www.w3.org/TR/css-color-4/#gamut-mapping>
*
* *Assumes:* l is contained in [0, 1], c is 0 or more and h is in degrees
* *Returns:* { r, g, b } in the set [0, 255]
*/
function oklchToRgb(l, c, h) {
	if (l >= 1) return {
		r: 255,
		g: 255,
		b: 255
	};
	if (l <= 0) return {
		r: 0,
		g: 0,
		b: 0
	};
	const hue = h * Math.PI / 180;
	const cos = Math.cos(hue);
	const sin = Math.sin(hue);
	const chroma = Math.max(0, c);
	let rgb = oklabToLinearSrgb(l, chroma * cos, chroma * sin);
	if (!isInSrgbGamut(rgb)) rgb = gamutMapToSrgb(l, chroma, cos, sin);
	return {
		r: linearToSrgb(rgb[0]) * 255,
		g: linearToSrgb(rgb[1]) * 255,
		b: linearToSrgb(rgb[2]) * 255
	};
}
/**
* Binary search for the chroma where clipping into sRGB is less than a just noticeable difference,
* the CSS Color 4 gamut mapping algorithm. Returns clipped linear sRGB.
*/
function gamutMapToSrgb(l, c, cos, sin) {
	const jnd = .02;
	const epsilon = 1e-4;
	let clipped = clipToSrgb(oklabToLinearSrgb(l, c * cos, c * sin));
	if (deltaEOK(l, c * cos, c * sin, clipped) < jnd) return clipped;
	let min = 0;
	let max = c;
	let minInGamut = true;
	while (max - min > epsilon) {
		const chroma = (min + max) / 2;
		const current = oklabToLinearSrgb(l, chroma * cos, chroma * sin);
		if (minInGamut && isInSrgbGamut(current)) {
			min = chroma;
			continue;
		}
		clipped = clipToSrgb(current);
		const delta = deltaEOK(l, chroma * cos, chroma * sin, clipped);
		if (delta < jnd) {
			if (jnd - delta < epsilon) break;
			minInGamut = false;
			min = chroma;
		} else max = chroma;
	}
	return clipped;
}
/** Distance in OKLab between a color and linear sRGB */
function deltaEOK(l, a, b, rgb) {
	const [l2, a2, b2] = linearSrgbToOklab(rgb[0], rgb[1], rgb[2]);
	const dl = l - l2;
	const da = a - a2;
	const db = b - b2;
	return Math.sqrt(dl * dl + da * da + db * db);
}
function isInSrgbGamut(rgb) {
	return rgb[0] >= 0 && rgb[0] <= 1 && rgb[1] >= 0 && rgb[1] <= 1 && rgb[2] >= 0 && rgb[2] <= 1;
}
function clipToSrgb(rgb) {
	return [
		Math.min(1, Math.max(0, rgb[0])),
		Math.min(1, Math.max(0, rgb[1])),
		Math.min(1, Math.max(0, rgb[2]))
	];
}
/** sRGB channel from 0-1 to linear light */
function srgbToLinear(channel) {
	return channel <= .04045 ? channel / 12.92 : ((channel + .055) / 1.055) ** 2.4;
}
/** Linear light channel from 0-1 to sRGB */
function linearToSrgb(channel) {
	return channel <= .0031308 ? channel * 12.92 : 1.055 * channel ** (1 / 2.4) - .055;
}
/**
* Linear sRGB to OKLab, with the CSS Color 4 matrices.
* sRGB to XYZ D65 to LMS is combined into the first matrix.
*/
function linearSrgbToOklab(r, g, b) {
	const long = Math.cbrt(.41222146947076305 * r + .5363325372617348 * g + .05144599326750221 * b);
	const medium = Math.cbrt(.21190349581782522 * r + .6806995506452344 * g + .10739695353694056 * b);
	const short = Math.cbrt(.08830245919005643 * r + .2817188391361215 * g + .6299787016738222 * b);
	return [
		.210454268309314 * long + .7936177747023054 * medium - .0040720430116193 * short,
		1.9779985324311684 * long - 2.42859224204858 * medium + .450593709617411 * short,
		.0259040424655478 * long + .7827717124575296 * medium - .8086757549230774 * short
	];
}
/** OKLab to linear sRGB, channels outside of 0-1 are outside the sRGB gamut */
function oklabToLinearSrgb(l, a, b) {
	const cbrtLong = l + .3963377773761749 * a + .2158037573099136 * b;
	const cbrtMedium = l - .1055613458156586 * a - .0638541728258133 * b;
	const cbrtShort = l - .0894841775298119 * a - 1.2914855480194092 * b;
	const long = cbrtLong * cbrtLong * cbrtLong;
	const medium = cbrtMedium * cbrtMedium * cbrtMedium;
	const short = cbrtShort * cbrtShort * cbrtShort;
	return [
		4.076741636075958 * long - 3.3077115392580616 * medium + .2309699031821043 * short,
		-1.2684379732850317 * long + 2.6097573492876887 * medium - .34131937600265727 * short,
		-.004196076138675564 * long - .7034186179359363 * medium + 1.7076146940746117 * short
	];
}
function numberInputToObject(color) {
	return {
		r: color >> 16,
		g: (color & 65280) >> 8,
		b: color & 255
	};
}
// node_modules/@ctrl/tinycolor/dist/module/css-color-names.js
/**
* @hidden
*/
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
// node_modules/@ctrl/tinycolor/dist/module/format-input.js
/**
* Given a string or object, convert that input to RGB
*
* Possible string inputs:
* ```
* "red"
* "#f00" or "f00"
* "#ff0000" or "ff0000"
* "#ff000000" or "ff000000"
* "rgb 255 0 0" or "rgb (255, 0, 0)"
* "rgb 1.0 0 0" or "rgb (1, 0, 0)"
* "rgba (255, 0, 0, 1)" or "rgba 255, 0, 0, 1"
* "rgba (1.0, 0, 0, 1)" or "rgba 1.0, 0, 0, 1"
* "hsl(0, 100%, 50%)" or "hsl 0 100% 50%"
* "hsla(0, 100%, 50%, 1)" or "hsla 0 100% 50%, 1"
* "hsv(0, 100%, 100%)" or "hsv 0 100% 100%"
* "cmyk(0, 20, 0, 0)" or "cmyk 0 20 0 0"
* "oklch(62.8% 0.258 29.23)" or "oklch(0.628 0.258 29.23 / 50%)"
* ```
*
* OKLCH input outside of sRGB is gamut mapped for `r`, `g` and `b`, and also returned as `oklch`
*/
function inputToRGB(color) {
	let rgb = {
		r: 0,
		g: 0,
		b: 0
	};
	let a = 1;
	let ok = false;
	let format = false;
	let oklch;
	if (typeof color === "string") color = stringInputToObject(color);
	if (typeof color === "object") {
		if (isValidCSSUnit(color.r) && isValidCSSUnit(color.g) && isValidCSSUnit(color.b)) {
			rgb = rgbToRgb(color.r, color.g, color.b);
			ok = true;
			const { r } = color;
			format = typeof r !== "number" && String(r).endsWith("%") ? "prgb" : "rgb";
		} else if (isValidCSSUnit(color.h) && isValidCSSUnit(color.s) && isValidCSSUnit(color.v)) {
			const s = convertToPercentageNumber(color.s);
			const v = convertToPercentageNumber(color.v);
			rgb = hsvToRgb(hueInDegrees(color.h), s, v);
			ok = true;
			format = "hsv";
		} else if (isValidCSSUnit(color.h) && isValidCSSUnit(color.s) && isValidCSSUnit(color.l)) {
			const s = convertToPercentageNumber(color.s);
			const l = convertToPercentageNumber(color.l);
			rgb = hslToRgb(hueInDegrees(color.h), s, l);
			ok = true;
			format = "hsl";
		} else if (isValidCSSUnit(color.l) && isValidCSSUnit(color.c) && isValidCSSUnit(color.h)) {
			const l = oklchLightness(color.l);
			const c = oklchChroma(color.c);
			const h = oklchHue(color.h);
			if (Number.isFinite(l + c + h)) {
				oklch = {
					l,
					c,
					h
				};
				rgb = oklchToRgb(l, c, h);
				ok = true;
				format = "oklch";
			}
		} else if (isValidCSSUnit(color.c) && isValidCSSUnit(color.m) && isValidCSSUnit(color.y) && isValidCSSUnit(color.k)) {
			rgb = cmykToRgb(color.c, color.m, color.y, color.k);
			ok = true;
			format = "cmyk";
		}
		if (Object.prototype.hasOwnProperty.call(color, "a")) a = color.a;
	}
	a = boundAlpha(a);
	return {
		ok,
		format: color.format || format,
		r: Math.min(255, Math.max(rgb.r, 0)),
		g: Math.min(255, Math.max(rgb.g, 0)),
		b: Math.min(255, Math.max(rgb.b, 0)),
		a,
		oklch
	};
}
/** OKLCH lightness from 0-1 or 0%-100%, clamped like CSS */
function oklchLightness(value) {
	return clamp01(typeof value === "number" ? value : cssNumber(value, 1, false));
}
/** OKLCH chroma as a number, or a percentage where 100% is 0.4. Negative chroma is 0 like CSS. */
function oklchChroma(value) {
	return Math.max(0, typeof value === "number" ? value : cssNumber(value, .4, false));
}
/** OKLCH hue as degrees from 0-360, from a number or a CSS angle */
function oklchHue(value) {
	const wrapped = (typeof value === "number" ? value : cssNumber(value, NaN, true)) % 360;
	return wrapped < 0 ? wrapped + 360 : Math.abs(wrapped);
}
/** Parse a CSS number like `.5` or `1e-3`, a percentage of `percent`, or an angle in degrees */
function cssNumber(value, percent, angle) {
	const match = /^([+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?)([a-z%]*)$/.exec(value.trim().toLowerCase());
	return match ? withUnit(Number(match[1]), match[2], percent, angle) : NaN;
}
/** Apply a CSS unit, `%` is a share of `percent` and angles are converted to degrees */
function withUnit(n, unit, percent, angle) {
	switch (unit) {
		case "": return n;
		case "%": return angle ? NaN : n / 100 * percent;
		case "deg": return angle ? n : NaN;
		case "grad": return angle ? n * .9 : NaN;
		case "rad": return angle ? n * 180 / Math.PI : NaN;
		case "turn": return angle ? n * 360 : NaN;
		default: return NaN;
	}
}
var CSS_NUMBER = "[+-]?(?:\\d*\\.\\d+|\\d+)(?:e[+-]?\\d+)?";
var CSS_UNIT = `${CSS_NUMBER}%?`;
var ANGLE_UNITS = "deg|grad|rad|turn";
var CSS_HUE = `${CSS_NUMBER}(?:%|${ANGLE_UNITS})?`;
var HUE_ANGLE = new RegExp(`^(${CSS_NUMBER})(${ANGLE_UNITS})$`);
function hueInDegrees(hue) {
	const angle = typeof hue === "string" && HUE_ANGLE.exec(hue.trim().toLowerCase());
	return angle ? withUnit(Number(angle[1]), angle[2], NaN, true) : hue;
}
var FUNCTION_START = "[\\s|(]+";
var SEPARATOR = "[,|\\s]+";
var FUNCTION_END = "\\s*(?:\\)|$)";
var COMPONENT = `(${CSS_UNIT})`;
var ALPHA = `(${CSS_UNIT}|none)`;
function matchColor(name, first = CSS_UNIT) {
	return new RegExp(`${name}${FUNCTION_START}(${first})${SEPARATOR}${COMPONENT}${SEPARATOR}${COMPONENT}(?:[,|\\s/]+${ALPHA})?${FUNCTION_END}`);
}
var matchers = {
	CSS_UNIT: new RegExp(CSS_UNIT),
	rgb: matchColor("rgba?"),
	hsl: matchColor("hsla?", CSS_HUE),
	hsv: matchColor("hsva?", CSS_HUE),
	cmyk: new RegExp(`cmyk${FUNCTION_START}${COMPONENT}${SEPARATOR}${COMPONENT}${SEPARATOR}${COMPONENT}${SEPARATOR}${COMPONENT}${FUNCTION_END}`)
};
function alphaFromToken(alpha) {
	return alpha === "none" ? 0 : alpha;
}
/**
* Permissive string parsing.  Take in a number of formats, and output an object
* based on detected format.  Returns `{ r, g, b }` or `{ h, s, l }` or `{ h, s, v}` or `{ l, c, h }` or `{c, m, y, k}` or `{c, m, y, k, a}`
*/
function stringInputToObject(color) {
	color = color.trim().toLowerCase();
	if (color.length === 0) return false;
	if (color.startsWith("oklch")) return oklchStringToObject(color);
	let named = false;
	if (names[color]) {
		color = names[color];
		named = true;
	} else if (color === "transparent") return {
		r: 0,
		g: 0,
		b: 0,
		a: 0,
		format: "name"
	};
	if (typeof color === "string" && color.length <= 9) {
		const hex = hexToObject(color, named);
		if (hex) return hex;
	}
	let match = matchers.rgb.exec(color);
	if (match) return match[4] === void 0 ? {
		r: match[1],
		g: match[2],
		b: match[3]
	} : {
		r: match[1],
		g: match[2],
		b: match[3],
		a: alphaFromToken(match[4])
	};
	match = matchers.hsl.exec(color);
	if (match) return match[4] === void 0 ? {
		h: match[1],
		s: match[2],
		l: match[3]
	} : {
		h: match[1],
		s: match[2],
		l: match[3],
		a: alphaFromToken(match[4])
	};
	match = matchers.hsv.exec(color);
	if (match) return match[4] === void 0 ? {
		h: match[1],
		s: match[2],
		v: match[3]
	} : {
		h: match[1],
		s: match[2],
		v: match[3],
		a: alphaFromToken(match[4])
	};
	match = matchers.cmyk.exec(color);
	if (match) return {
		c: match[1],
		m: match[2],
		y: match[3],
		k: match[4]
	};
	return false;
}
/**
* Parse `oklch(L C H / A)` with units applied, `inputToRGB` clamps them like the object input.
* Like the other color functions, commas, a missing slash and missing parentheses are allowed.
* `none` is a missing component, which CSS treats as 0.
*/
function oklchStringToObject(color) {
	const match = /^oklch(?:\s*\(\s*|\s+)(?:none|([+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?)(%?))[\s,]+(?:none|([+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?)(%?))[\s,]+(?:none|([+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?)(deg|grad|rad|turn)?)(?:(?:\s*[,/]\s*|\s+)(none|([+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?)(%?)))?\s*\)?$/.exec(color);
	if (!match) return false;
	const l = match[1] === void 0 ? 0 : withUnit(Number(match[1]), match[2], 1, false);
	const c = match[3] === void 0 ? 0 : withUnit(Number(match[3]), match[4], .4, false);
	const h = match[5] === void 0 ? 0 : withUnit(Number(match[5]), match[6] ?? "", NaN, true);
	if (match[7] === void 0) return {
		l,
		c,
		h
	};
	return {
		l,
		c,
		h,
		a: match[8] === void 0 ? 0 : withUnit(Number(match[8]), match[9], 1, false)
	};
}
/**
* Parse `#rgb`, `#rgba`, `#rrggbb` and `#rrggbbaa`, with or without the `#`.
* Reads char codes directly instead of matching a regex per length and calling parseInt.
*/
function hexToObject(color, named) {
	const start = color.startsWith("#") ? 1 : 0;
	const length = color.length - start;
	if (length === 6 || length === 8) {
		const r = hexDigit(color, start) * 16 + hexDigit(color, start + 1);
		const g = hexDigit(color, start + 2) * 16 + hexDigit(color, start + 3);
		const b = hexDigit(color, start + 4) * 16 + hexDigit(color, start + 5);
		if (length === 6) return Number.isNaN(r + g + b) ? void 0 : {
			r,
			g,
			b,
			format: named ? "name" : "hex"
		};
		const a = hexDigit(color, start + 6) * 16 + hexDigit(color, start + 7);
		return Number.isNaN(r + g + b + a) ? void 0 : {
			r,
			g,
			b,
			a: a / 255,
			format: named ? "name" : "hex8"
		};
	}
	if (length === 3 || length === 4) {
		const r = hexDigit(color, start) * 17;
		const g = hexDigit(color, start + 1) * 17;
		const b = hexDigit(color, start + 2) * 17;
		if (length === 3) return Number.isNaN(r + g + b) ? void 0 : {
			r,
			g,
			b,
			format: named ? "name" : "hex"
		};
		const a = hexDigit(color, start + 3) * 17;
		return Number.isNaN(r + g + b + a) ? void 0 : {
			r,
			g,
			b,
			a: a / 255,
			format: named ? "name" : "hex8"
		};
	}
}
/** Value of the hex digit at index, or NaN when it isn't one */
function hexDigit(color, index) {
	const code = color.charCodeAt(index);
	if (code >= 48 && code <= 57) return code - 48;
	if (code >= 97 && code <= 102) return code - 87;
	if (code >= 65 && code <= 70) return code - 55;
	return NaN;
}
/**
* Check to see if it looks like a CSS unit
* (see `matchers` above for definition).
*/
function isValidCSSUnit(color) {
	if (typeof color === "number") return !Number.isNaN(color);
	if (color === void 0) return false;
	return matchers.CSS_UNIT.test(color);
}
// node_modules/@ctrl/tinycolor/dist/module/index.js
var TinyColor = class TinyColor {
	constructor(color = "", opts = {}) {
		if (color instanceof TinyColor) return color;
		if (typeof color === "number") color = numberInputToObject(color);
		this.originalInput = color;
		const rgb = inputToRGB(color);
		this.originalInput = color;
		this.r = rgb.r;
		this.g = rgb.g;
		this.b = rgb.b;
		this.a = rgb.a;
		this.roundA = Math.round(100 * this.a) / 100;
		this.format = opts.format ?? rgb.format;
		this.gradientType = opts.gradientType;
		if (this.r < 1) this.r = Math.round(this.r);
		if (this.g < 1) this.g = Math.round(this.g);
		if (this.b < 1) this.b = Math.round(this.b);
		this.isValid = rgb.ok;
	}
	/**
	* Returns true if the perceived brightness is below the threshold.
	* @param threshold brightness cutoff from 0-255, defaults to 128
	*/
	isDark(threshold = 128) {
		return this.getBrightness() < threshold;
	}
	/**
	* Returns true if the perceived brightness is at or above the threshold.
	* @param threshold brightness cutoff from 0-255, defaults to 128
	*/
	isLight(threshold = 128) {
		return !this.isDark(threshold);
	}
	/**
	* Returns the perceived brightness of the color, from 0-255.
	*/
	getBrightness() {
		const rgb = this.toRgb();
		return (rgb.r * 299 + rgb.g * 587 + rgb.b * 114) / 1e3;
	}
	/**
	* Returns the perceived luminance of a color, from 0-1.
	*/
	getLuminance() {
		const rgb = this.toRgb();
		let R;
		let G;
		let B;
		const RsRGB = rgb.r / 255;
		const GsRGB = rgb.g / 255;
		const BsRGB = rgb.b / 255;
		if (RsRGB <= .03928) R = RsRGB / 12.92;
		else R = Math.pow((RsRGB + .055) / 1.055, 2.4);
		if (GsRGB <= .03928) G = GsRGB / 12.92;
		else G = Math.pow((GsRGB + .055) / 1.055, 2.4);
		if (BsRGB <= .03928) B = BsRGB / 12.92;
		else B = Math.pow((BsRGB + .055) / 1.055, 2.4);
		return .2126 * R + .7152 * G + .0722 * B;
	}
	/**
	* Returns the alpha value of a color, from 0-1.
	*/
	getAlpha() {
		return this.a;
	}
	/**
	* Sets the alpha value on the current color.
	*
	* @param alpha - The new alpha value. The accepted range is 0-1.
	*/
	setAlpha(alpha) {
		this.a = boundAlpha(alpha);
		this.roundA = Math.round(100 * this.a) / 100;
		return this;
	}
	/**
	* Returns whether the color is monochrome.
	*/
	isMonochrome() {
		const { s } = this.toHsl();
		return s === 0;
	}
	/**
	* Returns the object as a HSVA object.
	*/
	toHsv() {
		const hsv = rgbToHsv(this.r, this.g, this.b);
		return {
			h: hsv.h * 360,
			s: hsv.s,
			v: hsv.v,
			a: this.a
		};
	}
	/**
	* Returns the hsva values interpolated into a string with the following format:
	* "hsva(xxx, xxx, xxx, xx)".
	*/
	toHsvString() {
		const hsv = rgbToHsv(this.r, this.g, this.b);
		const h = Math.round(hsv.h * 360);
		const s = Math.round(hsv.s * 100);
		const v = Math.round(hsv.v * 100);
		return this.a === 1 ? `hsv(${h}, ${s}%, ${v}%)` : `hsva(${h}, ${s}%, ${v}%, ${this.roundA})`;
	}
	/**
	* Returns the object as a HSLA object.
	*/
	toHsl() {
		const hsl = rgbToHsl(this.r, this.g, this.b);
		return {
			h: hsl.h * 360,
			s: hsl.s,
			l: hsl.l,
			a: this.a
		};
	}
	/**
	* Returns the hsla values interpolated into a string with the following format:
	* "hsla(xxx, xxx, xxx, xx)".
	*/
	toHslString() {
		const hsl = rgbToHsl(this.r, this.g, this.b);
		const h = Math.round(hsl.h * 360);
		const s = Math.round(hsl.s * 100);
		const l = Math.round(hsl.l * 100);
		return this.a === 1 ? `hsl(${h}, ${s}%, ${l}%)` : `hsla(${h}, ${s}%, ${l}%, ${this.roundA})`;
	}
	/**
	* Returns the object as an OKLCH object, l from 0-1, c from 0 and h from 0-360.
	* Colors created from OKLCH keep their original values, even outside of sRGB.
	*/
	toOklch() {
		if (mightBeOklch(this.originalInput)) {
			const input = inputToRGB(this.originalInput);
			if (input.oklch && constructorChannel(input.r) === this.r && constructorChannel(input.g) === this.g && constructorChannel(input.b) === this.b) {
				const { l, c, h } = input.oklch;
				return {
					l,
					c,
					h,
					a: this.a
				};
			}
		}
		const { l, c, h } = rgbToOklch(this.r, this.g, this.b);
		return {
			l,
			c,
			h,
			a: this.a
		};
	}
	/**
	* Returns the OKLCH values as a CSS string, "oklch(62.796% 0.25768 29.234)"
	* or with alpha "oklch(62.796% 0.25768 29.234 / 0.5)".
	*/
	toOklchString() {
		const { l, c, h } = this.toOklch();
		return `oklch(${Math.round(l * 1e5) / 1e3}% ${Math.round(c * 1e5) / 1e5} ${Math.round(h * 1e3) / 1e3 % 360}${this.a === 1 ? "" : ` / ${this.roundA}`})`;
	}
	/**
	* Returns the hex value of the color.
	* @param allow3Char will shorten hex value to 3 char if possible
	*/
	toHex(allow3Char = false) {
		return rgbToHex(this.r, this.g, this.b, allow3Char);
	}
	/**
	* Returns the hex value of the color -with a # prefixed.
	* @param allow3Char will shorten hex value to 3 char if possible
	*/
	toHexString(allow3Char = false) {
		return "#" + this.toHex(allow3Char);
	}
	/**
	* Returns the hex 8 value of the color.
	* @param allow4Char will shorten hex value to 4 char if possible
	*/
	toHex8(allow4Char = false) {
		return rgbaToHex(this.r, this.g, this.b, this.a, allow4Char);
	}
	/**
	* Returns the hex 8 value of the color -with a # prefixed.
	* @param allow4Char will shorten hex value to 4 char if possible
	*/
	toHex8String(allow4Char = false) {
		return "#" + this.toHex8(allow4Char);
	}
	/**
	* Returns the shorter hex value of the color depends on its alpha -with a # prefixed.
	* @param allowShortChar will shorten hex value to 3 or 4 char if possible
	*/
	toHexShortString(allowShortChar = false) {
		return this.a === 1 ? this.toHexString(allowShortChar) : this.toHex8String(allowShortChar);
	}
	/**
	* Returns the object as a RGBA object.
	*/
	toRgb() {
		return {
			r: Math.round(this.r),
			g: Math.round(this.g),
			b: Math.round(this.b),
			a: this.a
		};
	}
	/**
	* Returns the RGBA values interpolated into a string with the following format:
	* "RGBA(xxx, xxx, xxx, xx)".
	*/
	toRgbString() {
		const r = Math.round(this.r);
		const g = Math.round(this.g);
		const b = Math.round(this.b);
		return this.a === 1 ? `rgb(${r}, ${g}, ${b})` : `rgba(${r}, ${g}, ${b}, ${this.roundA})`;
	}
	/**
	* Returns the object as a RGBA object.
	*/
	toPercentageRgb() {
		const fmt = (x) => `${Math.round(bound01(x, 255) * 100)}%`;
		return {
			r: fmt(this.r),
			g: fmt(this.g),
			b: fmt(this.b),
			a: this.a
		};
	}
	/**
	* Returns the RGBA values as unrounded ratios from 0-1.
	*/
	toRgbRatio() {
		return {
			r: this.r / 255,
			g: this.g / 255,
			b: this.b / 255,
			a: this.a
		};
	}
	/**
	* Returns the RGBA relative values interpolated into a string
	*/
	toPercentageRgbString() {
		const rnd = (x) => Math.round(bound01(x, 255) * 100);
		return this.a === 1 ? `rgb(${rnd(this.r)}%, ${rnd(this.g)}%, ${rnd(this.b)}%)` : `rgba(${rnd(this.r)}%, ${rnd(this.g)}%, ${rnd(this.b)}%, ${this.roundA})`;
	}
	toCmyk() {
		return { ...rgbToCmyk(this.r, this.g, this.b) };
	}
	toCmykString() {
		const { c, m, y, k } = rgbToCmyk(this.r, this.g, this.b);
		return `cmyk(${c}, ${m}, ${y}, ${k})`;
	}
	/**
	* The 'real' name of the color -if there is one.
	*/
	toName() {
		if (this.a === 0) return "transparent";
		if (this.a < 1) return false;
		const hex = "#" + rgbToHex(this.r, this.g, this.b, false);
		const colorNames = names;
		for (const key in colorNames) if (Object.prototype.hasOwnProperty.call(colorNames, key) && colorNames[key] === hex) return key;
		return false;
	}
	toString(format) {
		const formatSet = Boolean(format);
		format = format ?? this.format;
		let formattedString = false;
		const hasAlpha = this.a < 1 && this.a >= 0;
		if (!formatSet && hasAlpha && typeof format === "string" && (format.startsWith("hex") || format === "name")) {
			if (format === "name" && this.a === 0) return this.toName();
			return this.toRgbString();
		}
		if (format === "rgb") formattedString = this.toRgbString();
		if (format === "prgb") formattedString = this.toPercentageRgbString();
		if (format === "hex" || format === "hex6") formattedString = this.toHexString();
		if (format === "hex3") formattedString = this.toHexString(true);
		if (format === "hex4") formattedString = this.toHex8String(true);
		if (format === "hex8") formattedString = this.toHex8String();
		if (format === "name") formattedString = this.toName();
		if (format === "hsl") formattedString = this.toHslString();
		if (format === "hsv") formattedString = this.toHsvString();
		if (format === "oklch") formattedString = this.toOklchString();
		if (format === "cmyk") formattedString = this.toCmykString();
		return formattedString || this.toHexString();
	}
	toNumber() {
		return (Math.round(this.r) << 16) + (Math.round(this.g) << 8) + Math.round(this.b);
	}
	clone() {
		const clone = Object.assign(new TinyColor(), this);
		const { originalInput } = this;
		if (originalInput && typeof originalInput === "object") clone.originalInput = "l" in originalInput && "c" in originalInput && "h" in originalInput ? {
			...originalInput,
			l: originalInput.l,
			c: originalInput.c,
			h: originalInput.h
		} : { ...originalInput };
		return clone;
	}
	/**
	* Lighten the color a given amount. Providing 100 will always return white.
	* @param amount - valid between 1-100
	*/
	lighten(amount = 10) {
		const hsl = this.toHsl();
		hsl.l += amount / 100;
		hsl.l = clamp01(hsl.l);
		return new TinyColor(hsl);
	}
	/**
	* Brighten the color a given amount, from 0 to 100.
	* @param amount - valid between 1-100
	*/
	brighten(amount = 10) {
		const rgb = this.toRgb();
		rgb.r = Math.max(0, Math.min(255, rgb.r - Math.round(255 * -(amount / 100))));
		rgb.g = Math.max(0, Math.min(255, rgb.g - Math.round(255 * -(amount / 100))));
		rgb.b = Math.max(0, Math.min(255, rgb.b - Math.round(255 * -(amount / 100))));
		return new TinyColor(rgb);
	}
	/**
	* Darken the color a given amount, from 0 to 100.
	* Providing 100 will always return black.
	* @param amount - valid between 1-100
	*/
	darken(amount = 10) {
		const hsl = this.toHsl();
		hsl.l -= amount / 100;
		hsl.l = clamp01(hsl.l);
		return new TinyColor(hsl);
	}
	/**
	* Mix the color with pure white, from 0 to 100.
	* Providing 0 will do nothing, providing 100 will always return white.
	* @param amount - valid between 1-100
	*/
	tint(amount = 10) {
		return this.mix("white", amount);
	}
	/**
	* Mix the color with pure black, from 0 to 100.
	* Providing 0 will do nothing, providing 100 will always return black.
	* @param amount - valid between 1-100
	*/
	shade(amount = 10) {
		return this.mix("black", amount);
	}
	/**
	* Desaturate the color a given amount, from 0 to 100.
	* Providing 100 will is the same as calling greyscale
	* @param amount - valid between 1-100
	*/
	desaturate(amount = 10) {
		const hsl = this.toHsl();
		hsl.s -= amount / 100;
		hsl.s = clamp01(hsl.s);
		return new TinyColor(hsl);
	}
	/**
	* Saturate the color a given amount, from 0 to 100.
	* @param amount - valid between 1-100
	*/
	saturate(amount = 10) {
		const hsl = this.toHsl();
		hsl.s += amount / 100;
		hsl.s = clamp01(hsl.s);
		return new TinyColor(hsl);
	}
	/**
	* Completely desaturates a color into greyscale.
	* Same as calling `desaturate(100)`
	*/
	greyscale() {
		return this.desaturate(100);
	}
	/**
	* Spin takes a positive or negative amount within [-360, 360] indicating the change of hue.
	* Values outside of this range will be wrapped into this range.
	*/
	spin(amount) {
		const hsl = this.toHsl();
		const hue = (hsl.h + amount) % 360;
		hsl.h = hue < 0 ? 360 + hue : hue;
		return new TinyColor(hsl);
	}
	/**
	* Mix the current color a given amount with another color, from 0 to 100.
	* 0 means no mixing (return current color).
	*/
	mix(color, amount = 50) {
		const rgb1 = this.toRgb();
		const rgb2 = new TinyColor(color).toRgb();
		const p = amount / 100;
		const rgba = {
			r: (rgb2.r - rgb1.r) * p + rgb1.r,
			g: (rgb2.g - rgb1.g) * p + rgb1.g,
			b: (rgb2.b - rgb1.b) * p + rgb1.b,
			a: (rgb2.a - rgb1.a) * p + rgb1.a
		};
		return new TinyColor(rgba);
	}
	analogous(results = 6, slices = 30) {
		results = Math.ceil(results);
		const ret = [this];
		if (!Number.isSafeInteger(results) || results <= 1) return ret;
		const hsl = this.toHsl();
		const part = 360 / slices;
		for (hsl.h = (hsl.h - (part * results >> 1) + 720) % 360; --results;) {
			hsl.h = (hsl.h + part) % 360;
			ret.push(new TinyColor(hsl));
		}
		return ret;
	}
	/**
	* taken from https://github.com/infusion/jQuery-xcolor/blob/master/jquery.xcolor.js
	*/
	complement() {
		const hsl = this.toHsl();
		hsl.h = (hsl.h + 180) % 360;
		return new TinyColor(hsl);
	}
	monochromatic(results = 6) {
		results = Math.ceil(results);
		if (!Number.isSafeInteger(results) || results <= 0) return [];
		const hsv = this.toHsv();
		const { h } = hsv;
		const { s } = hsv;
		let { v } = hsv;
		const res = [];
		const modification = 1 / results;
		while (results--) {
			res.push(new TinyColor({
				h,
				s,
				v
			}));
			v = (v + modification) % 1;
		}
		return res;
	}
	splitcomplement() {
		const hsl = this.toHsl();
		const { h } = hsl;
		return [
			this,
			new TinyColor({
				h: (h + 72) % 360,
				s: hsl.s,
				l: hsl.l
			}),
			new TinyColor({
				h: (h + 216) % 360,
				s: hsl.s,
				l: hsl.l
			})
		];
	}
	/**
	* Compute how the color would appear on a background
	*/
	onBackground(background) {
		const fg = this.toRgb();
		const bg = new TinyColor(background).toRgb();
		const alpha = fg.a + bg.a * (1 - fg.a);
		return new TinyColor({
			r: (fg.r * fg.a + bg.r * bg.a * (1 - fg.a)) / alpha,
			g: (fg.g * fg.a + bg.g * bg.a * (1 - fg.a)) / alpha,
			b: (fg.b * fg.a + bg.b * bg.a * (1 - fg.a)) / alpha,
			a: alpha
		});
	}
	/**
	* Alias for `polyad(3)`
	*/
	triad() {
		return this.polyad(3);
	}
	/**
	* Alias for `polyad(4)`
	*/
	tetrad() {
		return this.polyad(4);
	}
	/**
	* Get polyad colors, like (for 1, 2, 3, 4, 5, 6, 7, 8, etc...)
	* monad, dyad, triad, tetrad, pentad, hexad, heptad, octad, etc...
	*/
	polyad(n) {
		const hsl = this.toHsl();
		const { h } = hsl;
		const result = [this];
		const increment = 360 / n;
		for (let i = 1; i < n; i++) result.push(new TinyColor({
			h: (h + i * increment) % 360,
			s: hsl.s,
			l: hsl.l
		}));
		return result;
	}
	/**
	* compare color vs current color
	*/
	equals(color) {
		const comparedColor = new TinyColor(color);
		/**
		* RGB and CMYK do not have the same color gamut, so a CMYK conversion will never be 100%.
		* This means we need to compare CMYK to CMYK to ensure accuracy of the equals function.
		*/
		if (this.format === "cmyk" || comparedColor.format === "cmyk") return this.toCmykString() === comparedColor.toCmykString();
		return this.toRgbString() === comparedColor.toRgbString();
	}
};
/** A channel from inputToRGB as the constructor stores it, which rounds values below 1 */
function constructorChannel(channel) {
	return channel < 1 ? Math.round(channel) : channel;
}
/** Cheap check before parsing input again, an `oklch()` string or an object with l, c and h */
function mightBeOklch(input) {
	if (typeof input === "string") return input.length >= 11 && /^\s*oklch/i.test(input);
	return typeof input === "object" && "l" in input && "c" in input && "h" in input;
}
// node_modules/element-plus/es/components/button/src/button-custom.mjs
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
			if (match) buttonColor = window.getComputedStyle(window.document.documentElement).getPropertyValue(match[1]);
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
			} else if (props.link || props.text) {
				const hoverColor = props.dark ? darken(color, 30) : color.tint(30).toString();
				styles = ns.cssVarBlock({
					"text-color": buttonColor,
					"hover-text-color": hoverColor,
					"active-text-color": activeBgColor
				});
				if (props.link) {
					styles[ns.cssVarBlockName("hover-link-text-color")] = hoverColor;
					styles[ns.cssVarBlockName("active-color")] = activeBgColor;
				}
				if (_disabled.value) {
					const disabledColor = props.dark ? darken(color, 50) : color.tint(50).toString();
					styles[ns.cssVarBlockName("disabled-bg-color")] = "transparent";
					styles[ns.cssVarBlockName("disabled-text-color")] = disabledColor;
					styles[ns.cssVarBlockName("disabled-border-color")] = "transparent";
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
// node_modules/element-plus/es/components/button/src/button2.mjs
var button_default = /*@__PURE__*/ defineComponent({
	name: "ElButton",
	__name: "button",
	props: buttonProps,
	emits: buttonEmits,
	setup(__props, { expose: __expose, emit: __emit }) {
		const props = __props;
		const emit = __emit;
		const buttonStyle = useButtonCustomStyle(props);
		const ns = useNamespace("button");
		const { _ref, _size, _type, _disabled, _props, _plain, _round, _text, _dashed, shouldAddSpace, handleClick } = useButton(props, emit);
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
			ns.is("dashed", _dashed.value),
			ns.is("link", props.link),
			ns.is("has-bg", props.bg)
		]);
		__expose({
			/** @description button html element */
			ref: _ref,
			/** @description button size */
			size: _size,
			/** @description button type */
			type: _type,
			/** @description button disabled */
			disabled: _disabled,
			/** @description whether adding space */
			shouldAddSpace
		});
		return (_ctx, _cache) => {
			return openBlock(), createBlock(resolveDynamicComponent(__props.tag), mergeProps({
				ref_key: "_ref",
				ref: _ref
			}, unref(_props), {
				class: buttonKls.value,
				style: unref(buttonStyle),
				onClick: unref(handleClick)
			}), {
				default: withCtx(() => [__props.loading ? (openBlock(), createElementBlock(Fragment, { key: 0 }, [_ctx.$slots.loading ? renderSlot(_ctx.$slots, "loading", { key: 0 }) : (openBlock(), createBlock(unref(ElIcon), {
					key: 1,
					class: normalizeClass(unref(ns).is("loading"))
				}, {
					default: withCtx(() => [(openBlock(), createBlock(resolveDynamicComponent(__props.loadingIcon)))]),
					_: 1
				}, 8, ["class"]))], 64)) : __props.icon || _ctx.$slots.icon ? (openBlock(), createBlock(unref(ElIcon), { key: 1 }, {
					default: withCtx(() => [__props.icon ? (openBlock(), createBlock(resolveDynamicComponent(__props.icon), { key: 0 })) : renderSlot(_ctx.$slots, "icon", { key: 1 })]),
					_: 3
				})) : createCommentVNode("v-if", true), _ctx.$slots.default ? (openBlock(), createElementBlock("span", {
					key: 2,
					class: normalizeClass({ [unref(ns).em("text", "expand")]: unref(shouldAddSpace) })
				}, [renderSlot(_ctx.$slots, "default")], 2)) : createCommentVNode("v-if", true)]),
				_: 3
			}, 16, [
				"class",
				"style",
				"onClick"
			]);
		};
	}
});
// node_modules/element-plus/es/components/button/src/button-group2.mjs
var button_group_default = /*@__PURE__*/ defineComponent({
	name: "ElButtonGroup",
	__name: "button-group",
	props: {
		/**
		* @description control the size of buttons in this button-group
		*/
		size: buttonProps.size,
		/**
		* @description control the type of buttons in this button-group
		*/
		type: buttonProps.type,
		/**
		* @description display direction
		*/
		direction: {
			type: definePropType(String),
			values: ["horizontal", "vertical"],
			default: "horizontal"
		}
	},
	setup(__props) {
		const props = __props;
		provide(buttonGroupContextKey, /* @__PURE__ */ reactive({
			size: /* @__PURE__ */ toRef(props, "size"),
			type: /* @__PURE__ */ toRef(props, "type")
		}));
		const ns = useNamespace("button");
		return (_ctx, _cache) => {
			return openBlock(), createElementBlock("div", { class: normalizeClass([unref(ns).b("group"), unref(ns).bm("group", props.direction)]) }, [renderSlot(_ctx.$slots, "default")], 2);
		};
	}
});
// node_modules/element-plus/es/components/button/index.mjs
var ElButton = withInstall(button_default, { ButtonGroup: button_group_default });
withNoopInstall(button_group_default);
// \0plugin-vue:export-helper
var _plugin_vue_export_helper_default = (sfc, props) => {
	const target = sfc.__vccOpts || sfc;
	for (const [key, val] of props) target[key] = val;
	return target;
};
// src/Jopens.vue
var _hoisted_1$1 = {
	key: 0,
	class: "panel ingest-panel jo-status"
};
var _hoisted_2$1 = { class: "panel-heading status-heading" };
var _hoisted_3$1 = { class: "config-path" };
var _hoisted_4$1 = {
	key: 0,
	class: "status-stale",
	role: "status"
};
var _hoisted_5$1 = {
	key: 1,
	class: "failure",
	role: "alert"
};
var _hoisted_6$1 = {
	key: 2,
	class: "modes"
};
var _hoisted_7$1 = { class: "feed-stats" };
var _hoisted_8$1 = ["title"];
var _hoisted_9$1 = { class: "chart-heading" };
var _hoisted_10$1 = { key: 0 };
var _hoisted_11$1 = ["aria-label"];
var _hoisted_12$1 = ["title"];
var _hoisted_13$1 = { key: 0 };
var _hoisted_14$1 = {
	key: 0,
	class: "chart-foot"
};
var _hoisted_15$1 = { class: "feed-info" };
var _hoisted_16$1 = {
	key: 1,
	class: "failure",
	role: "alert"
};
var _hoisted_17$1 = { class: "cache-health queue" };
var _hoisted_18$1 = { class: "cache-health-heading" };
var _hoisted_19$1 = { class: "queue-charts" };
var _hoisted_20$1 = ["title"];
var _hoisted_21$1 = { key: 0 };
var _hoisted_22$1 = { class: "cache-health repair" };
var _hoisted_23$1 = { class: "cache-health-heading" };
var _hoisted_24$1 = { class: "cache-metrics" };
var _hoisted_25$1 = { class: "hour-line" };
var _hoisted_26$1 = { key: 0 };
var _hoisted_27$1 = {
	key: 1,
	class: "failure"
};
var _hoisted_28$1 = { class: "cache-health integrity" };
var _hoisted_29$1 = { class: "cache-health-heading" };
var _hoisted_30$1 = { key: 0 };
var _hoisted_31$1 = { class: "cache-metrics hour-grid" };
var _hoisted_32$1 = { key: 0 };
var _hoisted_33$1 = {
	key: 0,
	class: "failure"
};
var _hoisted_34$1 = {
	class: "hour-bar",
	"aria-hidden": "true"
};
var _hoisted_35$1 = ["title"];
var _hoisted_36$1 = { class: "hour-line" };
var _hoisted_37$1 = { key: 0 };
var _hoisted_38$1 = { key: 2 };
var _hoisted_39$1 = {
	key: 3,
	class: "failure"
};
var _hoisted_40$1 = { class: "cache-health manual-state" };
var _hoisted_41$1 = { class: "cache-health-heading" };
var _hoisted_42$1 = { class: "cache-metrics" };
var _hoisted_43$1 = ["value", "max"];
var _hoisted_44$1 = { key: 1 };
var _hoisted_45$1 = { key: 2 };
var _hoisted_46$1 = {
	key: 3,
	class: "panel-empty"
};
var _hoisted_47$1 = {
	key: 1,
	class: "panel table-panel jo-stations"
};
var _hoisted_48$1 = { class: "panel-heading" };
var _hoisted_49$1 = {
	key: 0,
	class: "badge good",
	title: "同一台网下，任一实时通道在线即计为一台"
};
var _hoisted_50$1 = {
	key: 0,
	class: "online-window",
	role: "status"
};
var _hoisted_51$1 = {
	key: 1,
	class: "failure",
	role: "alert"
};
var _hoisted_52$1 = {
	key: 2,
	class: "failure",
	role: "alert"
};
var _hoisted_53$1 = {
	key: 3,
	class: "table-scroll"
};
var _hoisted_54$1 = { "aria-label": "JOPENS 实时通道" };
var _hoisted_55$1 = ["title"];
var _hoisted_56$1 = {
	"data-label": "项目",
	class: "station-project"
};
var _hoisted_57$1 = { class: "connection" };
var _hoisted_58$1 = { "data-label": "位置码" };
var _hoisted_59$1 = { "data-label": "分量" };
var _hoisted_60$1 = { "data-label": "采样率" };
var _hoisted_61$1 = { "data-label": "采集模式" };
var _hoisted_62$1 = {
	key: 0,
	class: "supplement"
};
var _hoisted_63$1 = {
	class: "file-count",
	"data-label": "SAC 文件数"
};
var _hoisted_64$1 = {
	class: "timestamp",
	"data-label": "最新波形时间"
};
var _hoisted_65$1 = {
	class: "timestamp",
	"data-label": "最新数据时间"
};
var _hoisted_66$1 = { key: 0 };
var _hoisted_67$1 = {
	colspan: "11",
	class: "empty"
};
var _hoisted_68$1 = {
	key: 2,
	class: "interactive-form jo"
};
var _hoisted_69$1 = { class: "server panel" };
var _hoisted_70$1 = {
	key: 0,
	class: "draft"
};
var _hoisted_71$1 = ["disabled"];
var _hoisted_72$1 = { class: "server-buttons" };
var _hoisted_73$1 = {
	key: 0,
	class: "settings-note"
};
var _hoisted_74$1 = {
	key: 1,
	class: "failure",
	role: "alert"
};
var _hoisted_75$1 = {
	key: 2,
	class: "success-note",
	role: "status"
};
var _hoisted_76$1 = {
	key: 3,
	class: "settings-note"
};
var _hoisted_77$1 = { key: 0 };
var _hoisted_78$1 = { class: "panel mode-panel" };
var _hoisted_79$1 = { "aria-label": "JOPENS 采集方式" };
var _hoisted_80$1 = ["aria-pressed", "onClick"];
var _hoisted_81$1 = ["disabled"];
var _hoisted_82$1 = {
	key: 0,
	class: "mode-options"
};
var _hoisted_83$1 = { class: "mode-description" };
var _hoisted_84$1 = {
	key: 0,
	class: "toggle"
};
var _hoisted_85$1 = {
	key: 1,
	class: "toggle"
};
var _hoisted_86$1 = {
	key: 2,
	class: "settings-note"
};
var _hoisted_87$1 = {
	key: 3,
	class: "settings-note"
};
var _hoisted_88$1 = {
	key: 0,
	class: "mode-description"
};
var _hoisted_89$1 = { class: "toggle" };
var _hoisted_90$1 = { class: "settings-note" };
var _hoisted_91$1 = {
	key: 1,
	class: "mode-description"
};
var _hoisted_92$1 = { class: "toggle" };
var _hoisted_93$1 = {
	key: 2,
	class: "wide repair-options"
};
var _hoisted_94$1 = { class: "toggle" };
var _hoisted_95$1 = { class: "schedule-fields" };
var _hoisted_96$1 = { class: "schedule-fields" };
var _hoisted_97$1 = ["value"];
var _hoisted_98$1 = [
	"onUpdate:modelValue",
	"min",
	"max"
];
var _hoisted_99$1 = { class: "row" };
var _hoisted_100$1 = { class: "toggle" };
var _hoisted_101$1 = { class: "toggle" };
var _hoisted_102$1 = { class: "toggle" };
var _hoisted_103$1 = {
	key: 3,
	class: "subscription"
};
var _hoisted_104$1 = { class: "components" };
var _hoisted_105$1 = {
	key: 4,
	class: "schedule-fields wide timing"
};
var _hoisted_106$1 = {
	key: 5,
	class: "overlap wide"
};
var _hoisted_107$1 = {
	key: 1,
	class: "history-grid"
};
var _hoisted_108$1 = { class: "range-box" };
var _hoisted_109$1 = { class: "hour-pick" };
var _hoisted_110$1 = {
	class: "quick-ranges",
	role: "group",
	"aria-label": "快速选择补采时间"
};
var _hoisted_111$1 = ["aria-pressed", "onClick"];
var _hoisted_112$1 = { class: "date-pair" };
var _hoisted_113$1 = { class: "settings-note" };
var _hoisted_114$1 = { class: "task-box" };
var _hoisted_115$1 = {
	key: 0,
	class: "settings-note"
};
var _hoisted_116$1 = ["value", "max"];
var _hoisted_117$1 = {
	key: 1,
	class: "task-detail"
};
var _hoisted_118$1 = {
	key: 2,
	class: "settings-note"
};
var _hoisted_119$1 = {
	key: 3,
	class: "task-error"
};
var _hoisted_120$1 = { class: "channel-title" };
var _hoisted_121$1 = { key: 0 };
var _hoisted_122$1 = { class: "row channel-tools" };
var _hoisted_123$1 = { class: "check" };
var _hoisted_124$1 = {
	key: 2,
	class: "channels"
};
var _hoisted_125$1 = ["value"];
var _hoisted_126$1 = { key: 0 };
var _hoisted_127$1 = {
	key: 3,
	class: "settings-note"
};
var Jopens_default = /*#__PURE__*/ _plugin_vue_export_helper_default({
	__name: "Jopens",
	props: {
		api: {
			type: Function,
			required: true
		},
		view: {
			type: String,
			default: "status"
		},
		projectsForStation: Function,
		review: Object
	},
	emits: [
		"dirty",
		"review",
		"reviewed",
		"preview",
		"online"
	],
	setup(__props, { expose: __expose, emit: __emit }) {
		const props = __props;
		const emit = __emit;
		const config = /* @__PURE__ */ ref(null);
		const error = /* @__PURE__ */ ref("");
		const search = /* @__PURE__ */ ref("");
		const controller = new AbortController();
		const read = async (path, signal = controller.signal) => (await props.api("jopens" + path, { signal })).json();
		const lastStatusUpdate = /* @__PURE__ */ ref("");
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
					const signal = statusSignal(controller.signal);
					const snapshot = await read("/status", signal);
					signal.throwIfAborted();
					if (!snapshot?.auto || !snapshot.manual || !snapshot.integrity || !Array.isArray(snapshot.history) || !Number.isFinite(snapshot.window_end_minute) || !Number.isFinite(snapshot.round_window_end)) throw new Error("运行状态数据不完整");
					data.value = snapshot;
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
				if (history.value.running || isHistory.value) load();
			}, 3e3);
		});
		onDeactivated(() => clearInterval(timer));
		onBeforeUnmount(() => {
			controller.abort();
			clearTimeout(timer);
		});
		const data = /* @__PURE__ */ ref(null);
		const hour = computed(() => data.value?.hour);
		const localStamp = (seconds) => (/* @__PURE__ */ new Date((seconds + 28800) * 1e3)).toISOString().slice(0, 19);
		const hourTitle = computed(() => hour.value ? localStamp(hour.value.start).slice(5, 16).replace("T", " ") + " – " + clock(hour.value.start + 3600) : "");
		const hourSummary = computed(() => {
			const h = hour.value;
			const result = h?.selected && !data.value.hour_error ? h : null;
			return [
				[
					"complete",
					"完整",
					result?.complete
				],
				[
					"partial",
					"缺测",
					result?.partial.length
				],
				[
					"pending-file",
					"待核验",
					result?.pending
				],
				[
					"unknown",
					"无记录",
					result?.absent.length
				]
			];
		});
		const auto = computed(() => data.value?.auto);
		const integrity = computed(() => data.value?.integrity);
		const repairLabels = [
			["pending", "待核查"],
			["retrying", "待重试"],
			["unresolved", "未修复"],
			["fixed", "已修复"]
		];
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
			const rows = data.value.history.filter((r) => r.live.enabled && r.minute > currentMinute.value - 3600).map((r) => ({
				minute: r.minute,
				...r.live
			}));
			if (live.value?.enabled || data.value.enabled) rows.push({
				minute: currentMinute.value,
				...live.value
			});
			return rows;
		});
		const rounds = computed(() => data.value?.rounds ?? []);
		const lastRound = computed(() => rounds.value.at(-1));
		const duration = (seconds) => seconds && seconds % 60 === 0 ? seconds / 60 + " 分钟" : seconds + " 秒";
		const countLabels = [
			["samples", "接收"],
			["added", "新增"],
			["duplicates", "重复"]
		];
		const legend = {
			good: "有收数",
			warning: "重连或重试",
			danger: "解码或写入失败",
			idle: "无收数",
			missing: "无统计"
		};
		function countTip(row) {
			return countLabels.map(([key, label]) => label + " " + formatCount(row[key])).join(" · ");
		}
		const queueCharts = [
			{
				id: "depth",
				title: "积压峰值",
				unit: "包",
				lines: [[
					"queue_peak",
					"积压峰值",
					"var(--accent)"
				]]
			},
			{
				id: "wait",
				title: "入队 / 等锁",
				unit: "ms",
				lines: [[
					"wait_max_ms",
					"入队",
					"var(--accent)"
				], [
					"lock_wait_max_ms",
					"等锁",
					"#d98924"
				]]
			},
			{
				id: "write",
				title: "最长写入",
				unit: "ms",
				lines: [[
					"write_max_ms",
					"写入",
					"#119887"
				]]
			},
			{
				id: "adjust",
				title: "时间校正",
				unit: "包",
				lines: [[
					"adjusted",
					"校正",
					"#6281da"
				]]
			}
		].map((chart) => ({
			...chart,
			format: (value) => formatCount(value) + " " + chart.unit,
			empty: "暂无统计"
		}));
		const liveTimeline = computed(() => minuteTimeline(liveRows.value, currentMinute.value));
		const liveTrend = computed(() => {
			const peak = Math.max(0, ...liveRows.value.map((r) => r.samples || 0));
			const bars = liveTimeline.value.map(({ minute, sample: row }) => {
				const tone = !row ? "missing" : row.failed || row.decode_errors ? "danger" : row.reconnects || row.write_retries ? "warning" : row.samples ? "good" : "idle";
				return {
					minute,
					tone,
					height: row ? barHeight(row.samples, peak, tone) : "100%",
					tip: clock(minute) + " · " + (row ? countTip(row) + " · 重连 " + formatCount(row.reconnects) + " · 写入失败 " + formatCount(row.failed) + " · 写入重试 " + formatCount(row.write_retries ?? 0) + " · 解码失败 " + formatCount(row.decode_errors ?? 0) + (row.last_decode_error ? " · " + row.last_decode_error : "") : "无统计")
				};
			});
			return {
				bars: liveRows.value.length ? bars : [],
				peak
			};
		});
		const roundTrend = computed(() => {
			const peak = Math.max(0, ...rounds.value.map((r) => r.samples));
			const end = data.value.round_window_end;
			const width = Math.min(5, data.value.interval / 3600 * 69);
			return {
				bars: rounds.value.map((row) => ({
					left: Math.max(0, Math.min(100 - width, (row.end - end + 3600) / 36 - width / 2)) + "%",
					width: width + "%",
					height: barHeight(row.samples, peak),
					tone: row.failed ? "danger" : row.samples ? "good" : "idle",
					tip: clock(row.start, true) + " – " + clock(row.end, true) + " · " + countTip(row) + " · 失败或缺测 " + formatCount(row.failed)
				})),
				peak,
				end
			};
		});
		const feeds = computed(() => {
			const s = data.value, a = auto.value, r = lastRound.value;
			return [{
				key: "live",
				title: "实时采集",
				icon: data_line_default,
				protocol: "SSS",
				state: phase.value,
				tone: s.error ? "offline" : !s.enabled ? "neutral" : !s.online || s.online < s.selected ? "warning" : "good",
				metrics: [
					["在线 / 已选", s.online + " / " + s.selected],
					["速率（点/秒）", formatCount(s.connected ? s.speed : 0)],
					["订阅方式", s.connected ? s.wide ? "全站订阅" : s.compact ? "正则订阅" : "按台站订阅" : "未连接"]
				],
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
					["重连 / 写入失败", formatCount(live.value?.reconnects) + " / " + formatCount(live.value?.failed) + " 次"],
					["解码失败 / 写入重试", formatCount(live.value?.decode_errors ?? 0) + " / " + formatCount(live.value?.write_retries ?? 0) + " 次"]
				]
			}, {
				key: "scheduled",
				title: "定时采集",
				icon: clock_default,
				protocol: "AWS",
				state: scheduled.value,
				tone: a.error ? "offline" : a.running ? "good" : "neutral",
				metrics: [
					["已选通道", formatCount(s.scheduled_count)],
					["采集周期", duration(s.interval)],
					["采集延迟", duration(s.delay)]
				],
				period: "上一轮",
				range: r ? clock(r.start, true) + " – " + clock(r.end, true) : a.running ? "等待首轮完成" : "暂无记录",
				counts: r,
				trend: roundTrend.value,
				empty: a.running ? "等待首轮采集完成" : "定时采集已关闭",
				legend: {
					good: "有收数",
					danger: "失败或缺测",
					idle: "无收数"
				},
				axis: clock(s.round_window_end - 3600) + " – " + clock(s.round_window_end),
				info: [
					["最新波形", stationTime(a.last_write)],
					a.current ? ["正在采集", a.current] : ["下次执行", a.running && a.next || "—"],
					["跳过 / 失败或缺测", r ? formatCount(r.skipped) + " / " + formatCount(r.failed) + " 次" : "—"],
					["与实时采集重叠", formatCount(s.shared) + " 个通道" + (a.running && s.shared ? "，仅补缺测点" : "")]
				]
			}];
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
		const selectedChannels = /* @__PURE__ */ ref(/* @__PURE__ */ new Set());
		const selectingOffline = /* @__PURE__ */ ref(false);
		const confirmingRemoval = /* @__PURE__ */ ref(false);
		const deletingChannels = /* @__PURE__ */ ref(false);
		const removalError = /* @__PURE__ */ ref("");
		let removalRevision = 0;
		function clearChannels() {
			selectedChannels.value.clear();
			selectingOffline.value = false;
			confirmingRemoval.value = false;
			removalError.value = "";
		}
		async function removeChannels() {
			if (deletingChannels.value || !confirmingRemoval.value || !selectingOffline.value) return;
			const channels = chosen.value.map((row) => row.id);
			const address = config.value.address;
			deletingChannels.value = true;
			try {
				await props.api("jopens/stations/remove", {
					method: "PUT",
					signal: controller.signal,
					headers: { "Content-Type": "application/json" },
					body: JSON.stringify({
						address,
						channels
					})
				});
				if (address !== config.value.address) return;
				removalRevision++;
				for (const id of channels) if (stats.value[id] && !stats.value[id].online) stats.value[id].removed = true;
				clearChannels();
			} catch (e) {
				removalError.value = errorText(e, "删除通道失败，请重试。");
			} finally {
				confirmingRemoval.value = false;
				deletingChannels.value = false;
			}
		}
		const loading = /* @__PURE__ */ ref(false);
		const menuError = /* @__PURE__ */ ref("");
		let nextMenuRefresh = 0;
		let menuRequest;
		async function reloadMenu(address) {
			const request = new AbortController();
			menuRequest = request;
			loading.value = true;
			nextMenuRefresh = Date.now() + 6e4;
			try {
				const ids = await (await props.api("jopens/menu", {
					signal: AbortSignal.any([controller.signal, request.signal]),
					method: "PUT",
					headers: { "Content-Type": "application/json" },
					body: JSON.stringify({ address })
				})).json();
				if (request.signal.aborted) return;
				menu.value = ids;
				menuError.value = "";
			} catch (e) {
				if (!request.signal.aborted) menuError.value = errorText(e, "通道目录更新失败，暂用已有信息。");
			} finally {
				if (menuRequest === request) {
					loading.value = false;
					menuRequest = null;
				}
			}
		}
		async function loadStations() {
			const revision = removalRevision;
			const signal = statusSignal(controller.signal);
			const [settings, channels] = await Promise.all([read("", signal), read("/stations", signal)]);
			signal.throwIfAborted();
			if (revision !== removalRevision) return;
			const changed = settings.config.address !== config.value?.address;
			config.value = settings.config;
			stats.value = channels;
			if (changed) {
				menuRequest?.abort();
				menuRequest = null;
				loading.value = false;
				nextMenuRefresh = 0;
				menu.value = [];
				menuError.value = "";
				clearChannels();
			}
			const online = new Set(Object.keys(channels).filter((id) => config.value.realtime && channels[id].live && channels[id].online));
			for (const id of selectedChannels.value) if (!config.value.realtime || !channels[id]?.live || channels[id].removed || online.has(id) === selectingOffline.value) {
				selectedChannels.value.delete(id);
				confirmingRemoval.value = false;
			}
			emit("online", changed ? /* @__PURE__ */ new Set() : online);
			if (config.value.address && !menuRequest && Date.now() >= nextMenuRefresh) reloadMenu(config.value.address);
		}
		const visibleIDs = computed(() => {
			const ids = new Set(menu.value);
			for (const [id, channel] of Object.entries(stats.value)) if (channel.removed && !channel.online) ids.delete(id);
			else if (!menu.value.length || channel.online || channel.backfill) ids.add(id);
			return [...ids].sort();
		});
		const rows = computed(() => visibleIDs.value.map((id) => {
			const [network, station, location, channel] = id.split(".");
			const { live, scheduled, online, backfill } = stats.value[id] || {};
			const enabled = !!live && config.value.realtime;
			const timed = !!scheduled && config.value.enabled;
			const mode = enabled ? timed ? "实时 + 定时" : "实时采集" : timed ? "定时采集" : "";
			return {
				id,
				jopens: id,
				station: network + "." + station,
				stationCode: station,
				location,
				channel,
				live,
				rate: live?.rate || scheduled?.rate,
				mode: mode || (backfill ? "" : live || scheduled ? "已关闭" : "未选择"),
				supplement: backfill === "manual" ? "手动补采中" : backfill === "automatic" ? "自动补采中" : "",
				status: enabled ? online ? "online" : "offline" : null
			};
		}));
		const stationCountAll = computed(() => new Set(rows.value.map((row) => row.station)).size);
		const onlineStationCount = computed(() => new Set(rows.value.filter((row) => row.status === "online").map((row) => row.station)).size);
		const chosen = computed(() => rows.value.filter((row) => selectedChannels.value.has(row.id)));
		const { search: stationSearch, filter, page, pageSize, filtered, pages, shown } = useStationList(computed(() => chosen.value.length ? [...chosen.value, ...rows.value.filter((row) => !selectedChannels.value.has(row.id))] : rows.value), (row) => row.id);
		watch([stationSearch, filter], () => {
			if (selectingOffline.value && !deletingChannels.value) clearChannels();
		});
		function toggleChannel({ id, status }) {
			if (deletingChannels.value || !status) return;
			if (selectingOffline.value !== (status === "offline")) clearChannels();
			confirmingRemoval.value = false;
			selectingOffline.value = status === "offline";
			if (selectedChannels.value.has(id)) selectedChannels.value.delete(id);
			else {
				selectedChannels.value.add(id);
				page.value = 1;
			}
		}
		const modes = [
			[
				"live",
				"实时采集",
				data_line_default
			],
			[
				"scheduled",
				"定时采集",
				clock_default
			],
			[
				"history",
				"手动补采",
				download_default
			]
		];
		const repairFields = [
			[
				"grace",
				"迟到等待",
				0,
				3600,
				"秒"
			],
			[
				"attempts",
				"每阶段尝试上限",
				1,
				10,
				"次"
			],
			[
				"workers",
				"并发任务",
				1,
				4,
				"个"
			],
			[
				"lookback",
				"断点追溯范围",
				1,
				168,
				"小时"
			]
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
			emit("dirty", value);
			if (value) message.value = "";
		});
		const history = /* @__PURE__ */ ref({});
		const manual = /* @__PURE__ */ ref([]);
		const channels = /* @__PURE__ */ ref([]);
		const onlySelected = /* @__PURE__ */ ref(false);
		const begin = /* @__PURE__ */ ref("");
		const end = /* @__PURE__ */ ref("");
		const quickRanges = [
			[1, "1 天"],
			[3, "3 天"],
			[7, "7 天"],
			[15, "15 天"],
			["month", "1 个月"]
		];
		const quickRange = /* @__PURE__ */ ref(null);
		const untilNow = /* @__PURE__ */ ref(false);
		function chooseRange(range) {
			if (!range) return;
			quickRange.value = range;
			const finish = new Date(Date.now() + 288e5);
			if (!untilNow.value) finish.setUTCHours(0, 0, 0, 0);
			const start = new Date(finish);
			if (range === "month") {
				start.setUTCDate(0);
				start.setUTCDate(Math.min(finish.getUTCDate(), start.getUTCDate()));
			} else start.setUTCDate(start.getUTCDate() - range);
			begin.value = start.toISOString().slice(0, 19);
			end.value = finish.toISOString().slice(0, 19);
		}
		const busy = /* @__PURE__ */ ref("");
		const message = /* @__PURE__ */ ref("");
		const isLive = computed(() => mode.value === "live");
		const isHistory = computed(() => mode.value === "history");
		const taskLabel = computed(() => {
			const task = history.value;
			if (task.running) return "补采中";
			if (task.resumable) return "已暂停";
			return task.last || task.failed ? "已结束" : "未开始";
		});
		const taskDetail = computed(() => {
			const [id, ...time] = (history.value.current || history.value.last || "").split(" ");
			return {
				id,
				time: time.join(" ")
			};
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
		function prepareReview(h) {
			if (!h?.partial?.length) {
				error.value = "上小时没有缺测通道";
				return;
			}
			if (dirty.value) {
				error.value = "请先保存当前设置，再选择上小时的通道";
				return;
			}
			changeMode("history");
			quickRange.value = null;
			begin.value = localStamp(h.start);
			end.value = localStamp(h.start + 3600);
			manual.value = [...h.partial];
			onlySelected.value = true;
			message.value = "已选上小时缺测的 " + manual.value.length + " 个通道，请核对后开始补采";
		}
		if (props.view === "settings") watch([
			() => props.review,
			config,
			busy
		], ([review, c, working]) => {
			if (!review || !c || working) return;
			emit("reviewed");
			prepareReview(review);
		}, { flush: "post" });
		const visible = computed(() => {
			const term = search.value.trim().toUpperCase();
			return (onlySelected.value ? selected.value : channels.value).filter((id) => id.includes(term));
		});
		const stationCount = computed(() => new Set(selected.value.map((id) => id.split(".").slice(0, 2).join("."))).size);
		const components = computed(() => [...new Set(selected.value.map((id) => id.split(".")[3]))].sort());
		const passwordStored = computed(() => saved.value.password_set && config.value.address === saved.value.config.address && config.value.username === saved.value.config.username);
		const request = async (path = "", data, method = "PUT") => {
			const options = data ? {
				method,
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify(data)
			} : {};
			return (await props.api("jopens" + path, {
				...options,
				signal: controller.signal
			})).json();
		};
		let refreshing = false;
		async function load() {
			if (refreshing || busy.value) return;
			refreshing = true;
			try {
				const result = await request();
				if (busy.value || controller.signal.aborted) return;
				history.value = result.history;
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
			const count = (/* @__PURE__ */ new Set([
				...cfg.channels,
				...cfg.scheduled_channels,
				...manual.value
			])).size;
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
					await request("/login", {
						address: cfg.address,
						username: cfg.username,
						password: cfg.password
					});
					message.value = "SSS 登录成功";
				} else if (kind === "menu") {
					const ids = await request("/menu", { address: cfg.address });
					message.value = "已同步 " + ids.length + " 个通道";
					channels.value = [.../* @__PURE__ */ new Set([
						...ids,
						...cfg.channels,
						...cfg.scheduled_channels,
						...manual.value
					])];
				} else if (kind === "save") {
					const result = await request("", cfg);
					config.value = structuredClone(result.config);
					saved.value = result;
					message.value = "JOPENS 设置已生效";
				} else if (kind === "resume") history.value = (await request("/history/resume", {}, "POST")).history;
				else if (kind === "discard") history.value = (await request("/history/checkpoint", {}, "DELETE")).history;
				else if (kind === "start") {
					const options = {
						address: cfg.address,
						channels: manual.value
					};
					history.value = (await request("/history", {
						config: options,
						begin: dateTime(begin.value),
						end: dateTime(end.value)
					})).history;
				} else history.value = (await request("/history", {}, "DELETE")).history;
			} catch (e) {
				error.value = errorText(e, {
					save: "保存连接设置失败，请检查配置后重试。",
					login: "登录失败，请检查服务器地址、用户名和密码。",
					menu: "同步通道失败，请检查服务器地址和连接状态。"
				}[kind] || "补采操作失败，请稍后重试。");
			} finally {
				busy.value = "";
			}
		}
		return (_ctx, _cache) => {
			return __props.view === "status" ? (openBlock(), createElementBlock("section", _hoisted_1$1, [
				createBaseVNode("div", _hoisted_2$1, [createBaseVNode("h2", null, [_cache[43] || (_cache[43] = createTextVNode("JOPENS 运行状态 ", -1)), createBaseVNode("span", _hoisted_3$1, "每 " + toDisplayString(unref(3)) + " 秒更新 · 近 60 分钟", 1)])]),
				error.value && data.value ? (openBlock(), createElementBlock("p", _hoisted_4$1, toDisplayString(error.value) + " 显示上次更新的数据（北京时间 " + toDisplayString(lastStatusUpdate.value) + "），正在重试。 ", 1)) : error.value ? (openBlock(), createElementBlock("p", _hoisted_5$1, toDisplayString(error.value), 1)) : createCommentVNode("", true),
				data.value ? (openBlock(), createElementBlock("div", _hoisted_6$1, [
					(openBlock(true), createElementBlock(Fragment, null, renderList(feeds.value, (feed) => {
						return openBlock(), createElementBlock("article", {
							key: feed.key,
							class: normalizeClass(["feed", feed.key])
						}, [
							createBaseVNode("header", null, [
								(openBlock(), createBlock(resolveDynamicComponent(feed.icon))),
								createBaseVNode("h3", null, [createTextVNode(toDisplayString(feed.title) + " ", 1), createBaseVNode("small", null, toDisplayString(feed.protocol), 1)]),
								createBaseVNode("span", {
									class: normalizeClass(["badge", feed.tone]),
									role: "status"
								}, toDisplayString(feed.state), 3)
							]),
							createBaseVNode("dl", _hoisted_7$1, [(openBlock(true), createElementBlock(Fragment, null, renderList(feed.metrics, ([label, value]) => {
								return openBlock(), createElementBlock("div", { key: label }, [createBaseVNode("dt", null, toDisplayString(label), 1), createBaseVNode("dd", null, toDisplayString(value), 1)]);
							}), 128)), (openBlock(), createElementBlock(Fragment, null, renderList(countLabels, ([key, label]) => {
								return createBaseVNode("div", {
									key,
									title: feed.range
								}, [createBaseVNode("dt", null, toDisplayString(feed.period) + toDisplayString(label) + "（点）", 1), createBaseVNode("dd", null, toDisplayString(unref(formatCount)(feed.counts?.[key])), 1)], 8, _hoisted_8$1);
							}), 64))]),
							createBaseVNode("div", _hoisted_9$1, [createBaseVNode("strong", null, toDisplayString(feed.key === "live" ? "每分钟" : "每轮") + "接收点数", 1), feed.trend.bars.length ? (openBlock(), createElementBlock("small", _hoisted_10$1, "峰值 " + toDisplayString(unref(formatCount)(feed.trend.peak)) + " 点", 1)) : createCommentVNode("", true)]),
							createBaseVNode("div", {
								class: normalizeClass(["ingest-chart", { empty: !feed.trend.bars.length }]),
								role: "img",
								"aria-label": feed.title + "近 60 分钟接收点数"
							}, [(openBlock(true), createElementBlock(Fragment, null, renderList(feed.trend.bars, (bar, i) => {
								return openBlock(), createElementBlock("span", {
									key: i,
									class: normalizeClass(bar.tone),
									style: normalizeStyle({
										height: bar.height,
										left: bar.left,
										width: bar.width
									}),
									title: bar.tip
								}, null, 14, _hoisted_12$1);
							}), 128)), !feed.trend.bars.length ? (openBlock(), createElementBlock("small", _hoisted_13$1, toDisplayString(feed.empty), 1)) : createCommentVNode("", true)], 10, _hoisted_11$1),
							feed.trend.bars.length ? (openBlock(), createElementBlock("div", _hoisted_14$1, [createVNode(unref(IngestLegend), { labels: feed.legend }, null, 8, ["labels"]), createBaseVNode("small", null, toDisplayString(feed.axis), 1)])) : createCommentVNode("", true),
							createBaseVNode("dl", _hoisted_15$1, [(openBlock(true), createElementBlock(Fragment, null, renderList(feed.info, ([label, value]) => {
								return openBlock(), createElementBlock("div", { key: label }, [createBaseVNode("dt", null, toDisplayString(label), 1), createBaseVNode("dd", null, toDisplayString(value), 1)]);
							}), 128))]),
							feed.key === "live" && data.value.error ? (openBlock(), createElementBlock("p", _hoisted_16$1, toDisplayString(data.value.error), 1)) : createCommentVNode("", true)
						], 2);
					}), 128)),
					createBaseVNode("section", _hoisted_17$1, [
						createBaseVNode("div", _hoisted_18$1, [
							createBaseVNode("h3", null, [createVNode(unref(connection_default)), _cache[44] || (_cache[44] = createTextVNode("实时接收队列", -1))]),
							createBaseVNode("small", null, "积压 " + toDisplayString(unref(formatCount)(data.value.queue_depth)) + " / " + toDisplayString(unref(formatCount)(data.value.queue_capacity)) + " 包", 1),
							createBaseVNode("small", null, "内存待写 " + toDisplayString(((data.value.pending_bytes || 0) / 1048576).toFixed(2)) + " / " + toDisplayString(data.value.buffer_limit / 1048576) + " MiB", 1)
						]),
						createBaseVNode("div", _hoisted_19$1, [(openBlock(true), createElementBlock(Fragment, null, renderList(unref(queueCharts), (chart) => {
							return openBlock(), createElementBlock("section", {
								class: "mini-metric",
								key: chart.id
							}, [
								createBaseVNode("h4", null, toDisplayString(chart.title) + "（" + toDisplayString(chart.unit) + "）", 1),
								createBaseVNode("strong", null, [(openBlock(true), createElementBlock(Fragment, null, renderList(chart.lines, ([key, label, color]) => {
									return openBlock(), createElementBlock("span", { key }, [createBaseVNode("i", {
										style: normalizeStyle({ background: color }),
										title: label
									}, null, 12, _hoisted_20$1), createTextVNode(toDisplayString(unref(formatCount)(live.value?.[key])), 1)]);
								}), 128))]),
								liveRows.value.length ? (openBlock(), createBlock(unref(MetricTrend), {
									key: 0,
									metric: chart,
									rows: liveTimeline.value
								}, null, 8, ["metric", "rows"])) : createCommentVNode("", true)
							]);
						}), 128))]),
						!liveRows.value.length ? (openBlock(), createElementBlock("p", _hoisted_21$1, [..._cache[45] || (_cache[45] = [createBaseVNode("small", null, "近 60 分钟暂无队列统计", -1)])])) : createCommentVNode("", true)
					]),
					createBaseVNode("section", _hoisted_22$1, [
						createBaseVNode("div", _hoisted_23$1, [createBaseVNode("h3", null, [createVNode(unref(tools_default)), _cache[46] || (_cache[46] = createTextVNode("自动修复", -1))]), createBaseVNode("span", { class: normalizeClass(["badge", {
							offline: integrity.value.unresolved,
							warn: integrity.value.current || integrity.value.retrying
						}]) }, toDisplayString(!integrity.value.running ? "等待实时采集" : !integrity.value.enabled ? "已暂停" : integrity.value.current ? "处理中" : integrity.value.unresolved ? "存在未修复时段" : "监测中"), 3)]),
						createBaseVNode("dl", _hoisted_24$1, [(openBlock(), createElementBlock(Fragment, null, renderList(repairLabels, ([key, label]) => {
							return createBaseVNode("div", { key }, [createBaseVNode("dt", null, toDisplayString(label), 1), createBaseVNode("dd", { class: normalizeClass({ unresolved: key === "unresolved" && integrity.value[key] }) }, toDisplayString(integrity.value.running ? unref(formatCount)(integrity.value[key]) : "—"), 3)]);
						}), 64))]),
						createBaseVNode("div", _hoisted_25$1, [createBaseVNode("span", null, [
							_cache[47] || (_cache[47] = createTextVNode("本次监测补回 ", -1)),
							createBaseVNode("b", null, toDisplayString(integrity.value.running ? unref(formatCount)(integrity.value.added) : "—"), 1),
							_cache[48] || (_cache[48] = createTextVNode(" 点", -1))
						]), _cache[49] || (_cache[49] = createBaseVNode("small", { title: "实时写入优先，迟到数据写入后只补剩余缺点。" }, "按通道和 5 分钟时段统计", -1))]),
						integrity.value.current ? (openBlock(), createElementBlock("p", _hoisted_26$1, "正在处理 " + toDisplayString(integrity.value.current), 1)) : createCommentVNode("", true),
						integrity.value.error ? (openBlock(), createElementBlock("p", _hoisted_27$1, toDisplayString(integrity.value.error), 1)) : createCommentVNode("", true)
					]),
					createBaseVNode("section", _hoisted_28$1, [
						createBaseVNode("div", _hoisted_29$1, [createBaseVNode("h3", null, [
							createVNode(unref(circle_check_default)),
							_cache[50] || (_cache[50] = createTextVNode("SAC 完整性 ", -1)),
							hour.value?.selected ? (openBlock(), createElementBlock("small", _hoisted_30$1, "上小时 " + toDisplayString(hourTitle.value), 1)) : createCommentVNode("", true)
						]), hour.value?.selected && !data.value.hour_error ? (openBlock(), createElementBlock("span", {
							key: 0,
							class: normalizeClass(["badge", {
								good: hour.value.complete === hour.value.selected,
								warn: hour.value.partial.length
							}])
						}, toDisplayString(hour.value.complete === hour.value.selected ? "全部完整" : hour.value.partial.length ? "存在缺测" : hour.value.pending ? "核验中" : "有通道无记录"), 3)) : createCommentVNode("", true)]),
						createBaseVNode("dl", _hoisted_31$1, [(openBlock(true), createElementBlock(Fragment, null, renderList(hourSummary.value, ([key, label, n]) => {
							return openBlock(), createElementBlock("div", { key }, [createBaseVNode("dt", null, [createBaseVNode("i", { class: normalizeClass(key) }, null, 2), createTextVNode(toDisplayString(label), 1)]), createBaseVNode("dd", null, [createTextVNode(toDisplayString(unref(formatCount)(n)) + " ", 1), n != null ? (openBlock(), createElementBlock("small", _hoisted_32$1, "个通道")) : createCommentVNode("", true)])]);
						}), 128))]),
						data.value.hour_error ? (openBlock(), createElementBlock("p", _hoisted_33$1, "无法读取整小时核验记录")) : hour.value?.selected ? (openBlock(), createElementBlock(Fragment, { key: 1 }, [createBaseVNode("div", _hoisted_34$1, [(openBlock(true), createElementBlock(Fragment, null, renderList(hourSummary.value, ([key, label, n]) => {
							return openBlock(), createElementBlock("span", {
								key,
								class: normalizeClass(key),
								style: normalizeStyle({ flex: n }),
								title: label + " " + unref(formatCount)(n)
							}, null, 14, _hoisted_35$1);
						}), 128))]), createBaseVNode("div", _hoisted_36$1, [
							createBaseVNode("span", null, "已核验 " + toDisplayString(hour.value.complete + hour.value.partial.length) + " / " + toDisplayString(hour.value.selected) + " 个通道", 1),
							hour.value.expected ? (openBlock(), createElementBlock("span", _hoisted_37$1, "缺 " + toDisplayString(unref(formatCount)(hour.value.missing)) + " 点", 1)) : createCommentVNode("", true),
							hour.value.partial.length ? (openBlock(), createElementBlock("button", {
								key: 1,
								onClick: _cache[0] || (_cache[0] = ($event) => emit("review", hour.value))
							}, "选取缺测通道补采")) : createCommentVNode("", true)
						])], 64)) : (openBlock(), createElementBlock("p", _hoisted_38$1, [..._cache[51] || (_cache[51] = [createBaseVNode("small", null, "暂无启用的采集通道", -1)])])),
						integrity.value.running && integrity.value.scan_error ? (openBlock(), createElementBlock("p", _hoisted_39$1, toDisplayString(integrity.value.scan_error), 1)) : createCommentVNode("", true)
					]),
					createBaseVNode("section", _hoisted_40$1, [
						createBaseVNode("div", _hoisted_41$1, [createBaseVNode("h3", null, [createVNode(unref(download_default)), _cache[52] || (_cache[52] = createTextVNode("手动补采", -1))]), createBaseVNode("span", { class: normalizeClass(["badge", data.value.manual.running ? "good" : data.value.manual.resumable ? "warning" : "neutral"]) }, toDisplayString(data.value.manual.running ? "补采中" : data.value.manual.resumable ? "已暂停" : data.value.manual.total_seconds ? "已结束" : "未启动"), 3)]),
						createBaseVNode("dl", _hoisted_42$1, [
							createBaseVNode("div", null, [_cache[53] || (_cache[53] = createBaseVNode("dt", null, "首轮进度", -1)), createBaseVNode("dd", null, toDisplayString(percent(data.value.manual.done_seconds, data.value.manual.total_seconds)), 1)]),
							createBaseVNode("div", null, [_cache[54] || (_cache[54] = createBaseVNode("dt", null, "接收样点", -1)), createBaseVNode("dd", null, toDisplayString(data.value.manual.total_seconds ? unref(formatCount)(data.value.manual.samples) : "—"), 1)]),
							createBaseVNode("div", null, [_cache[55] || (_cache[55] = createBaseVNode("dt", null, "新增样点", -1)), createBaseVNode("dd", null, toDisplayString(data.value.manual.total_seconds ? unref(formatCount)(data.value.manual.added) : "—"), 1)]),
							createBaseVNode("div", null, [_cache[56] || (_cache[56] = createBaseVNode("dt", { title: "失败或缺测次数" }, "失败或缺测", -1)), createBaseVNode("dd", { class: normalizeClass({ loss: data.value.manual.failed }) }, toDisplayString(data.value.manual.total_seconds ? unref(formatCount)(data.value.manual.failed) : "—"), 3)])
						]),
						data.value.manual.total_seconds ? (openBlock(), createElementBlock("progress", {
							key: 0,
							value: data.value.manual.done_seconds,
							max: data.value.manual.total_seconds,
							"aria-label": "手动补采首轮进度"
						}, null, 8, _hoisted_43$1)) : createCommentVNode("", true),
						!data.value.manual.total_seconds ? (openBlock(), createElementBlock("p", _hoisted_44$1, [..._cache[57] || (_cache[57] = [createBaseVNode("small", null, "可从完整性核验中选取缺测通道，或在设置中指定时段。", -1)])])) : createCommentVNode("", true),
						data.value.manual.current ? (openBlock(), createElementBlock("p", _hoisted_45$1, "正在补采 " + toDisplayString(data.value.manual.current), 1)) : createCommentVNode("", true)
					])
				])) : !error.value ? (openBlock(), createElementBlock("p", _hoisted_46$1, "正在读取运行状态…")) : createCommentVNode("", true)
			])) : __props.view === "stations" ? (openBlock(), createElementBlock("article", _hoisted_47$1, [
				createBaseVNode("div", _hoisted_48$1, [
					createBaseVNode("h2", null, [_cache[58] || (_cache[58] = createTextVNode("JOPENS 台站列表 ", -1)), config.value && !error.value ? (openBlock(), createElementBlock("span", _hoisted_49$1, "在线 " + toDisplayString(onlineStationCount.value) + " 台", 1)) : createCommentVNode("", true)]),
					createBaseVNode("span", null, toDisplayString(stationCountAll.value) + " 台 · " + toDisplayString(rows.value.length) + " 个通道", 1),
					createBaseVNode("small", null, "实时状态每 " + toDisplayString(unref(3)) + " 秒刷新", 1)
				]),
				createVNode(unref(StationFilters), {
					search: unref(stationSearch),
					"onUpdate:search": _cache[1] || (_cache[1] = ($event) => /* @__PURE__ */ isRef(stationSearch) ? stationSearch.value = $event : null),
					filter: unref(filter),
					"onUpdate:filter": _cache[2] || (_cache[2] = ($event) => /* @__PURE__ */ isRef(filter) ? filter.value = $event : null),
					label: "搜索 JOPENS 台站"
				}, null, 8, ["search", "filter"]),
				confirmingRemoval.value ? (openBlock(), createElementBlock("p", _hoisted_50$1, "从本地列表移除 " + toDisplayString(chosen.value.length) + " 个离线通道，保留订阅和历史文件。重新上线后自动恢复显示。", 1)) : createCommentVNode("", true),
				removalError.value ? (openBlock(), createElementBlock("p", _hoisted_51$1, toDisplayString(removalError.value), 1)) : createCommentVNode("", true),
				error.value || menuError.value ? (openBlock(), createElementBlock("p", _hoisted_52$1, toDisplayString(error.value || menuError.value), 1)) : createCommentVNode("", true),
				!error.value ? (openBlock(), createElementBlock("div", _hoisted_53$1, [createBaseVNode("table", _hoisted_54$1, [createBaseVNode("thead", null, [createBaseVNode("tr", null, [
					_cache[59] || (_cache[59] = createBaseVNode("th", null, "台网.台站", -1)),
					_cache[60] || (_cache[60] = createBaseVNode("th", null, "项目", -1)),
					createBaseVNode("th", { title: "按最近 " + (config.value?.timeout ?? "—") + " 秒的实时收数判断" }, "状态", 8, _hoisted_55$1),
					_cache[61] || (_cache[61] = createBaseVNode("th", null, "位置码", -1)),
					_cache[62] || (_cache[62] = createBaseVNode("th", null, "分量", -1)),
					_cache[63] || (_cache[63] = createBaseVNode("th", null, "采样率", -1)),
					_cache[64] || (_cache[64] = createBaseVNode("th", null, "采集模式", -1)),
					_cache[65] || (_cache[65] = createBaseVNode("th", { title: "当前通道已封存且仍在索引中的 SAC 文件，包含已转存文件" }, "SAC 文件数", -1)),
					_cache[66] || (_cache[66] = createBaseVNode("th", null, "最新波形时间", -1)),
					_cache[67] || (_cache[67] = createBaseVNode("th", null, "最新数据时间", -1)),
					createVNode(unref(LiveActions), {
						count: selectingOffline.value ? 0 : chosen.value.length,
						"offline-count": selectingOffline.value ? chosen.value.length : 0,
						confirming: confirmingRemoval.value,
						deleting: deletingChannels.value,
						onRemove: _cache[3] || (_cache[3] = ($event) => confirmingRemoval.value = true),
						onCancel: _cache[4] || (_cache[4] = ($event) => confirmingRemoval.value = false),
						onConfirm: removeChannels,
						onPreview: _cache[5] || (_cache[5] = ($event) => emit("preview", chosen.value)),
						onClear: clearChannels
					}, null, 8, [
						"count",
						"offline-count",
						"confirming",
						"deleting"
					])
				])]), createBaseVNode("tbody", null, [(openBlock(true), createElementBlock(Fragment, null, renderList(unref(shown), (r) => {
					return openBlock(), createElementBlock("tr", {
						key: r.id,
						class: normalizeClass(["station-row", { "file-selected": selectedChannels.value.has(r.id) }])
					}, [
						createBaseVNode("td", null, toDisplayString(r.station), 1),
						createBaseVNode("td", _hoisted_56$1, toDisplayString(__props.projectsForStation(r.stationCode) || "—"), 1),
						createBaseVNode("td", _hoisted_57$1, [createVNode(unref(StationStatus), { status: r.status }, null, 8, ["status"])]),
						createBaseVNode("td", _hoisted_58$1, toDisplayString(r.location || "—"), 1),
						createBaseVNode("td", _hoisted_59$1, toDisplayString(r.channel), 1),
						createBaseVNode("td", _hoisted_60$1, toDisplayString(r.rate ? r.rate + " Hz" : "—"), 1),
						createBaseVNode("td", _hoisted_61$1, [createTextVNode(toDisplayString(r.mode), 1), r.supplement ? (openBlock(), createElementBlock("span", _hoisted_62$1, toDisplayString(r.supplement), 1)) : createCommentVNode("", true)]),
						createBaseVNode("td", _hoisted_63$1, toDisplayString(fileCounts.value ? unref(formatCount)(fileCounts.value[r.id] ?? 0) : "—"), 1),
						createBaseVNode("td", _hoisted_64$1, toDisplayString(unref(stationTime)(r.live?.written)), 1),
						createBaseVNode("td", _hoisted_65$1, toDisplayString(unref(stationTime)(r.live?.latest)), 1),
						createVNode(unref(LiveActions), {
							row: r,
							selected: selectedChannels.value.has(r.id),
							deleting: deletingChannels.value,
							onToggle: ($event) => toggleChannel(r),
							onPreview: ($event) => emit("preview", [r])
						}, null, 8, [
							"row",
							"selected",
							"deleting",
							"onToggle",
							"onPreview"
						])
					], 2);
				}), 128)), !unref(shown).length ? (openBlock(), createElementBlock("tr", _hoisted_66$1, [createBaseVNode("td", _hoisted_67$1, toDisplayString(loading.value || !config.value ? "正在获取通道…" : config.value.address ? "没有匹配的通道" : "请先在系统设置中保存 JOPENS 服务器地址"), 1)])) : createCommentVNode("", true)])])])) : createCommentVNode("", true),
				!error.value && unref(filtered).length ? (openBlock(), createBlock(_sfc_main$2, {
					key: 4,
					total: unref(filtered).length,
					unit: "个通道",
					size: unref(pageSize),
					page: unref(page),
					pages: unref(pages),
					onChange: _cache[6] || (_cache[6] = ($event) => page.value = $event),
					onResize: _cache[7] || (_cache[7] = ($event) => pageSize.value = $event)
				}, null, 8, [
					"total",
					"size",
					"page",
					"pages"
				])) : createCommentVNode("", true)
			])) : (openBlock(), createElementBlock("div", _hoisted_68$1, [!config.value ? (openBlock(), createElementBlock("p", {
				key: 0,
				class: normalizeClass(error.value ? "failure" : "panel-empty")
			}, toDisplayString(error.value || "正在读取设置…"), 3)) : (openBlock(), createElementBlock(Fragment, { key: 1 }, [createBaseVNode("section", _hoisted_69$1, [
				createBaseVNode("header", null, [
					createVNode(unref(connection_default)),
					_cache[69] || (_cache[69] = createBaseVNode("h2", null, "JOPENS 连接设置", -1)),
					dirty.value ? (openBlock(), createElementBlock("small", _hoisted_70$1, "有未保存的更改")) : createCommentVNode("", true),
					createVNode(unref(ElButton), {
						class: "save-button",
						type: "primary",
						loading: busy.value === "save",
						disabled: !!busy.value || !dirty.value,
						onClick: _cache[8] || (_cache[8] = ($event) => action("save"))
					}, {
						default: withCtx(() => [..._cache[68] || (_cache[68] = [createTextVNode("保存设置", -1)])]),
						_: 1
					}, 8, ["loading", "disabled"])
				]),
				createBaseVNode("fieldset", {
					class: "settings-edit-fields server-line",
					disabled: !!busy.value
				}, [
					createBaseVNode("label", null, [_cache[70] || (_cache[70] = createTextVNode("服务器地址 ", -1)), createVNode(unref(ElInput), {
						id: "jo-address",
						"model-value": config.value.address,
						placeholder: "http://主机:8080/jopens-sss/",
						"onUpdate:modelValue": addressChanged
					}, null, 8, ["model-value"])]),
					createBaseVNode("label", null, [_cache[71] || (_cache[71] = createTextVNode("用户名 ", -1)), createVNode(unref(ElInput), {
						modelValue: config.value.username,
						"onUpdate:modelValue": _cache[9] || (_cache[9] = ($event) => config.value.username = $event),
						placeholder: "请输入用户名",
						autocomplete: "off"
					}, null, 8, ["modelValue"])]),
					createBaseVNode("label", null, [_cache[72] || (_cache[72] = createTextVNode("密码 ", -1)), createVNode(unref(ElInput), {
						modelValue: config.value.password,
						"onUpdate:modelValue": _cache[10] || (_cache[10] = ($event) => config.value.password = $event),
						type: "password",
						"show-password": "",
						autocomplete: "new-password",
						placeholder: passwordStored.value ? "留空使用已保存的密码" : "请输入密码"
					}, null, 8, ["modelValue", "placeholder"])]),
					createBaseVNode("div", _hoisted_72$1, [createVNode(unref(ElButton), {
						loading: busy.value === "login",
						disabled: !config.value.address || !config.value.username,
						onClick: _cache[11] || (_cache[11] = ($event) => action("login"))
					}, {
						default: withCtx(() => [..._cache[73] || (_cache[73] = [createTextVNode("登录", -1)])]),
						_: 1
					}, 8, ["loading", "disabled"]), createVNode(unref(ElButton), {
						icon: unref(refresh_right_default),
						loading: busy.value === "menu",
						disabled: !config.value.address,
						onClick: _cache[12] || (_cache[12] = ($event) => action("menu"))
					}, {
						default: withCtx(() => [..._cache[74] || (_cache[74] = [createTextVNode("同步通道", -1)])]),
						_: 1
					}, 8, [
						"icon",
						"loading",
						"disabled"
					])])
				], 8, _hoisted_71$1),
				config.value.address !== saved.value.config.address ? (openBlock(), createElementBlock("p", _hoisted_73$1, "更换服务器后，请重新选择各采集方式的通道。")) : createCommentVNode("", true),
				error.value ? (openBlock(), createElementBlock("p", _hoisted_74$1, toDisplayString(error.value), 1)) : message.value ? (openBlock(), createElementBlock("p", _hoisted_75$1, toDisplayString(message.value), 1)) : (openBlock(), createElementBlock("p", _hoisted_76$1, [_cache[75] || (_cache[75] = createTextVNode("三种采集方式共用服务器，账号用于 SSS 登录。", -1)), config.value.address.startsWith("http://") ? (openBlock(), createElementBlock("span", _hoisted_77$1, "HTTP 明文传输凭据，请仅在可信网络中使用。")) : createCommentVNode("", true)]))
			]), createBaseVNode("section", _hoisted_78$1, [createBaseVNode("nav", _hoisted_79$1, [(openBlock(), createElementBlock(Fragment, null, renderList(modes, ([key, label, icon]) => {
				return createBaseVNode("button", {
					key,
					type: "button",
					"aria-pressed": mode.value === key,
					onClick: ($event) => changeMode(key)
				}, [
					(openBlock(), createBlock(resolveDynamicComponent(icon))),
					createTextVNode(toDisplayString(label), 1),
					createBaseVNode("small", null, toDisplayString(tabState(key)), 1)
				], 8, _hoisted_80$1);
			}), 64))]), createBaseVNode("fieldset", {
				class: "settings-edit-fields",
				disabled: !!busy.value,
				onChange: _cache[42] || (_cache[42] = ($event) => message.value = "")
			}, [
				!isHistory.value ? (openBlock(), createElementBlock("section", _hoisted_82$1, [
					createBaseVNode("div", _hoisted_83$1, [isLive.value ? (openBlock(), createElementBlock("label", _hoisted_84$1, [withDirectives(createBaseVNode("input", {
						type: "checkbox",
						role: "switch",
						"onUpdate:modelValue": _cache[13] || (_cache[13] = ($event) => config.value.realtime = $event)
					}, null, 512), [[vModelCheckbox, config.value.realtime]]), _cache[76] || (_cache[76] = createTextVNode("启用 SSS 实时采集 ", -1))])) : (openBlock(), createElementBlock("label", _hoisted_85$1, [withDirectives(createBaseVNode("input", {
						type: "checkbox",
						role: "switch",
						"onUpdate:modelValue": _cache[14] || (_cache[14] = ($event) => config.value.enabled = $event)
					}, null, 512), [[vModelCheckbox, config.value.enabled]]), _cache[77] || (_cache[77] = createTextVNode("启用 AWS 定时采集 ", -1))])), isLive.value ? (openBlock(), createElementBlock("p", _hoisted_86$1, "主采集方式。持续接收 SSS 实时包，断线自动重连，仅写入已选通道。")) : (openBlock(), createElementBlock("p", _hoisted_87$1, "按设定周期从 AWS 获取数据，重新开启后从上次进度继续。"))]),
					isLive.value ? (openBlock(), createElementBlock("div", _hoisted_88$1, [createBaseVNode("label", _hoisted_89$1, [withDirectives(createBaseVNode("input", {
						type: "checkbox",
						role: "switch",
						"onUpdate:modelValue": _cache[15] || (_cache[15] = ($event) => config.value.repair.enabled = $event)
					}, null, 512), [[vModelCheckbox, config.value.repair.enabled]]), _cache[78] || (_cache[78] = createTextVNode("自动修复缺测", -1))]), createBaseVNode("p", _hoisted_90$1, toDisplayString(!config.value.realtime ? "需先开启实时采集。" : config.value.repair.enabled ? "AWS 只补缺点，写入后重新核查。" : "仅核查，后台修复暂停。"), 1)])) : (openBlock(), createElementBlock("div", _hoisted_91$1, [createBaseVNode("label", _hoisted_92$1, [withDirectives(createBaseVNode("input", {
						type: "checkbox",
						role: "switch",
						"onUpdate:modelValue": _cache[16] || (_cache[16] = ($event) => config.value.fetch_full = $event),
						"true-value": false,
						"false-value": true
					}, null, 512), [[vModelCheckbox, config.value.fetch_full]]), _cache[79] || (_cache[79] = createTextVNode("跳过完整时段 ", -1))]), _cache[80] || (_cache[80] = createBaseVNode("p", { class: "settings-note" }, "开启后只补缺失数据。关闭后，非实时通道按完整时段下载。", -1))])),
					isLive.value ? (openBlock(), createElementBlock("details", _hoisted_93$1, [
						createBaseVNode("summary", null, "核查与重连设置 · 每 " + toDisplayString(config.value.repair.period) + " 秒核查 · 等待迟到数据 " + toDisplayString(config.value.repair.grace) + " 秒", 1),
						createBaseVNode("label", _hoisted_94$1, [withDirectives(createBaseVNode("input", {
							type: "checkbox",
							"onUpdate:modelValue": _cache[17] || (_cache[17] = ($event) => config.value.compact_stations = $event)
						}, null, 512), [[vModelCheckbox, config.value.compact_stations]]), _cache[81] || (_cache[81] = createTextVNode("长台站列表尝试正则订阅（实验性）", -1))]),
						_cache[90] || (_cache[90] = createBaseVNode("p", { class: "settings-note" }, "仅在列表过长时使用。连接失败或断开后改用全站订阅。部分通道未返回时无法自动判断，请对照原有在线通道核查。", -1)),
						createBaseVNode("div", _hoisted_95$1, [createBaseVNode("label", null, [
							_cache[82] || (_cache[82] = createTextVNode("重连间隔 ", -1)),
							_cache[83] || (_cache[83] = createBaseVNode("span", null, "1–300 秒", -1)),
							withDirectives(createBaseVNode("input", {
								type: "number",
								"onUpdate:modelValue": _cache[18] || (_cache[18] = ($event) => config.value.reconnect = $event),
								min: "1",
								max: "300"
							}, null, 512), [[
								vModelText,
								config.value.reconnect,
								void 0,
								{ number: true }
							]])
						]), createBaseVNode("label", null, [
							_cache[84] || (_cache[84] = createTextVNode("收数超时 ", -1)),
							_cache[85] || (_cache[85] = createBaseVNode("span", null, "5–600 秒", -1)),
							withDirectives(createBaseVNode("input", {
								type: "number",
								"onUpdate:modelValue": _cache[19] || (_cache[19] = ($event) => config.value.timeout = $event),
								min: "5",
								max: "600"
							}, null, 512), [[
								vModelText,
								config.value.timeout,
								void 0,
								{ number: true }
							]])
						])]),
						createBaseVNode("div", _hoisted_96$1, [createBaseVNode("label", null, [_cache[86] || (_cache[86] = createTextVNode("核查周期（秒）", -1)), withDirectives(createBaseVNode("select", { "onUpdate:modelValue": _cache[20] || (_cache[20] = ($event) => config.value.repair.period = $event) }, [(openBlock(), createElementBlock(Fragment, null, renderList([
							10,
							15,
							30,
							60,
							150,
							300
						], (n) => {
							return createBaseVNode("option", {
								key: n,
								value: n
							}, toDisplayString(n), 9, _hoisted_97$1);
						}), 64))], 512), [[
							vModelSelect,
							config.value.repair.period,
							void 0,
							{ number: true }
						]])]), (openBlock(), createElementBlock(Fragment, null, renderList(repairFields, ([key, title, min, max, unit]) => {
							return createBaseVNode("label", { key }, [
								createTextVNode(toDisplayString(title), 1),
								createBaseVNode("span", null, toDisplayString(min) + "–" + toDisplayString(max) + " " + toDisplayString(unit), 1),
								withDirectives(createBaseVNode("input", {
									type: "number",
									"onUpdate:modelValue": ($event) => config.value.repair[key] = $event,
									min,
									max
								}, null, 8, _hoisted_98$1), [[
									vModelText,
									config.value.repair[key],
									void 0,
									{ number: true }
								]])
							]);
						}), 64))]),
						createBaseVNode("div", _hoisted_99$1, [
							createBaseVNode("label", _hoisted_100$1, [withDirectives(createBaseVNode("input", {
								type: "checkbox",
								"onUpdate:modelValue": _cache[21] || (_cache[21] = ($event) => config.value.repair.hourly = $event)
							}, null, 512), [[vModelCheckbox, config.value.repair.hourly]]), _cache[87] || (_cache[87] = createTextVNode("整点复核", -1))]),
							createBaseVNode("label", _hoisted_101$1, [withDirectives(createBaseVNode("input", {
								type: "checkbox",
								"onUpdate:modelValue": _cache[22] || (_cache[22] = ($event) => config.value.repair.daily = $event)
							}, null, 512), [[vModelCheckbox, config.value.repair.daily]]), _cache[88] || (_cache[88] = createTextVNode("每日复核", -1))]),
							createBaseVNode("label", _hoisted_102$1, [withDirectives(createBaseVNode("input", {
								type: "checkbox",
								"onUpdate:modelValue": _cache[23] || (_cache[23] = ($event) => config.value.repair.pre_archive = $event)
							}, null, 512), [[vModelCheckbox, config.value.repair.pre_archive]]), _cache[89] || (_cache[89] = createTextVNode("归档前复核", -1))])
						]),
						_cache[91] || (_cache[91] = createBaseVNode("p", { class: "settings-note" }, "追溯范围用于服务中断后的补查。整点、每日和归档前复核只处理本地未转存的缺测文件。", -1))
					])) : createCommentVNode("", true),
					isLive.value ? (openBlock(), createElementBlock("dl", _hoisted_103$1, [
						createBaseVNode("div", null, [_cache[92] || (_cache[92] = createBaseVNode("dt", null, "订阅台站", -1)), createBaseVNode("dd", null, toDisplayString(stationCount.value), 1)]),
						createBaseVNode("div", null, [_cache[93] || (_cache[93] = createBaseVNode("dt", null, "订阅通道", -1)), createBaseVNode("dd", null, toDisplayString(selected.value.length), 1)]),
						createBaseVNode("div", null, [_cache[94] || (_cache[94] = createBaseVNode("dt", null, "分量", -1)), createBaseVNode("dd", _hoisted_104$1, toDisplayString(components.value.join(" · ") || "—"), 1)])
					])) : (openBlock(), createElementBlock("div", _hoisted_105$1, [createBaseVNode("label", null, [
						_cache[95] || (_cache[95] = createTextVNode("采集周期 ", -1)),
						_cache[96] || (_cache[96] = createBaseVNode("span", null, "10–300 秒", -1)),
						withDirectives(createBaseVNode("input", {
							type: "number",
							"onUpdate:modelValue": _cache[24] || (_cache[24] = ($event) => config.value.interval = $event),
							min: "10",
							max: "300"
						}, null, 512), [[
							vModelText,
							config.value.interval,
							void 0,
							{ number: true }
						]])
					]), createBaseVNode("label", null, [
						_cache[97] || (_cache[97] = createTextVNode("采集延迟 ", -1)),
						_cache[98] || (_cache[98] = createBaseVNode("span", null, "0–3600 秒", -1)),
						withDirectives(createBaseVNode("input", {
							type: "number",
							"onUpdate:modelValue": _cache[25] || (_cache[25] = ($event) => config.value.delay = $event),
							min: "0",
							max: "3600"
						}, null, 512), [[
							vModelText,
							config.value.delay,
							void 0,
							{ number: true }
						]])
					])])),
					!isLive.value && sharedCount.value ? (openBlock(), createElementBlock("p", _hoisted_106$1, [createBaseVNode("strong", null, toDisplayString(sharedCount.value) + " 个通道同时选择了实时采集", 1), createTextVNode("。这些通道始终跳过完整时段，最近 " + toDisplayString(Math.max(config.value.delay, config.value.repair.grace)) + " 秒优先接收实时数据。 ", 1)])) : createCommentVNode("", true)
				])) : (openBlock(), createElementBlock("div", _hoisted_107$1, [createBaseVNode("section", _hoisted_108$1, [
					createBaseVNode("header", null, [createBaseVNode("h2", null, toDisplayString(history.value.running ? "新任务时间" : "补采时间"), 1), withDirectives(createBaseVNode("select", {
						"onUpdate:modelValue": _cache[26] || (_cache[26] = ($event) => untilNow.value = $event),
						"aria-label": "快捷范围截止时间",
						onChange: _cache[27] || (_cache[27] = ($event) => chooseRange(quickRange.value))
					}, [..._cache[99] || (_cache[99] = [createBaseVNode("option", { value: false }, "截至今日零点", -1), createBaseVNode("option", { value: true }, "截至现在", -1)])], 544), [[vModelSelect, untilNow.value]])]),
					createBaseVNode("div", _hoisted_109$1, [_cache[101] || (_cache[101] = createBaseVNode("span", null, "上小时", -1)), createVNode(unref(ElButton), {
						size: "small",
						loading: busy.value === "partial",
						disabled: !!busy.value || dirty.value,
						onClick: _cache[28] || (_cache[28] = ($event) => action("partial"))
					}, {
						default: withCtx(() => [..._cache[100] || (_cache[100] = [createTextVNode("选取缺测通道", -1)])]),
						_: 1
					}, 8, ["loading", "disabled"])]),
					createBaseVNode("div", _hoisted_110$1, [(openBlock(), createElementBlock(Fragment, null, renderList(quickRanges, ([range, label]) => {
						return createBaseVNode("button", {
							key: range,
							type: "button",
							"aria-pressed": quickRange.value === range,
							onClick: ($event) => chooseRange(range)
						}, toDisplayString(label), 9, _hoisted_111$1);
					}), 64))]),
					createBaseVNode("div", _hoisted_112$1, [createBaseVNode("label", null, [_cache[102] || (_cache[102] = createTextVNode("开始时间", -1)), withDirectives(createBaseVNode("input", {
						type: "datetime-local",
						step: "1",
						"onUpdate:modelValue": _cache[29] || (_cache[29] = ($event) => begin.value = $event),
						onInput: _cache[30] || (_cache[30] = ($event) => quickRange.value = null)
					}, null, 544), [[vModelText, begin.value]])]), createBaseVNode("label", null, [_cache[103] || (_cache[103] = createTextVNode("结束时间", -1)), withDirectives(createBaseVNode("input", {
						type: "datetime-local",
						step: "1",
						"onUpdate:modelValue": _cache[31] || (_cache[31] = ($event) => end.value = $event),
						onInput: _cache[32] || (_cache[32] = ($event) => quickRange.value = null)
					}, null, 544), [[vModelText, end.value]])])]),
					createBaseVNode("p", _hoisted_113$1, "北京时间，不含结束时刻。与实时采集重叠时会等待迟到数据。" + toDisplayString(history.value.running ? "调整选项不影响当前任务。" : "自动跳过完整时段，优先补缺。"), 1)
				]), createBaseVNode("section", _hoisted_114$1, [
					createBaseVNode("header", null, [
						_cache[108] || (_cache[108] = createBaseVNode("h2", null, "补采任务", -1)),
						createBaseVNode("span", { class: normalizeClass(["badge", { good: history.value.running }]) }, toDisplayString(taskLabel.value), 3),
						history.value.running ? (openBlock(), createBlock(unref(ElButton), {
							key: 0,
							size: "small",
							type: "danger",
							plain: "",
							loading: busy.value === "stop",
							onClick: _cache[33] || (_cache[33] = ($event) => action("stop"))
						}, {
							default: withCtx(() => [..._cache[104] || (_cache[104] = [createTextVNode("暂停补采", -1)])]),
							_: 1
						}, 8, ["loading"])) : history.value.resumable ? (openBlock(), createElementBlock(Fragment, { key: 1 }, [createVNode(unref(ElButton), {
							disabled: !!busy.value,
							onClick: _cache[34] || (_cache[34] = ($event) => action("resume"))
						}, {
							default: withCtx(() => [..._cache[105] || (_cache[105] = [createTextVNode("继续补采", -1)])]),
							_: 1
						}, 8, ["disabled"]), createVNode(unref(ElButton), {
							loading: busy.value === "discard",
							disabled: !!busy.value,
							onClick: _cache[35] || (_cache[35] = ($event) => action("discard"))
						}, {
							default: withCtx(() => [..._cache[106] || (_cache[106] = [createTextVNode("清除断点", -1)])]),
							_: 1
						}, 8, ["loading", "disabled"])], 64)) : (openBlock(), createBlock(unref(ElButton), {
							key: 2,
							type: "primary",
							loading: busy.value === "start",
							disabled: !begin.value || !end.value || !selected.value.length,
							onClick: _cache[36] || (_cache[36] = ($event) => action("start"))
						}, {
							default: withCtx(() => [..._cache[107] || (_cache[107] = [createTextVNode("开始补采", -1)])]),
							_: 1
						}, 8, ["loading", "disabled"]))
					]),
					history.value.total_seconds ? (openBlock(), createElementBlock("div", _hoisted_115$1, [
						createTextVNode(" 首轮进度 " + toDisplayString(percent(history.value.done_seconds, history.value.total_seconds)) + " ", 1),
						createBaseVNode("progress", {
							value: history.value.done_seconds,
							max: history.value.total_seconds
						}, null, 8, _hoisted_116$1),
						createTextVNode(" 已核查时段完整率（补采前 → 首轮补采后） " + toDisplayString(percent(history.value.before, history.value.expected)) + " → " + toDisplayString(percent(history.value.after, history.value.expected)), 1)
					])) : createCommentVNode("", true),
					createBaseVNode("dl", null, [
						createBaseVNode("div", null, [_cache[109] || (_cache[109] = createBaseVNode("dt", null, "接收样本", -1)), createBaseVNode("dd", null, toDisplayString(history.value.samples.toLocaleString()), 1)]),
						createBaseVNode("div", null, [_cache[110] || (_cache[110] = createBaseVNode("dt", null, "新增 / 重复", -1)), createBaseVNode("dd", null, toDisplayString(history.value.added) + " / " + toDisplayString(history.value.duplicates), 1)]),
						createBaseVNode("div", null, [_cache[111] || (_cache[111] = createBaseVNode("dt", null, "跳过完整时段", -1)), createBaseVNode("dd", null, toDisplayString(history.value.skipped), 1)]),
						createBaseVNode("div", null, [_cache[112] || (_cache[112] = createBaseVNode("dt", null, "失败或缺测次数", -1)), createBaseVNode("dd", { class: normalizeClass({ warn: history.value.failed }) }, toDisplayString(history.value.failed.toLocaleString()), 3)])
					]),
					taskDetail.value.id ? (openBlock(), createElementBlock("div", _hoisted_117$1, [createBaseVNode("p", null, [createTextVNode(toDisplayString(history.value.current ? "正在采集" : "最近处理") + " ", 1), createBaseVNode("strong", null, toDisplayString(taskDetail.value.id), 1)]), createBaseVNode("p", null, toDisplayString(taskDetail.value.time), 1)])) : (openBlock(), createElementBlock("p", _hoisted_118$1, toDisplayString(history.value.resumable ? "继续补采将使用断点保存的服务器、通道和时段。" : history.value.running ? "正在准备补采…" : "启动后将在这里显示通道和写入进度。"), 1)),
					history.value.error && taskLabel.value !== "已停止" ? (openBlock(), createElementBlock("details", _hoisted_119$1, [_cache[113] || (_cache[113] = createBaseVNode("summary", null, "最近异常", -1)), createBaseVNode("p", null, toDisplayString(history.value.error), 1)])) : createCommentVNode("", true)
				])])),
				createBaseVNode("div", _hoisted_120$1, [
					createBaseVNode("h2", null, toDisplayString(isHistory.value ? "补采通道" : isLive.value ? "实时通道" : "定时通道"), 1),
					createBaseVNode("span", null, [
						_cache[114] || (_cache[114] = createTextVNode("已选 ", -1)),
						createBaseVNode("b", null, toDisplayString(selected.value.length), 1),
						createTextVNode(" / " + toDisplayString(channels.value.length), 1)
					]),
					!isLive.value ? (openBlock(), createElementBlock("span", _hoisted_121$1, toDisplayString(stationCount.value) + " 个台站", 1)) : createCommentVNode("", true)
				]),
				createBaseVNode("div", _hoisted_122$1, [
					createVNode(unref(ElInput), {
						modelValue: search.value,
						"onUpdate:modelValue": _cache[37] || (_cache[37] = ($event) => search.value = $event),
						class: "grow",
						"prefix-icon": unref(search_default),
						placeholder: "搜索台站或分量",
						clearable: ""
					}, null, 8, ["modelValue", "prefix-icon"]),
					createBaseVNode("label", _hoisted_123$1, [withDirectives(createBaseVNode("input", {
						type: "checkbox",
						"onUpdate:modelValue": _cache[38] || (_cache[38] = ($event) => onlySelected.value = $event)
					}, null, 512), [[vModelCheckbox, onlySelected.value]]), _cache[115] || (_cache[115] = createTextVNode("仅看已选", -1))]),
					createVNode(unref(ElButton), {
						disabled: !visible.value.length,
						onClick: _cache[39] || (_cache[39] = ($event) => selected.value = [.../* @__PURE__ */ new Set([...selected.value, ...visible.value])])
					}, {
						default: withCtx(() => [..._cache[116] || (_cache[116] = [createTextVNode("全选筛选结果", -1)])]),
						_: 1
					}, 8, ["disabled"]),
					createVNode(unref(ElButton), {
						disabled: !selected.value.length,
						onClick: _cache[40] || (_cache[40] = ($event) => selected.value = [])
					}, {
						default: withCtx(() => [..._cache[117] || (_cache[117] = [createTextVNode("清空", -1)])]),
						_: 1
					}, 8, ["disabled"])
				]),
				channels.value.length ? (openBlock(), createElementBlock("div", _hoisted_124$1, [(openBlock(true), createElementBlock(Fragment, null, renderList(visible.value, (id) => {
					return openBlock(), createElementBlock("label", { key: mode.value + id }, [withDirectives(createBaseVNode("input", {
						type: "checkbox",
						value: id,
						"onUpdate:modelValue": _cache[41] || (_cache[41] = ($event) => selected.value = $event)
					}, null, 8, _hoisted_125$1), [[vModelCheckbox, selected.value]]), createTextVNode(toDisplayString(id), 1)]);
				}), 128)), !visible.value.length ? (openBlock(), createElementBlock("span", _hoisted_126$1, "没有匹配的通道")) : createCommentVNode("", true)])) : (openBlock(), createElementBlock("p", _hoisted_127$1, "填写服务器地址并同步通道后，在这里选择台站和分量。"))
			], 40, _hoisted_81$1)])], 64))]));
		};
	}
}, [["__scopeId", "data-v-1459e203"]]);
// \0vite/preload-helper.js
var scriptRel = "modulepreload";
var assetsURL = function(dep) {
	return "/" + dep;
};
var seen = {};
var failedCssLinks = {};
var isCssPreloadUrl = function isCssPreloadUrl(url) {
	return url.pathname.endsWith(".css");
};
var preloadOnce = function preloadOnce(seen, href, preload) {
	if (href in seen) return seen[href];
	const promise = preload();
	if (!promise) {
		seen[href] = void 0;
		return;
	}
	const preloadPromise = promise.then(() => {
		seen[href] = void 0;
	}, (err) => {
		delete seen[href];
		throw err;
	});
	seen[href] = preloadPromise;
	return preloadPromise;
};
var __vitePreload = function preload(baseModule, deps, importerUrl) {
	let promise = Promise.resolve();
	if (deps && deps.length > 0) {
		let preloadedHrefs;
		const cspNonceMeta = document.querySelector("meta[property=csp-nonce]");
		const cspNonce = cspNonceMeta?.nonce || cspNonceMeta?.getAttribute("nonce");
		function allSettled(promises) {
			return Promise.all(promises.map((p) => Promise.resolve(p).then((value) => ({
				status: "fulfilled",
				value
			}), (reason) => ({
				status: "rejected",
				reason
			}))));
		}
		function importMetaResolve(specifier) {
			if (import.meta.resolve) return new URL(import.meta.resolve(specifier));
			return new URL(
				specifier,
				/** #__KEEP__ */
				import.meta.url
			);
		}
		promise = allSettled(deps.map((depString) => {
			depString = assetsURL(depString, importerUrl);
			const dep = importMetaResolve(depString);
			const isCss = isCssPreloadUrl(dep);
			return preloadOnce(seen, dep.href, () => {
				if (preloadedHrefs === void 0) {
					preloadedHrefs = {
						all: /* @__PURE__ */ new Set(),
						styles: /* @__PURE__ */ new Set()
					};
					const links = document.getElementsByTagName("link");
					for (let i = links.length - 1; i >= 0; i--) {
						const link = links[i];
						preloadedHrefs.all.add(link.href);
						if (link.rel === "stylesheet") preloadedHrefs.styles.add(link.href);
					}
				}
				const preloadedHrefSet = isCss ? preloadedHrefs.styles : preloadedHrefs.all;
				const failedCssLink = isCss ? failedCssLinks[dep.href] : void 0;
				if (!failedCssLink && preloadedHrefSet.has(dep.href)) return;
				const link = document.createElement("link");
				link.rel = isCss ? "stylesheet" : scriptRel;
				if (!isCss) link.as = "script";
				link.crossOrigin = "";
				link.href = dep.href;
				if (cspNonce) link.setAttribute("nonce", cspNonce);
				if (failedCssLink) delete failedCssLinks[dep.href];
				if (failedCssLink?.isConnected) failedCssLink.replaceWith(link);
				else document.head.appendChild(link);
				if (isCss) return new Promise((res, rej) => {
					const handleSettle = (e) => {
						link.removeEventListener("load", handleSettle);
						link.removeEventListener("error", handleSettle);
						if (e.type === "error") {
							failedCssLinks[dep.href] = link;
							rej(/* @__PURE__ */ new Error(`Unable to preload CSS for ${dep}`));
						} else res(e);
					};
					link.addEventListener("load", handleSettle);
					link.addEventListener("error", handleSettle);
				});
			});
		}).filter((p) => p !== void 0));
	}
	function handlePreloadError(err) {
		const e = new Event("vite:preloadError", { cancelable: true });
		e.payload = err;
		window.dispatchEvent(e);
		if (!e.defaultPrevented) throw err;
	}
	return promise.then((res) => {
		for (const item of res || []) {
			if (item.status !== "rejected") continue;
			handlePreloadError(item.reason);
		}
		return baseModule().catch(handlePreloadError);
	});
};
// src/App.vue
var _hoisted_1 = {
	key: 0,
	class: "login"
};
var _hoisted_2 = { class: "login-fields" };
var _hoisted_3 = { class: "login-field" };
var _hoisted_4 = { class: "login-field" };
var _hoisted_5 = { class: "login-field" };
var _hoisted_6 = { class: "login-field" };
var _hoisted_7 = {
	key: 0,
	class: "failure",
	role: "alert"
};
var _hoisted_8 = {
	key: 1,
	class: "recovery-page"
};
var _hoisted_9 = {
	class: "recovery-panel",
	"aria-labelledby": "recovery-heading"
};
var _hoisted_10 = { role: "alert" };
var _hoisted_11 = { key: 0 };
var _hoisted_12 = { key: 1 };
var _hoisted_13 = {
	key: 2,
	role: "alert",
	class: "failure"
};
var _hoisted_14 = {
	key: 3,
	role: "status"
};
var _hoisted_15 = {
	key: 2,
	class: "shell"
};
var _hoisted_16 = { class: "sidebar" };
var _hoisted_17 = { "aria-label": "管理菜单" };
var _hoisted_18 = ["aria-current", "onClick"];
var _hoisted_19 = { class: "workspace" };
var _hoisted_20 = { class: "topbar" };
var _hoisted_21 = { class: "breadcrumb" };
var _hoisted_22 = ["disabled"];
var _hoisted_23 = { class: "page" };
var _hoisted_24 = { class: "page-title" };
var _hoisted_25 = {
	key: 0,
	class: "failure",
	role: "alert"
};
var _hoisted_26 = {
	key: 0,
	class: "failure ingest-banner",
	role: "alert"
};
var _hoisted_27 = {
	key: 1,
	class: "failure ingest-banner",
	role: "alert"
};
var _hoisted_28 = {
	key: 2,
	class: "failure ingest-banner",
	role: "alert"
};
var _hoisted_29 = { class: "cards overview-cards" };
var _hoisted_30 = { class: "online-card" };
var _hoisted_31 = { class: "metric-label" };
var _hoisted_32 = { class: "metric-value" };
var _hoisted_33 = { class: "metric-label" };
var _hoisted_34 = { key: 0 };
var _hoisted_35 = { class: "metric-label" };
var _hoisted_36 = { class: "metric-value" };
var _hoisted_37 = {
	key: 3,
	class: "failure",
	role: "status"
};
var _hoisted_38 = {
	class: "ingest-panel ingest-dashboard",
	"aria-labelledby": "ingest-health-title"
};
var _hoisted_39 = { class: "panel-heading status-heading" };
var _hoisted_40 = { id: "ingest-health-title" };
var _hoisted_41 = { class: "config-path" };
var _hoisted_42 = {
	key: 0,
	class: "badge warning",
	role: "status"
};
var _hoisted_43 = { class: "trend-heading" };
var _hoisted_44 = { key: 0 };
var _hoisted_45 = {
	class: "trend-period",
	role: "group",
	"aria-label": "提交量时间范围"
};
var _hoisted_46 = ["aria-pressed", "onClick"];
var _hoisted_47 = { class: "volume-plot" };
var _hoisted_48 = {
	class: "plot-lines",
	"aria-hidden": "true"
};
var _hoisted_49 = {
	key: 0,
	class: "no-volume"
};
var _hoisted_50 = {
	class: "ingest-chart",
	role: "img",
	"aria-label": "每分钟提交量，颜色对应采集状态"
};
var _hoisted_51 = ["title"];
var _hoisted_52 = {
	class: "trend-times",
	"aria-hidden": "true"
};
var _hoisted_53 = {
	key: 1,
	class: "panel-empty",
	role: "status"
};
var _hoisted_54 = {
	class: "panel cache-health",
	"aria-labelledby": "cache-health-title"
};
var _hoisted_55 = { class: "cache-health-heading" };
var _hoisted_56 = { id: "cache-health-title" };
var _hoisted_57 = {
	key: 0,
	class: "config-path"
};
var _hoisted_58 = { class: "cache-columns" };
var _hoisted_59 = { class: "cache-capacity" };
var _hoisted_60 = { class: "cache-heading" };
var _hoisted_61 = ["aria-valuenow"];
var _hoisted_62 = {
	viewBox: "0 0 60 60",
	fill: "none",
	"stroke-width": "5",
	"aria-hidden": "true"
};
var _hoisted_63 = ["stroke-dasharray"];
var _hoisted_64 = { class: "ring-label" };
var _hoisted_65 = { class: "cache-retention" };
var _hoisted_66 = { class: "cache-heading" };
var _hoisted_67 = { key: 0 };
var _hoisted_68 = { class: "cache-metrics" };
var _hoisted_69 = { key: 0 };
var _hoisted_70 = { key: 0 };
var _hoisted_71 = {
	key: 1,
	class: "cache-empty",
	role: "status"
};
var _hoisted_72 = { class: "panel ingest-details" };
var _hoisted_73 = { class: "metric-grid" };
var _hoisted_74 = {
	key: 0,
	class: "paired-readings"
};
var _hoisted_75 = {
	key: 0,
	class: "capacity-view"
};
var _hoisted_76 = ["value", "aria-label"];
var _hoisted_77 = { key: 2 };
var _hoisted_78 = {
	key: 0,
	class: "panel table-panel ingest-stations",
	"aria-labelledby": "ingest-stations-title"
};
var _hoisted_79 = { class: "table-scroll" };
var _hoisted_80 = ["title"];
var _hoisted_81 = { class: "panel table-panel" };
var _hoisted_82 = { class: "panel-heading station-heading status-heading" };
var _hoisted_83 = {
	key: 0,
	class: "badge good"
};
var _hoisted_84 = {
	key: 1,
	class: "config-path"
};
var _hoisted_85 = {
	key: 0,
	role: "alert",
	class: "failure"
};
var _hoisted_86 = { class: "table-scroll live-table" };
var _hoisted_87 = { key: 0 };
var _hoisted_88 = ["colspan"];
var _hoisted_89 = {
	key: 2,
	class: "panel archive-volume",
	"aria-labelledby": "archive-title"
};
var _hoisted_90 = { class: "panel-heading" };
var _hoisted_91 = { id: "archive-title" };
var _hoisted_92 = {
	class: "trend-period",
	role: "group",
	"aria-label": "数据采集量时间范围"
};
var _hoisted_93 = ["aria-pressed", "onClick"];
var _hoisted_94 = {
	key: 0,
	role: "status"
};
var _hoisted_95 = {
	class: "archive-summary",
	"aria-live": "polite"
};
var _hoisted_96 = { class: "archive-plot" };
var _hoisted_97 = {
	class: "archive-axis",
	"aria-hidden": "true"
};
var _hoisted_98 = {
	key: 0,
	class: "no-volume"
};
var _hoisted_99 = ["aria-label"];
var _hoisted_100 = ["datetime"];
var _hoisted_101 = {
	class: "archive-tip",
	"aria-hidden": "true"
};
var _hoisted_102 = { class: "online-window" };
var _hoisted_103 = {
	key: 2,
	class: "panel-empty",
	role: "status"
};
var _hoisted_104 = {
	class: "settings-navigation",
	"aria-label": "系统设置分区"
};
var _hoisted_105 = ["aria-pressed", "onClick"];
var _hoisted_106 = {
	key: 0,
	class: "settings-unsaved",
	title: "有未保存的更改",
	"aria-label": "有未保存的更改"
};
var _hoisted_107 = {
	key: 0,
	class: "settings-content"
};
var _hoisted_108 = {
	class: "settings-metrics",
	"aria-label": "运行摘要"
};
var _hoisted_109 = { class: "panel settings-metric" };
var _hoisted_110 = { class: "settings-metric-value" };
var _hoisted_111 = { class: "config-path" };
var _hoisted_112 = {
	key: 0,
	class: "config-path"
};
var _hoisted_113 = {
	key: 1,
	class: "config-path"
};
var _hoisted_114 = {
	key: 2,
	class: "badge offline"
};
var _hoisted_115 = {
	key: 3,
	class: "badge warning"
};
var _hoisted_116 = { class: "panel settings-metric" };
var _hoisted_117 = { class: "settings-metric-value" };
var _hoisted_118 = { class: "config-path" };
var _hoisted_119 = { class: "config-path" };
var _hoisted_120 = {
	key: 0,
	class: "config-path"
};
var _hoisted_121 = { class: "panel settings-metric" };
var _hoisted_122 = { class: "settings-metric-value" };
var _hoisted_123 = {
	key: 0,
	class: "config-path"
};
var _hoisted_124 = {
	key: 1,
	class: "badge warning"
};
var _hoisted_125 = { class: "panel settings-metric" };
var _hoisted_126 = { class: "config-path" };
var _hoisted_127 = {
	class: "panel settings-archive-status",
	"aria-labelledby": "settings-target-status-title"
};
var _hoisted_128 = { class: "panel-heading settings-section-heading" };
var _hoisted_129 = {
	key: 0,
	class: "settings-switch-status",
	role: "status"
};
var _hoisted_130 = {
	key: 1,
	class: "settings-switch-status",
	role: "status"
};
var _hoisted_131 = {
	key: 2,
	class: "settings-archive-cards"
};
var _hoisted_132 = { class: "config-path" };
var _hoisted_133 = {
	key: 0,
	class: "settings-archive-error"
};
var _hoisted_134 = { class: "config-path" };
var _hoisted_135 = { class: "settings-archive-metrics" };
var _hoisted_136 = {
	key: 0,
	class: "config-path"
};
var _hoisted_137 = {
	key: 0,
	class: "config-path"
};
var _hoisted_138 = {
	key: 0,
	class: "config-path"
};
var _hoisted_139 = {
	key: 2,
	class: "config-path"
};
var _hoisted_140 = {
	key: 3,
	class: "config-path"
};
var _hoisted_141 = { class: "archive-footer" };
var _hoisted_142 = { class: "settings-archive-details" };
var _hoisted_143 = {
	key: 0,
	class: "config-path"
};
var _hoisted_144 = {
	key: 1,
	class: "settings-archive-error"
};
var _hoisted_145 = {
	key: 3,
	class: "panel-empty"
};
var _hoisted_146 = {
	key: 1,
	class: "settings-content"
};
var _hoisted_147 = { class: "panel-heading settings-section-heading" };
var _hoisted_148 = ["disabled"];
var _hoisted_149 = { class: "settings-actions" };
var _hoisted_150 = {
	key: 0,
	class: "failure",
	role: "alert"
};
var _hoisted_151 = {
	key: 1,
	class: "success-note",
	role: "status"
};
var _hoisted_152 = { class: "panel-heading settings-section-heading" };
var _hoisted_153 = ["disabled"];
var _hoisted_154 = ["disabled"];
var _hoisted_155 = {
	key: 0,
	class: "settings-note"
};
var _hoisted_156 = {
	key: 1,
	class: "settings-note"
};
var _hoisted_157 = {
	key: 2,
	class: "settings-note"
};
var _hoisted_158 = {
	key: 3,
	class: "settings-note"
};
var _hoisted_159 = { class: "settings-actions" };
var _hoisted_160 = {
	key: 0,
	class: "failure",
	role: "alert"
};
var _hoisted_161 = {
	key: 1,
	class: "success-note",
	role: "status"
};
var _hoisted_162 = {
	key: 2,
	class: "settings-content"
};
var _hoisted_163 = ["disabled"];
var _hoisted_164 = { class: "settings-actions" };
var _hoisted_165 = {
	key: 0,
	class: "failure",
	role: "alert"
};
var _hoisted_166 = {
	key: 1,
	class: "failure",
	role: "alert"
};
var _hoisted_167 = ["disabled"];
var _hoisted_168 = { class: "settings-actions" };
var _hoisted_169 = {
	key: 0,
	class: "failure",
	role: "alert"
};
var _hoisted_170 = {
	key: 1,
	class: "success-note",
	role: "status"
};
var _hoisted_171 = {
	key: 3,
	class: "mqtt-layout"
};
var _hoisted_172 = { class: "panel-heading settings-section-heading" };
var _hoisted_173 = ["disabled"];
var _hoisted_174 = ["disabled"];
var _hoisted_175 = {
	key: 0,
	class: "settings-field-wide"
};
var _hoisted_176 = { key: 2 };
var _hoisted_177 = { class: "settings-field-wide" };
var _hoisted_178 = { class: "settings-note settings-field-wide" };
var _hoisted_179 = { class: "settings-actions" };
var _hoisted_180 = {
	key: 0,
	class: "failure",
	role: "alert"
};
var _hoisted_181 = {
	key: 1,
	class: "success-note",
	role: "status"
};
var _hoisted_182 = {
	key: 2,
	class: "failure",
	role: "alert"
};
var _hoisted_183 = {
	key: 3,
	class: "success-note",
	role: "status"
};
var _hoisted_184 = {
	key: 0,
	class: "panel mqtt-status-panel"
};
var _hoisted_185 = { class: "panel-heading" };
var _hoisted_186 = { class: "mqtt-state-line" };
var _hoisted_187 = {
	key: 0,
	class: "project-notice",
	role: "status"
};
var _hoisted_188 = { class: "panel project-layout" };
var _hoisted_189 = ["aria-busy"];
var _hoisted_190 = { class: "project-list-header" };
var _hoisted_191 = { class: "project-list-title" };
var _hoisted_192 = {
	key: 0,
	class: "project-count"
};
var _hoisted_193 = { key: 0 };
var _hoisted_194 = ["aria-pressed", "onClick"];
var _hoisted_195 = { class: "project-picker-icon" };
var _hoisted_196 = { class: "project-picker-label" };
var _hoisted_197 = {
	key: 1,
	class: "project-list-empty",
	role: "status"
};
var _hoisted_198 = {
	class: "project-summary",
	"aria-labelledby": "active-project-heading"
};
var _hoisted_199 = { class: "project-summary-header" };
var _hoisted_200 = { class: "project-identity" };
var _hoisted_201 = { class: "project-identity-icon" };
var _hoisted_202 = { id: "active-project-heading" };
var _hoisted_203 = { class: "project-identity-meta" };
var _hoisted_204 = {
	key: 0,
	class: "project-default"
};
var _hoisted_205 = { class: "project-buttons" };
var _hoisted_206 = { class: "project-summary-metrics" };
var _hoisted_207 = {
	class: "table-panel project-stations",
	"aria-labelledby": "project-stations-heading"
};
var _hoisted_208 = { class: "panel-heading project-station-tools" };
var _hoisted_209 = { class: "project-buttons" };
var _hoisted_210 = {
	key: 0,
	class: "failure",
	role: "alert"
};
var _hoisted_211 = { class: "project-buttons" };
var _hoisted_212 = {
	key: 1,
	class: "project-station-error"
};
var _hoisted_213 = { role: "alert" };
var _hoisted_214 = ["aria-busy"];
var _hoisted_215 = [
	"aria-label",
	"disabled",
	"onClick"
];
var _hoisted_216 = { key: 0 };
var _hoisted_217 = {
	colspan: "3",
	class: "empty"
};
var _hoisted_218 = {
	key: 2,
	class: "pagination project-pagination"
};
var _hoisted_219 = {
	key: 0,
	class: "project-detail-footer"
};
var _hoisted_220 = {
	key: 1,
	class: "project-detail-empty"
};
var _hoisted_221 = {
	key: 0,
	class: "settings-navigation",
	"aria-label": "台站数据源"
};
var _hoisted_222 = ["aria-pressed"];
var _hoisted_223 = ["aria-pressed"];
var _hoisted_224 = {
	key: 1,
	class: "settings-navigation",
	"aria-label": "SAC 文件视图"
};
var _hoisted_225 = ["aria-pressed"];
var _hoisted_226 = ["aria-pressed"];
var _hoisted_227 = ["aria-label"];
var _hoisted_228 = { class: "panel-heading station-heading" };
var _hoisted_229 = {
	key: 0,
	class: "badge good"
};
var _hoisted_230 = {
	key: 0,
	class: "online-window",
	role: "status"
};
var _hoisted_231 = {
	key: 1,
	class: "failure",
	role: "alert"
};
var _hoisted_232 = {
	key: 2,
	class: "failure",
	role: "status"
};
var _hoisted_233 = ["value"];
var _hoisted_234 = ["value"];
var _hoisted_235 = ["value"];
var _hoisted_236 = { class: "file-batch-actions" };
var _hoisted_237 = { key: 0 };
var _hoisted_238 = {
	key: 2,
	class: "directory-info"
};
var _hoisted_239 = {
	class: "directory-path",
	"aria-label": "目录路径"
};
var _hoisted_240 = ["onClick"];
var _hoisted_241 = {
	key: 0,
	role: "status"
};
var _hoisted_242 = {
	key: 1,
	class: "failure",
	role: "alert"
};
var _hoisted_243 = {
	key: 2,
	class: "directory-summary",
	role: "status"
};
var _hoisted_244 = {
	key: 3,
	class: "file-selection",
	role: "status"
};
var _hoisted_245 = ["disabled"];
var _hoisted_246 = {
	key: 4,
	class: "failure",
	role: "alert"
};
var _hoisted_247 = {
	key: 5,
	class: "project-file-filter"
};
var _hoisted_248 = { class: "badge" };
var _hoisted_249 = [
	"tabindex",
	"role",
	"aria-label"
];
var _hoisted_250 = ["aria-sort"];
var _hoisted_251 = ["onClick"];
var _hoisted_252 = { "aria-hidden": "true" };
var _hoisted_253 = {
	key: 0,
	class: "file-actions-cell",
	scope: "col"
};
var _hoisted_254 = ["onClick"];
var _hoisted_255 = ["title", "onClick"];
var _hoisted_256 = {
	key: 2,
	class: "directory-meta"
};
var _hoisted_257 = {
	key: 1,
	class: "file-actions-cell"
};
var _hoisted_258 = {
	key: 0,
	class: "file-actions"
};
var _hoisted_259 = {
	class: "file-action file-choice",
	"data-tooltip": "选择文件"
};
var _hoisted_260 = [
	"aria-label",
	"checked",
	"onChange"
];
var _hoisted_261 = {
	class: "file-choice-mark",
	"aria-hidden": "true"
};
var _hoisted_262 = ["onClick"];
var _hoisted_263 = ["onClick"];
var _hoisted_264 = {
	key: 6,
	class: "empty",
	role: "status"
};
var _hoisted_265 = {
	key: 7,
	class: "empty",
	role: "status"
};
var _hoisted_266 = { class: "wave-controls" };
var _hoisted_267 = {
	class: "wave-control-group",
	role: "group",
	"aria-label": "归一化"
};
var _hoisted_268 = ["aria-pressed"];
var _hoisted_269 = ["aria-pressed"];
var _hoisted_270 = {
	class: "wave-control-group",
	role: "group",
	"aria-label": "幅值倍数"
};
var _hoisted_271 = ["disabled"];
var _hoisted_272 = { "aria-live": "polite" };
var _hoisted_273 = ["disabled"];
var _hoisted_274 = ["disabled"];
var _hoisted_275 = { class: "wave-interval" };
var _hoisted_276 = ["value"];
var _hoisted_277 = {
	key: 0,
	class: "wave-interval"
};
var _hoisted_278 = {
	key: 0,
	class: "wave-controls",
	role: "group",
	"aria-label": "波形分页"
};
var _hoisted_279 = ["disabled"];
var _hoisted_280 = { role: "status" };
var _hoisted_281 = ["disabled"];
var _hoisted_282 = {
	key: 1,
	class: "failure",
	role: "status"
};
var _hoisted_283 = {
	key: 2,
	class: "failure wave-file-errors",
	role: "alert"
};
var _hoisted_284 = [
	"aria-label",
	"disabled",
	"onClick"
];
var _hoisted_285 = ["aria-busy"];
var _hoisted_286 = {
	key: 0,
	class: "wave-status",
	role: "status"
};
var _hoisted_287 = {
	key: 1,
	class: "wave-status",
	role: "alert"
};
var _hoisted_288 = {
	key: 1,
	class: "interactive-form"
};
var _hoisted_289 = {
	key: 0,
	class: "failure",
	role: "alert"
};
var _hoisted_290 = { class: "project-buttons" };
var _hoisted_291 = { key: 0 };
var _hoisted_292 = {
	key: 1,
	class: "failure",
	role: "alert"
};
var refreshSeconds = 20;
var diskSampleKey = "sac-io-history-v1";
var blue = "var(--accent)";
var green = "#15a88f";
var wavePageSize = 8;
// src/main.js
createApp({
	__name: "App",
	setup(__props) {
		const ElDialog = /* @__PURE__ */ defineAsyncComponent(() => __vitePreload(() => import("./dialog.js"), []));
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
				const timer = setInterval(() => {
					now.value = format.format();
				}, 1e3);
				onBeforeUnmount(() => clearInterval(timer));
				return () => h("span", { class: "beijing-time" }, [h(clock_default, { "aria-hidden": "true" }), `北京时间 ${now.value}`]);
			}
		});
		const nav = [
			[
				"overview",
				"运行总览",
				grid_default
			],
			[
				"projects",
				"项目管理",
				folder_opened_default
			],
			[
				"stations",
				"台站状态",
				connection_default
			],
			[
				"files",
				"SAC 文件",
				document_default
			],
			[
				"storage",
				"系统设置",
				setting_default
			]
		];
		const columns = {
			stations: [
				["station", "台站编号"],
				["project_names", "项目"],
				["status", "状态"],
				["network", "网络"],
				["station_group", "台站组"],
				["channels", "分量"],
				["sample_rates_hz", "采样率"],
				["files", "SAC 文件数"],
				["latest", "最新波形时间"],
				["seen", "最新数据时间"]
			],
			live: [
				["station", "台站编号"],
				["network", "网络"],
				["station_group", "台站组"],
				["channels", "分量"],
				["sample_rates_hz", "采样率"],
				["files", "SAC 文件数"],
				["latest", "最新波形时间"],
				["seen", "最新数据时间"]
			],
			files: [
				["name", "文件名"],
				["project", "项目"],
				["station", "台站编号"],
				["channel", "分量"],
				["sample_rate_hz", "采样率"],
				["start", "波形开始时间"],
				["points", "归档总点数"],
				["recorded_points", "有效点数"],
				["missing", "缺失点数"],
				["size", "大小"]
			]
		};
		const archivePhases = {
			paused: "已暂停",
			checking: "检测中",
			processing: "检查并转存",
			idle: "等待下次检查",
			retry: "待重试",
			stalled: "长时间未响应"
		};
		function archiveErrorSummary(target) {
			if (target.low_space) return "归档空间不足，待转存文件保留在本地。";
			if (target.error?.includes("\n") || target.error?.length > 80) return "归档异常，请展开运行详情查看。";
			return target.error;
		}
		const chinaDate = (daysAgo = 0, now = Date.now()) => (/* @__PURE__ */ new Date(now + 288e5 - daysAgo * 864e5)).toISOString().slice(0, 10);
		const state = /* @__PURE__ */ reactive({});
		const live = /* @__PURE__ */ ref(null);
		const liveError = /* @__PURE__ */ ref("");
		const stationDetailsFailed = /* @__PURE__ */ ref(false);
		const stationDetailsUpdated = /* @__PURE__ */ ref(0);
		function updateStationDetails(stations) {
			state.stations = stations;
			if (offlineChoices.value.size && !deletingStation.value) {
				const seen = new Map(stations.map((row) => [row.id, row.seen_ns]));
				for (const [key, row] of offlineChoices.value) if (seen.get(row.id) !== row.seen_ns) {
					offlineChoices.value.delete(key);
					confirmingRemoval.value = false;
				}
			}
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
				[
					"接入台站",
					formatCount(data.stations),
					"台",
					monitor_default
				],
				[
					"今日归档",
					data.today_bytes == null ? null : size(data.today_bytes),
					"",
					box_default
				],
				[
					"SAC 文件",
					formatCount(data.files),
					"个",
					document_default
				]
			];
		});
		const seenFormat = new Intl.DateTimeFormat("zh-CN", {
			timeZone: "Asia/Shanghai",
			dateStyle: "short",
			timeStyle: "medium"
		});
		const archiveDays = /* @__PURE__ */ ref(7);
		const archiveTrend = computed(() => {
			const overview = state.overview;
			if (!overview?.archive_updated) return null;
			const end = Date.parse(overview.archive_updated);
			const entries = new Map((overview.trend || []).map((row) => [row.day, Number(row.bytes)]));
			const days = Array.from({ length: archiveDays.value }, (_, i) => {
				const day = chinaDate(archiveDays.value - i - 1, end);
				return {
					day,
					bytes: entries.get(day) || 0
				};
			});
			const total = days.reduce((sum, row) => sum + row.bytes, 0);
			const peak = Math.max(...days.map((row) => row.bytes));
			return {
				days,
				total,
				peak,
				scale: Math.max(4, Math.ceil(peak / 4) * 4)
			};
		});
		const stationSource = /* @__PURE__ */ ref("mqtt");
		const jopensStations = /* @__PURE__ */ ref(null);
		const stationLive = computed(() => live.value?.preview === false ? live.value : null);
		const stationKey = ({ station, network, station_group }) => JSON.stringify([
			station,
			network,
			station_group
		]);
		const liveChoices = /* @__PURE__ */ ref(/* @__PURE__ */ new Set());
		const offlineChoices = /* @__PURE__ */ ref(/* @__PURE__ */ new Map());
		const confirmingRemoval = /* @__PURE__ */ ref(false);
		const deletingStation = /* @__PURE__ */ ref(false);
		const removalError = /* @__PURE__ */ ref("");
		function clearStationChoices() {
			liveChoices.value.clear();
			offlineChoices.value.clear();
			confirmingRemoval.value = false;
			removalError.value = "";
		}
		async function deleteOfflineStations() {
			if (!confirmingRemoval.value || deletingStation.value || !stationLive.value) return;
			const selected = [...offlineChoices.value.entries()];
			const { signal } = session;
			deletingStation.value = true;
			removalError.value = "";
			const removed = /* @__PURE__ */ new Set();
			const failures = [];
			try {
				for (const [key, row] of selected) {
					if (signal.aborted || !stationLive.value || !offlineChoices.value.has(key)) continue;
					const query = new URLSearchParams({
						id: row.id,
						seen_ns: row.seen_ns
					});
					try {
						await api(`stations?${query}`, { method: "DELETE" });
						removed.add(row.id);
						offlineChoices.value.delete(key);
					} catch (err) {
						failures.push(row.station + " " + err.message);
					}
				}
				if (!signal.aborted) {
					state.stations = (state.stations || []).filter((row) => !removed.has(row.id));
					if (failures.length) removalError.value = `${failures.length} 个台站删除失败，${failures[0]}`;
				}
			} finally {
				confirmingRemoval.value = false;
				deletingStation.value = false;
				if (!signal.aborted && page.value === "stations" && stationSource.value === "mqtt") load(true, true);
			}
		}
		const chosenKey = (key) => liveChoices.value.has(key) || offlineChoices.value.has(key);
		const isChosen = (row) => chosenKey(stationKey(row));
		const pinnedFirst = (a, b) => Number(isChosen(b)) - Number(isChosen(a));
		function toggleStation(row) {
			if (deletingStation.value) return;
			confirmingRemoval.value = false;
			removalError.value = "";
			const key = stationKey(row);
			if (row.status === "offline") {
				liveChoices.value.clear();
				if (offlineChoices.value.has(key)) offlineChoices.value.delete(key);
				else {
					offlineChoices.value.set(key, row);
					stationPage.value = 1;
				}
				return;
			}
			offlineChoices.value.clear();
			if (liveChoices.value.has(key)) liveChoices.value.delete(key);
			else {
				liveChoices.value.add(key);
				stationPage.value = 1;
			}
		}
		const chosenStations = computed(() => (live.value?.items || []).filter((row) => liveChoices.value.has(stationKey(row))));
		const liveRows = computed(() => {
			const archived = new Map((state.stations || []).map((row) => [stationKey(row), row]));
			return [...live.value?.items || []].sort(pinnedFirst).slice(0, Math.max(10, liveChoices.value.size)).map((row) => ({
				...archived.get(stationKey(row)),
				...row,
				status: "online"
			}));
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
		const { search: stationSearch, filter: stationFilter, page: stationPage, pageSize: stationPageSize, filtered: filteredStations, pages: stationPageCount, shown: shownStationRows } = useStationList(computed(() => {
			const byStation = /* @__PURE__ */ new Map();
			for (const row of state.stations || []) byStation.set(stationKey(row), {
				...row,
				status: stationLive.value ? "offline" : null
			});
			for (const row of stationLive.value?.items || []) {
				const key = stationKey(row);
				const archived = byStation.get(key);
				byStation.set(key, {
					...archived,
					...row,
					seen: Math.max(row.seen, archived?.seen ?? 0),
					status: "online"
				});
			}
			return [...byStation.entries()].sort(([a], [b]) => Number(chosenKey(b)) - Number(chosenKey(a)) || a.localeCompare(b)).map(([, row]) => ({
				...row,
				project_names: projectsForStation(row.station)
			}));
		}), (row) => [
			row.network,
			row.station,
			row.station_group,
			row.channels
		].join("."));
		const rows = computed(() => {
			if (page.value === "stations") return shownStationRows.value;
			if (directoryVisible.value) return directoryRows.value;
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
			const rows = visibleMinutes.value;
			if (rows.length <= 5) return rows.map((row) => row.minute);
			return Array.from({ length: 5 }, (_, i) => rows[Math.round(i * (rows.length - 1) / 4)].minute);
		});
		const ingestLabels = {
			good: "正常",
			warning: "异常或偏高",
			danger: "丢弃报文",
			idle: "无提交",
			missing: "统计缺失"
		};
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
			if (row.dropped > 0 || row.layout_overflow > 0) return {
				color: "danger",
				label: "丢弃报文"
			};
			const warnings = [];
			if (row.empty_payload > 0) warnings.push("空报文");
			if (row.queue_bytes >= queueLimit) warnings.push("写入队列积压");
			if (row.push_max_ms >= waitLimit) warnings.push("入队等待偏高");
			if (row.invalid > 0) warnings.push("解码失败");
			if (submitted > 0 && row.stale >= submitted * .05) warnings.push("时间越界偏多");
			if (typical > 0 && submitted >= typical * 1.5) warnings.push("提交量偏高");
			if (warnings.length) return {
				color: "warning",
				label: warnings.join("、")
			};
			const color = submitted > 0 ? "good" : "idle";
			return {
				color,
				label: ingestLabels[color]
			};
		}
		function healthTimeline(history) {
			const health = ingestHealth.value;
			return minuteTimeline(history, health?.window_end_minute, health?.window_minutes ?? 60);
		}
		const ingestTimeline = computed(() => healthTimeline(ingestHistory.value));
		const ingestBars = computed(() => ingestTimeline.value.map(({ minute, sample }) => sample ? {
			...sample,
			...ingestStatus(sample)
		} : {
			minute,
			color: "missing",
			label: ingestLabels.missing
		}));
		const cacheCurrent = computed(() => ingestHealth.value?.frame_cache?.current);
		const cacheHistory = computed(() => ingestHealth.value?.frame_cache?.history ?? []);
		const cacheTimeline = computed(() => healthTimeline(cacheHistory.value));
		const retentionMetric = {
			id: "retention",
			title: "缓存留存时长",
			format: cacheDuration,
			lines: [[
				"span_seconds",
				"实际留存",
				"#0d9c89"
			]],
			empty: "等待留存记录…"
		};
		const cacheMinute = computed(() => {
			const row = cacheHistory.value[0];
			const minute = Math.floor((cacheCurrent.value?.updated_at ?? 0) / 60) * 60;
			return row && row.minute >= minute - 60 ? row : void 0;
		});
		const cacheUsage = computed(() => cacheCurrent.value?.capacity_bytes ? Math.min(100, 100 * cacheCurrent.value.bytes / cacheCurrent.value.capacity_bytes) : 0);
		const mqttIndicator = computed(() => {
			if (mqttUnavailable.value) return {
				text: "不可用",
				tone: "neutral"
			};
			if (!mqtt.value) return {
				text: "查询中…",
				tone: "neutral"
			};
			if (mqtt.value.ingest_paused) return {
				text: "采集暂停",
				tone: "warning"
			};
			if (mqtt.value.enabled === false) return {
				text: "已暂停",
				tone: "neutral"
			};
			if (mqtt.value.subscribed) return {
				text: "已连接",
				detail: "订阅就绪",
				tone: "good"
			};
			if (mqtt.value.phase === "failed") return {
				text: "连接失败",
				tone: "offline"
			};
			return {
				text: "连接中",
				tone: "warning"
			};
		});
		function size(n) {
			if (n == null) return "—";
			const index = n > 0 ? Math.min(4, Math.floor(Math.log(n) / Math.log(1024))) : 0;
			return `${(n / 1024 ** index).toFixed(index ? 1 : 0)} ${[
				"B",
				"KiB",
				"MiB",
				"GiB",
				"TiB"
			][index]}`;
		}
		function cacheDuration(value) {
			if (value == null) return "—";
			const minutes = Math.floor(value / 60);
			const seconds = value % 60;
			if (minutes >= 100) return [
				Math.floor(minutes / 60),
				minutes % 60,
				seconds
			].map((n) => String(n).padStart(2, "0")).join(":");
			return minutes ? `${minutes} 分 ${seconds} 秒` : `${seconds} 秒`;
		}
		const rate = (n) => Number.isFinite(n) ? size(n) + "/s" : "—";
		const ingestCharts = computed(() => {
			const m = ingestLatest.value;
			const io = diskIO.value;
			const count = formatCount;
			const usage = (used, limit) => Number.isFinite(used) && limit > 0 ? 100 * used / limit : null;
			const ratio = (used, limit) => used + " / " + limit;
			return [
				{
					id: "volume",
					title: "每分钟提交 / 写入",
					format: count,
					lines: [[
						"submitted",
						"每分钟提交",
						blue
					], [
						"written",
						"每分钟写入",
						green
					]]
				},
				{
					id: "loss",
					warning: m.empty_payload > 0 || m.dropped > 0,
					title: "丢弃报文 / 空报文",
					format: count,
					lines: [[
						"dropped",
						"丢弃报文",
						"#da5147"
					], [
						"empty_payload",
						"空报文",
						"#d58a19"
					]],
					danger: ingestAlert.value
				},
				{
					id: "wait",
					bars: true,
					title: "入队等待（最大）",
					format: (n) => n + " ms",
					lines: [[
						"push_max_ms",
						"最大等待",
						blue
					]],
					danger: ingestStall.value
				},
				{
					id: "invalid",
					warning: m.invalid > 0 || m.stale > 0,
					title: "解码失败 / 时间越界",
					format: count,
					lines: [[
						"invalid",
						"解码失败",
						"#d58a19"
					], [
						"stale",
						"时间越界",
						blue
					]]
				},
				{
					id: "queue",
					usage: usage(m.queue_bytes, ingestHealth.value?.queue_capacity),
					title: "写入队列积压",
					format: size,
					lines: [[
						"queue_bytes",
						"队列积压",
						blue
					]],
					value: ratio(size(m.queue_bytes), size(ingestHealth.value?.queue_capacity)),
					note: "内存待写 " + ratio(size(ingestHealth.value?.pending_bytes), size(ingestHealth.value?.buffer_limit))
				},
				{
					id: "sync",
					bars: true,
					title: "SAC 文件保存",
					live: true,
					format: count,
					lines: [[
						"syncs_last_minute",
						"近一分钟保存次数",
						green
					]],
					value: "近 1 分钟 " + count(io?.syncs_last_minute) + " 次",
					note: io && "繁忙时写入周期 " + io.delay_seconds + " 秒"
				},
				{
					id: "handles",
					usage: usage(io?.handles, io?.limit),
					title: "SAC 文件复用",
					live: true,
					format: count,
					lines: [[
						"handles",
						"打开的文件数",
						blue
					]],
					value: ratio(count(io?.handles), count(io?.limit)),
					note: io && io.hits + io.misses ? "复用率 " + (100 * io.hits / (io.hits + io.misses)).toFixed(1) + "%" : ""
				},
				{
					id: "io",
					title: "进程磁盘读写",
					live: true,
					format: rate,
					lines: [[
						"read",
						"磁盘读取",
						blue
					], [
						"write",
						"磁盘写入",
						green
					]],
					empty: io?.sample_ms ? "等待下一次采样…" : "当前系统暂无读写速率"
				}
			].map((chart) => {
				const sample = chart.live ? diskRates.value : m;
				const values = chart.lines.map(([key]) => sample?.[key] == null ? "—" : chart.format(sample[key]));
				const flagged = chart.lines.map(([key]) => (chart.warning || chart.danger) && sample?.[key] > 0);
				return {
					...chart,
					flagged,
					values: chart.value ? [chart.value] : values
				};
			});
		});
		function sampleDisk(after) {
			if (!after) {
				diskSamples.value = [];
				return;
			}
			const minute = Math.floor(Date.now() / 3e3) * 3;
			let rows = diskSamples.value;
			if (!rows.length) try {
				const saved = JSON.parse(sessionStorage.getItem(diskSampleKey));
				if (Array.isArray(saved)) rows = saved.filter((r) => Number.isFinite(r?.minute) && r.sample);
			} catch {}
			const recent = new Map(rows.filter((r) => r.minute > minute - 300 && r.minute <= minute).map((r) => [r.minute, r.sample]));
			const before = Array.from(recent.values()).at(-1);
			const seconds = (after.sample_ms - before?.sample_ms) / 1e3;
			const valid = seconds > 0 && seconds <= 6;
			const perSecond = (key) => valid && Number.isFinite(after[key]) && Number.isFinite(before[key]) && after[key] >= before[key] ? Math.round((after[key] - before[key]) / seconds) : null;
			const sample = {
				...after,
				read: perSecond("read_bytes"),
				write: perSecond("write_bytes")
			};
			if (before && after.sample_ms && before.sample_ms === after.sample_ms) {
				sample.read = before.read;
				sample.write = before.write;
			}
			recent.set(minute, sample);
			diskSamples.value = Array.from({ length: 100 }, (_, i) => {
				const t = minute - 300 + (i + 1) * 3;
				return {
					minute: t,
					sample: recent.get(t)
				};
			});
			try {
				sessionStorage.setItem(diskSampleKey, JSON.stringify(diskSamples.value.filter((r) => r.sample)));
			} catch {}
		}
		function show(value, key) {
			if (key === "missing") return value == null || value < 0 ? "—" : value;
			if (["bytes", "size"].includes(key)) return size(value);
			if (key === "seen" && !value) return "—";
			if (!value && value !== 0) return "—";
			if ([
				"seen",
				"latest",
				"start",
				"modified"
			].includes(key)) return seenFormat.format(new Date(typeof value === "number" ? value * 1e3 : value));
			return value;
		}
		function showCell(row, key) {
			if (key === "latest") return stationTime(row.latest, row.last_sample_ns);
			if (key === "seen") return stationTime(row.seen, row.seen_ns);
			if (key === "project" && row.project_deleted) return `${row.project}（已删除）`;
			if (key === "sample_rates_hz" && row[key]) return `${row[key]} Hz`;
			if (key === "sample_rate_hz") {
				const rate = 1 / row.delta;
				return Number.isFinite(rate) && rate > 0 ? `${Number(rate.toPrecision(6))} Hz` : "—";
			}
			if (key === "recorded_points") return row.missing != null && row.missing >= 0 && row.points >= row.missing ? row.points - row.missing : "—";
			return show(row[key], key);
		}
		const form = /* @__PURE__ */ reactive({
			id: "",
			originalId: "",
			name: "",
			numberEditable: false
		});
		const canSaveProject = computed(() => !!form.id.trim() && !!form.name.trim() && (form.id.trim() !== form.originalId || form.name.trim() !== form.originalName));
		const liveStations = /* @__PURE__ */ shallowRef(null);
		const liveCountLabel = computed(() => liveStations.value?.length + (liveStations.value?.[0]?.jopens ? " 个通道" : " 个台站"));
		const liveNotice = /* @__PURE__ */ ref("");
		const livePaused = /* @__PURE__ */ ref(false);
		const dialogTitle = computed(() => liveStations.value ? `实时波形 · ${liveStations.value.length === 1 ? liveStations.value[0].jopens || liveStations.value[0].station : liveCountLabel.value}（北京时间）` : {
			wave: "SAC 波形（北京时间）",
			"project-delete": "删除项目"
		}[dialog.value] || (form.originalId ? "编辑项目" : "新增项目"));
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
		const stationForm = /* @__PURE__ */ reactive({
			mode: "",
			station: "",
			name: "",
			error: ""
		});
		const stationEditor = /* @__PURE__ */ ref(null);
		const filteredProjectStations = computed(() => {
			const search = projectStationSearch.value.trim().toUpperCase();
			return (projectStations.value ?? []).filter(({ station, name }) => station.toUpperCase().includes(search) || name.toUpperCase().includes(search));
		});
		const { page: projectStationPage, pages: projectStationPageCount, shown: shownProjectStations } = usePagedRows(filteredProjectStations, 25, [projectStationSearch]);
		const filter = /* @__PURE__ */ ref("");
		const fileFrom = /* @__PURE__ */ ref(chinaDate(6));
		const fileTo = /* @__PURE__ */ ref(chinaDate());
		const fileHour = /* @__PURE__ */ ref("");
		const fileHours = Array.from({ length: 24 }, (_, hour) => String(hour).padStart(2, "0"));
		const fileQuery = /* @__PURE__ */ ref({
			q: "",
			from: fileFrom.value,
			to: fileTo.value,
			hour: fileHour.value
		});
		const filePage = /* @__PURE__ */ ref(1);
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
			let requestBytes = 0;
			for (const row of waveChoices.value) {
				const idBytes = row.id.length + 3;
				if (!groups.length || bytes + row.size > 512 * 1024 ** 2 || requestBytes + idBytes > 131062 || groups.at(-1).length >= 1e3) {
					groups.push([]);
					bytes = 0;
					requestBytes = 0;
				}
				groups.at(-1).push(row);
				bytes += row.size;
				requestBytes += idBytes;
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
		const waveInterval = /* @__PURE__ */ ref(40);
		const waveSampling = /* @__PURE__ */ ref("decimate");
		const waveError = /* @__PURE__ */ ref("");
		const waveLoading = /* @__PURE__ */ ref(false);
		const wavePage = /* @__PURE__ */ ref(1);
		const wavePageCount = computed(() => Math.ceil((liveStations.value ?? waveRows.value).length / wavePageSize));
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
		const settingsNavigation = [
			[
				"runtime",
				"运行状态",
				monitor_default
			],
			[
				"storage",
				"存储设置",
				box_default
			],
			[
				"mqtt",
				"MQTT 设置",
				connection_default
			],
			[
				"jopens",
				"JOPENS",
				data_line_default
			],
			[
				"service",
				"服务与账号",
				setting_default
			]
		];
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
			if (!address) return {
				host: "",
				port: "1883",
				tls: false
			};
			const match = address.match(/^(?:(tcp|mqtt|ssl|tls|mqtts|mqtt\+ssl|tcps):\/\/)?(\[[^\]]+\]|[^:/?#@\s]*):(\d+)\/?$/i);
			if (!match) return null;
			return {
				host: match[2] || "127.0.0.1",
				port: match[3],
				tls: !!match[1] && !/^(tcp|mqtt)$/i.test(match[1])
			};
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
		const defaultClientID = computed(() => state.settings?.mqtt_default_client_id ?? "SacManager");
		const collectionStatus = computed(() => {
			if (mqttUnavailable.value || !mqtt.value) return "状态未知";
			if (!mqtt.value.enabled) return "已暂停";
			if (mqtt.value.subscribed) return "运行中";
			return mqtt.value.connected ? "等待订阅" : "等待连接";
		});
		const probe = /* @__PURE__ */ reactive({
			busy: false,
			error: "",
			message: ""
		});
		const settingsStatus = /* @__PURE__ */ reactive({
			service: {
				dirty: false,
				saving: false,
				message: "",
				error: ""
			},
			jopens: { dirty: false },
			storage: {
				dirty: false,
				saving: false,
				message: "",
				error: ""
			},
			archive: {
				dirty: false,
				saving: false,
				message: "",
				error: ""
			},
			mqtt: {
				dirty: false,
				saving: false,
				message: "",
				error: ""
			}
		});
		const initial = location.hash.slice(1);
		const page = /* @__PURE__ */ ref(nav.some((n) => n[0] === initial) ? initial : "overview");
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
				if ((await (await api("settings", {
					method: "PUT",
					headers: { "Content-Type": "application/json" },
					body: JSON.stringify({
						storage,
						revision
					})
				})).json()).resumed) window.location.reload();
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
		const account = /* @__PURE__ */ reactive({
			username: "",
			password: "",
			confirm: "",
			error: "",
			saving: false
		});
		const error = /* @__PURE__ */ ref("");
		const refreshError = /* @__PURE__ */ ref("");
		const loginError = /* @__PURE__ */ ref("");
		const loginPending = /* @__PURE__ */ ref(false);
		const busy = /* @__PURE__ */ ref(false);
		const dialog = /* @__PURE__ */ ref("");
		const dialogMounted = /* @__PURE__ */ ref(false);
		let waveChart, waveChartBox, chartModule, waveRequest, timer, fileTimer, liveRequest, pageRequest, mqttRequest, projectStationsRequest;
		let healthLoading = false;
		let session = new AbortController();
		let fileTracksToday = true;
		async function api(path, options = {}) {
			const signal = options.signal ? AbortSignal.any([session.signal, options.signal]) : session.signal;
			const response = await fetch(`/api/${path}`, {
				...options,
				signal,
				headers: {
					Authorization: authorization.value,
					...options.headers
				}
			});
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
			const signal = statusSignal(parentSignal);
			try {
				const data = await (await api("ingest/health", { signal })).json();
				if (!parentSignal.aborted) {
					sampleDisk(data.disk_io);
					healthUpdated.value = Date.now();
					ingestHealth.value = data;
					ingestHealthUnavailable.value = false;
				}
			} catch {
				if (!parentSignal.aborted) ingestHealthUnavailable.value = true;
			} finally {
				healthLoading = false;
			}
		}
		async function load(refreshLive = true, background = false, requestedPage = filePage.value) {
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
					const read = (path) => api(path, { signal: statusSignal(request.signal) }).then((response) => response.json());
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
					const [result] = await Promise.allSettled([
						overview,
						stations,
						health
					]);
					if (result.status === "rejected") throw result.reason;
				} else if (target === "stations") {
					jopensStations.value?.refreshCounts();
					const [stations, stationProjects] = await Promise.all([api("stations", options).then((response) => response.json()), api("stations/projects", options).then((response) => response.json())]);
					if (!request.signal.aborted) {
						updateStationDetails(stations);
						state.stationProjects = stationProjects;
					}
				} else if (target === "storage") {
					const [storage, settings] = await Promise.all([api("storage", options).then((response) => response.json()), api("settings", options).then((response) => response.json())]);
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
							mqtt_max_past: settings.mqtt_max_past,
							MemoryCache: settings.MemoryCache,
							io_profile: settings.io_profile || "standard",
							mqtt_queue_mib: settings.mqtt_queue_mib,
							jopens_queue_packets: settings.jopens_queue_packets
						});
						settingsStatus.storage.baseline = JSON.stringify(settingsValues("storage"));
					}
					if (!settingsStatus.archive.dirty) {
						Object.assign(settingsForm, {
							archive_targets: (settings.archive_targets ?? []).map((target) => ({ ...target })),
							archivetime: settings.archivetime,
							archive_mib_s: settings.archive_mib_s ?? 0
						});
						settingsStatus.archive.baseline = JSON.stringify(settingsValues("archive"));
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
						offset: (requestedPage - 1) * filePageSize.value,
						sort: fileOrder.value.key,
						order: fileOrder.value.descending ? "desc" : "asc",
						include_total: refreshFileTotal ? "1" : "0"
					})}` : "";
					const pinned = target === "files" && waveChoices.value.length > 0;
					if (pinned) {
						options.method = "POST";
						options.headers = { "Content-Type": "application/json" };
						options.body = JSON.stringify({
							ids: [...waveChoiceIDs.value],
							order: activeOrder.value
						});
					}
					const result = await (await api((pinned ? "files/query" : target) + query, options)).json();
					if (request.signal.aborted) return;
					if (target === "files") {
						if (result.total == null) result.total = state.files?.total;
						else fileTotalUpdatedAt = Date.now();
						filePage.value = requestedPage;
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
			const preview = page.value === "overview";
			try {
				const signal = statusSignal(request.signal);
				const sample = preview && !liveChoices.value.size && !liveStations.value;
				const data = await (await api(sample ? "stations/live?preview=1" : "stations/live", { signal })).json();
				if (request.signal.aborted || sample && (liveChoices.value.size || liveStations.value)) return;
				if (!sample) {
					const online = new Set(data.items.map(stationKey));
					for (const key of liveChoices.value) if (!online.has(key)) liveChoices.value.delete(key);
					for (const key of offlineChoices.value.keys()) if (online.has(key)) {
						offlineChoices.value.delete(key);
						confirmingRemoval.value = false;
					}
					pruneLivePreview(online, false);
				}
				live.value = {
					...data,
					preview
				};
				liveError.value = "";
			} catch (err) {
				if (request.signal.aborted) return;
				live.value = null;
				if (!deletingStation.value) clearStationChoices();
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
			if (directoryVisible.value) return browseDirectory(directoryParts.value);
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
						headers: {
							Authorization: candidate,
							"Content-Type": "application/json"
						},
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
				const response = await fetch("/api/session", {
					headers: { Authorization: candidate },
					signal: AbortSignal.timeout(15e3)
				});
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
					body: JSON.stringify({
						username: account.username,
						password: account.password
					})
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
			Object.assign(account, {
				username: "",
				password: "",
				confirm: "",
				error: ""
			});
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
			for (const status of Object.values(settingsStatus)) Object.assign(status, {
				dirty: false,
				saving: false,
				message: "",
				error: ""
			});
			Object.assign(settingsForm, emptySettingsForm());
			Object.assign(endpoint, parseEndpoint(""));
			mqttAdvanced.value = false;
			hourReview.value = null;
			settingsSection.value = "runtime";
			savingProject.value = false;
			savingProjectStation.value = false;
			waveChoices.value = [];
			waveRows.value = [];
			filePage.value = 1;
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
				const body = originalId ? {
					name: form.name,
					new_id: id
				} : {
					name: form.name,
					create_only: true
				};
				await api(`projects/${encodeURIComponent(originalId || id)}`, {
					method: "PUT",
					headers: { "Content-Type": "application/json" },
					body: JSON.stringify(body)
				});
				if (requestSession.signal.aborted) return;
				if (originalId && id !== originalId && fileQuery.value.project === originalId) {
					fileQuery.value = {
						...fileQuery.value,
						project: id
					};
					filePage.value = 1;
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
				const stations = await (await api(`projects/${encodeURIComponent(id)}/stations`, { signal: request.signal })).json();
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
			Object.assign(stationForm, {
				mode: station ? "edit" : "add",
				station: station?.station ?? "",
				originalName: station?.name ?? "",
				name: station?.name ?? "",
				error: ""
			});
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
			Object.assign(form, {
				id: row?.id ?? "",
				originalId: row?.id ?? "",
				originalName: row?.name ?? "",
				name: row?.name ?? "",
				numberEditable: !!row?.number_editable
			});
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
		const fileOrder = /* @__PURE__ */ ref({
			key: "start",
			descending: true
		});
		const directoryOrder = /* @__PURE__ */ ref({
			key: "name",
			descending: false
		});
		const selectedOrder = /* @__PURE__ */ ref(null);
		const activeOrder = computed(() => selectedOrder.value ?? (directoryVisible.value ? directoryOrder.value : fileOrder.value));
		const directoryColumns = columns.files.filter(([key]) => key !== "project");
		const listColumns = computed(() => directoryVisible.value ? directoryColumns : columns[page.value]);
		const nameOrder = new Intl.Collator("zh-CN", { numeric: true });
		const directoryMatches = computed(() => {
			const term = directoryQuery.value.trim().toLowerCase();
			const matches = term ? directoryEntries.value.filter((item) => item.name.toLowerCase().includes(term)) : directoryEntries.value;
			if (!waveChoices.value.length) return matches;
			const selected = [], others = [];
			for (const item of matches) if (waveChoiceIDs.value.has(item.id)) selected.push(item);
			else others.push(item);
			if (selectedOrder.value) selected.sort(compareDirectory(selectedOrder.value));
			return selected.concat(others);
		});
		const { page: directoryPage, pages: directoryPages, shown: directoryRows, pageSize: directoryLimit } = usePagedRows(directoryMatches, 100, [directoryQuery]);
		let directoryRequest;
		function compareDirectory({ key, descending }) {
			const direction = descending ? -1 : 1;
			return (a, b) => {
				if (a.folder !== b.folder) return a.folder ? -1 : 1;
				const byName = nameOrder.compare(a.name, b.name);
				if (key === "name") return direction * byName;
				if (a.folder) return byName;
				const left = a[key], right = b[key];
				if (left == null || right == null) return (left == null) - (right == null) || byName;
				const difference = typeof left === "string" ? nameOrder.compare(left, right) : left - right;
				return direction * difference || byName;
			};
		}
		function sortFiles(key) {
			const current = activeOrder.value;
			const order = {
				key,
				descending: current.key === key ? !current.descending : ![
					"name",
					"project",
					"station",
					"channel"
				].includes(key)
			};
			if (waveChoices.value.length) selectedOrder.value = order;
			else if (directoryVisible.value) {
				directoryOrder.value = order;
				directoryEntries.value = [...directoryEntries.value].sort(compareDirectory(order));
			} else fileOrder.value = order;
			if (directoryVisible.value) directoryPage.value = 1;
			else load(false, false, 1);
		}
		function switchFileView(directory) {
			if (directory === directoryVisible.value) return;
			waveChoices.value = [];
			directoryVisible.value = directory;
			if (directory) browseDirectory([], "");
			else load(false);
		}
		async function browseDirectory(path, location = directoryTarget.value) {
			directoryRequest?.abort();
			directoryRequest = new AbortController();
			const { signal } = directoryRequest;
			directoryLoading.value = true;
			directoryError.value = "";
			const refresh = path === directoryParts.value && location === directoryTarget.value;
			directoryTarget.value = location;
			directoryParts.value = path;
			if (!refresh) {
				directoryQuery.value = "";
				directoryPage.value = 1;
				directoryEntries.value = [];
			}
			try {
				const result = await (await api("files/directory?" + new URLSearchParams({
					path: path.join("/") || ".",
					target: location,
					details: "1"
				}), { signal })).json();
				if (signal.aborted) return;
				directoryTargets.value = result.targets;
				directoryCount.value = result.files.length;
				const entries = [...result.folders.map((name) => ({
					name,
					folder: true
				})), ...result.files.map((file) => ({
					...file,
					folder: false,
					start: file.start ? Date.parse(file.start) / 1e3 : null,
					sample_rate_hz: file.delta > 0 ? 1 / file.delta : null,
					recorded_points: file.missing == null ? null : file.points - file.missing
				}))].sort(compareDirectory(directoryOrder.value));
				directoryEntries.value = entries;
			} catch (err) {
				if (!signal.aborted) {
					directoryEntries.value = [];
					directoryError.value = err.message;
				}
			} finally {
				if (!signal.aborted) directoryLoading.value = false;
			}
		}
		onBeforeUnmount(() => directoryRequest?.abort());
		watch(directoryVisible, (visible) => {
			if (!visible) {
				directoryRequest?.abort();
				directoryEntries.value = [];
				waveChoices.value = [];
			}
		});
		watch([
			page,
			authorization,
			recovery
		], () => {
			directoryVisible.value = false;
			directoryTargets.value = [];
		});
		function searchFiles() {
			if (!fileFrom.value || !fileTo.value || fileFrom.value > fileTo.value || Date.parse(fileTo.value) - Date.parse(fileFrom.value) > 2592e6) {
				error.value = "请选择有效的日期范围，单次最多 31 天。";
				return;
			}
			waveChoices.value = [];
			fileQuery.value = {
				...fileQuery.value,
				q: filter.value,
				from: fileFrom.value,
				to: fileTo.value,
				hour: fileHour.value
			};
			fileTracksToday = fileFrom.value === chinaDate(6) && fileTo.value === chinaDate();
			filePage.value = 1;
			state.files = null;
			load();
		}
		function changeFilePage(number) {
			if (!busy.value && number !== filePage.value) load(false, false, number);
		}
		function setPageSize(count) {
			if (directoryVisible.value) {
				directoryLimit.value = count;
				return;
			}
			if (page.value !== "files") {
				stationPageSize.value = count;
				return;
			}
			filePageSize.value = count;
			filePage.value = 1;
			state.files = null;
			load();
		}
		function showProjectFiles(project) {
			fileQuery.value = {
				...fileQuery.value,
				project
			};
			state.files = null;
			waveChoices.value = [];
			if (page.value === "files") {
				filePage.value = 1;
				load();
			} else navigate("files");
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
			const rows = batches.value[batchIndex.value];
			const request = new AbortController();
			batchRequest = request;
			batchError.value = "";
			downloadingFiles.value = true;
			try {
				const suffix = batches.value.length > 1 ? `-${batchIndex.value + 1}` : "";
				if ((rows.length === 1 ? await saveDownload(`files/${rows[0].id}/download`, rows[0].name, { signal: request.signal }) : await saveDownload("files/batch-download", `SAC-files${suffix}.zip`, {
					signal: request.signal,
					method: "POST",
					headers: { "Content-Type": "application/json" },
					body: JSON.stringify({ ids: rows.map((row) => row.id) })
				})) && batchRequest === request) batchIndex.value++;
			} finally {
				if (batchRequest === request) {
					batchRequest = null;
					downloadingFiles.value = false;
				}
			}
		}
		async function testMQTT() {
			const active = session;
			Object.assign(probe, {
				busy: true,
				message: "",
				error: ""
			});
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
		function fillCollectionDefaults() {
			Object.assign(settingsForm, {
				io_profile: "standard",
				MemoryCache: 1024,
				mqtt_queue_mib: 128,
				jopens_queue_packets: 4096,
				mqtt_max_past: "720h"
			});
			markSettingsDirty("storage");
		}
		function settingsValues(section) {
			if (section === "service") return { ...serviceForm };
			if (section === "archive") return {
				archive_targets: settingsForm.archive_targets.map((target) => ({
					...target,
					min_free_gib: Number(target.min_free_gib) || 0
				})),
				archivetime: settingsForm.archivetime,
				archive_mib_s: Number(settingsForm.archive_mib_s)
			};
			if (section === "storage") return {
				storage: settingsForm.storage,
				mqtt_max_past: settingsForm.mqtt_max_past,
				MemoryCache: Number(settingsForm.MemoryCache),
				io_profile: settingsForm.io_profile,
				mqtt_queue_mib: Number(settingsForm.mqtt_queue_mib),
				jopens_queue_packets: Number(settingsForm.jopens_queue_packets)
			};
			return {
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
			if (section === "storage") return !settingsStatus.archive.saving && [
				"storage",
				"mqtt_max_past",
				"MemoryCache",
				"mqtt_queue_mib",
				"jopens_queue_packets"
			].every((key) => String(settingsForm[key] ?? "").trim());
			if (section === "archive") return !settingsStatus.storage.saving && settingsForm.archivetime.trim() && String(settingsForm.archive_mib_s ?? "").trim() && settingsForm.archive_targets.every((target) => target.id.trim() && target.path.trim());
			return !!mqttTopics.value.length && !!settingsForm.mqtt_keep_alive_seconds && !!settingsForm.mqtt_reconnect_seconds && (mqttAdvanced.value || !endpoint.host.trim() || !!endpoint.port);
		}
		function markSettingsDirty(section) {
			if (section === "mqtt") probe.message = probe.error = "";
			if (!settingsStatus[section].dirty) settingsStatus[section].revision = state.settings?.revision;
			const status = settingsStatus[section];
			Object.assign(status, {
				dirty: true,
				message: "",
				error: ""
			});
			nextTick(() => {
				if (status.dirty) status.dirty = JSON.stringify(settingsValues(section)) !== status.baseline;
			});
		}
		async function toggleArchivePause(target) {
			const status = settingsStatus.archive;
			if (status.saving || state.storage.archive_targets_pending) return;
			if (status.dirty) return window.alert("请先保存或撤销存储设置中未保存的归档修改。");
			const { archive_targets, revision } = state.settings;
			const selected = archive_targets?.find((t) => t.id === target.id && t.path === target.path);
			if (!selected || !!selected.paused !== !!target.paused) return window.alert("归档配置已变化，请刷新后重试。");
			const prompt = target.paused ? "恢复后会继续转存和清理缺失文件的索引。请确认磁盘已挂载并完成数据核对。" : "新小时将跳过此位置。请等运行状态显示“已暂停”后再维护磁盘。";
			if (!window.confirm(`${target.paused ? "恢复" : "暂停"}归档位置 ${target.id}？\n${target.path}\n${prompt}`)) return;
			const requestSession = session;
			status.saving = true;
			try {
				const targets = archive_targets.map((t) => t === selected ? {
					...t,
					paused: !t.paused
				} : t);
				const result = await (await api("settings", {
					method: "PUT",
					headers: { "Content-Type": "application/json" },
					body: JSON.stringify({
						revision,
						archive_targets: targets
					})
				})).json();
				if (requestSession.signal.aborted) return;
				for (const draft of Object.values(settingsStatus)) if (draft.dirty && draft.revision === revision) draft.revision = result.revision;
				await load(false);
			} catch (e) {
				if (!requestSession.signal.aborted) window.alert(e.message);
			} finally {
				if (!requestSession.signal.aborted) status.saving = false;
			}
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
					body: JSON.stringify({
						id: target.id,
						token: target.volume_token
					})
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
			Object.assign(status, {
				saving: true,
				message: "",
				error: ""
			});
			const values = settingsValues(section);
			try {
				const risk = {
					database: "数据库路径",
					storage: "本地缓冲路径",
					listen: "监听地址"
				};
				const changed = Object.keys(risk).filter((key) => key in values && values[key].trim() !== state.settings[key]);
				if (changed.length) {
					const lines = changed.map((key) => risk[key] + "：" + state.settings[key] + " → " + values[key].trim());
					if (changed.includes("listen")) lines.push("请确认新端口可访问，修改后请使用新地址。");
					if (changed.some((key) => key !== "listen")) lines.push("切换路径不会迁移旧数据，采集可能短暂中断。");
					if (!window.confirm([...lines, "确认应用这些修改？"].join("\n"))) return;
				}
				if (section === "mqtt" && values.mqtt_broker && values.mqtt_broker !== state.settings.mqtt_broker && !values.mqtt_password) throw new Error("更换 Broker 时请重新输入 MQTT 密码。");
				values.revision = status.revision;
				const result = await (await api("settings", {
					method: "PUT",
					headers: { "Content-Type": "application/json" },
					body: JSON.stringify(values)
				})).json();
				if (requestSession.signal.aborted) return;
				for (const draft of Object.values(settingsStatus)) if (draft.dirty && draft.revision === values.revision) draft.revision = result.revision;
				if (section === "mqtt") {
					settingsForm.mqtt_password = "";
					probe.message = probe.error = "";
					await loadMQTT();
				}
				const cacheMessage = result.frame_cache_pending ? "波形缓存容量正在更新。" : result.frame_cache_applied ? "波形缓存容量已生效。" : "";
				const archiveMessage = section === "archive" ? result.archive_targets_pending ? "归档位置已提交在线切换。" : result.archive_targets_applied ? "归档位置已生效。" : "" : "";
				const address = section === "service" && values.listen !== state.settings.listen ? " 请通过新监听地址访问管理台。" : "";
				Object.assign(status, {
					dirty: false,
					message: "已保存。" + cacheMessage + archiveMessage + address
				});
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
			settingsForm.archive_targets.push({
				id: `nas-${number}`,
				path: "",
				min_free_gib: 0
			});
			markSettingsDirty("archive");
		}
		function removeArchiveTarget(index) {
			settingsForm.archive_targets.splice(index, 1);
			markSettingsDirty("archive");
		}
		function openHourReview(review) {
			hourReview.value = review;
			settingsSection.value = "jopens";
			navigate("storage");
			window.scrollTo(0, 0);
		}
		function toggleWaveChoice(row) {
			if (waveChoiceIDs.value.has(row.id)) waveChoices.value = waveChoices.value.filter((choice) => choice.id !== row.id);
			else waveChoices.value = [...waveChoices.value, row];
			if (!directoryVisible.value) load(false, false, 1);
		}
		function clearFileSelection() {
			waveChoices.value = [];
			if (!directoryVisible.value) load(false, false, 1);
		}
		watch([
			page,
			authorization,
			stationSource
		], clearStationChoices);
		watch([stationSearch, stationFilter], () => {
			if (offlineChoices.value.size && !deletingStation.value) clearStationChoices();
		});
		function previewLive(stations) {
			liveStations.value = stations;
			livePaused.value = false;
			preview([]);
		}
		function pruneLivePreview(online, jopens) {
			const current = liveStations.value;
			if (!current || Boolean(current[0].jopens) !== jopens || dialog.value !== "wave") return;
			const remaining = current.filter((row) => online.has(jopens ? row.jopens : stationKey(row)));
			if (remaining.length === current.length) return;
			if (!remaining.length) {
				dialog.value = "";
				return;
			}
			liveStations.value = remaining;
			wavePage.value = Math.min(wavePage.value, wavePageCount.value);
		}
		watch([
			liveStations,
			livePaused,
			dialog,
			wavePage
		], ([stations, paused, mode, pageNo], previous, cleanup) => {
			if (!stations || mode !== "wave") return;
			if (previous[3] !== pageNo || previous[0] !== stations) {
				const keys = new Set(stations.map((row) => row.jopens || stationKey(row)));
				waveTraces.value = paused ? waveTraces.value.filter((t) => keys.has(t.liveKey)) : [];
				waveError.value = liveNotice.value = "";
			}
			if (paused) return;
			const visible = stations.slice((pageNo - 1) * wavePageSize, pageNo * wavePageSize);
			const controller = new AbortController();
			const { signal } = controller;
			let refresh;
			cleanup(() => {
				controller.abort();
				clearTimeout(refresh);
				waveLoading.value = false;
			});
			async function update() {
				try {
					waveLoading.value = !waveTraces.value.length && !waveError.value;
					const traces = [], notices = [];
					for (const { network, station_group, station, jopens } of visible) {
						const query = new URLSearchParams(jopens ? { jopens } : {
							network,
							station_group,
							station
						});
						const duplicate = visible.some((r) => r.station === station && (r.network !== network || r.station_group !== station_group));
						const name = jopens || (duplicate ? [
							network,
							station_group,
							station
						].join("/") : station);
						try {
							const data = await (await api(`stations/live/waveform?${query}`, { signal: statusSignal(signal) })).json();
							if (signal.aborted) return;
							if (!data.length) notices.push(name + " 近 60 秒暂无已写入的波形");
							for (const { header, trace } of data) traces.push({
								header,
								trace,
								row: {
									station: name,
									channel: header.channel,
									jopens
								},
								liveKey: jopens || stationKey({
									network,
									station_group,
									station
								})
							});
						} catch (err) {
							if (signal.aborted) return;
							notices.push(name + " " + err.message);
						}
					}
					waveTraces.value = traces;
					waveError.value = traces.length ? "" : notices.join("；");
					liveNotice.value = traces.length ? notices.join("；") : "";
				} finally {
					if (!signal.aborted) {
						waveLoading.value = false;
						refresh = setTimeout(update, 2e3);
					}
				}
			}
			update();
		});
		function preview(rows) {
			waveRows.value = rows;
			wavePage.value = 1;
			dialog.value = "wave";
		}
		async function loadWave(retryID = null) {
			const offset = (wavePage.value - 1) * wavePageSize;
			const rows = waveRows.value.slice(offset, offset + wavePageSize);
			const targets = retryID === null ? rows : rows.filter((row) => row.id === retryID);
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
			const query = new URLSearchParams({
				interval_ms: waveInterval.value,
				sampling: waveSampling.value
			});
			try {
				for (const row of targets) try {
					const data = await (await api(`files/${row.id}/waveform?${query}`, { signal: request.signal })).json();
					results.set(row.id, {
						...data,
						row
					});
				} catch (err) {
					if (request.signal.aborted) return;
					results.set(row.id, {
						row,
						error: err.message
					});
				}
				if (!request.signal.aborted) {
					const ordered = rows.map((row) => results.get(row.id)).filter(Boolean);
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
				chartModule ||= __vitePreload(() => import("./wave-chart.js"), []);
				const { createWaveChart } = await chartModule;
				if (waveBox.value !== box || !waveTraces.value.length || dialog.value !== "wave") return;
				if (waveChartBox !== box) {
					disposeWaveChart();
					waveChart = createWaveChart(box);
					waveChartBox = box;
				}
				waveChart.resize();
				waveChart.draw(waveTraces.value, waveNormalization.value, waveGain.value, waveRows.value);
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
			liveStations.value = null;
			waveError.value = "";
			waveRequest?.abort();
			waveTraces.value = [];
			waveFailures.value = [];
			disposeWaveChart();
		});
		watch([
			dialog,
			waveRows,
			wavePage,
			waveInterval,
			waveSampling
		], () => {
			if (dialog.value === "wave" && !liveStations.value) loadWave();
		});
		watch([
			waveTraces,
			waveNormalization,
			waveGain
		], drawWave, { flush: "post" });
		const resize = () => {
			if (waveChart) drawWave();
		};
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
			}, 3e3);
			onCleanup(() => clearInterval(poll));
		}, { immediate: true });
		watch(() => page.value === "stations" && stationSource.value === "mqtt" && !!authorization.value && !recovery.value, (active, _, onCleanup) => {
			if (!active) return;
			const poll = setInterval(() => {
				if (!liveRequest) loadLive(true);
				if (!busy.value && !pageRequest) load(false, true);
			}, 3e3);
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
				filePage.value = 1;
				state.files = null;
			}
			if (name === "stations") {
				stationPage.value = 1;
				stationSource.value = "mqtt";
			}
			load();
		});
		watch(waveChoices, (choices) => {
			if (!choices.length) selectedOrder.value = null;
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
				if (!authorization.value || page.value !== "files" || directoryVisible.value || busy.value || pageRequest) return;
				if (fileTracksToday && filePage.value === 1 && fileQuery.value.to !== chinaDate()) {
					const { from, to } = fileQuery.value;
					if (fileFrom.value === from) fileFrom.value = chinaDate(6);
					if (fileTo.value === to) fileTo.value = chinaDate();
					fileQuery.value = {
						...fileQuery.value,
						from: chinaDate(6),
						to: chinaDate()
					};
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
			return !authorization.value ? (openBlock(), createElementBlock("main", _hoisted_1, [createBaseVNode("form", {
				class: "login-box",
				"aria-labelledby": "login-heading",
				novalidate: "",
				onSubmit: withModifiers(startSession, ["prevent"])
			}, [
				_cache[104] || (_cache[104] = createBaseVNode("div", { class: "login-brand" }, [createBaseVNode("span", {
					class: "wave-mark",
					"aria-hidden": "true"
				}, [createBaseVNode("span")]), createBaseVNode("div", null, [createBaseVNode("h1", { id: "login-heading" }, "Sac Manager"), createBaseVNode("p", null, "地动仪数据采集系统")])], -1)),
				createBaseVNode("div", _hoisted_2, [
					createBaseVNode("div", _hoisted_3, [_cache[100] || (_cache[100] = createBaseVNode("label", { for: "admin-username" }, "用户名", -1)), createVNode(unref(ElInput), {
						id: "admin-username",
						modelValue: usernameInput.value,
						"onUpdate:modelValue": _cache[0] || (_cache[0] = ($event) => usernameInput.value = $event),
						autocomplete: "username",
						disabled: loginPending.value,
						required: ""
					}, null, 8, ["modelValue", "disabled"])]),
					createBaseVNode("div", _hoisted_4, [_cache[101] || (_cache[101] = createBaseVNode("label", { for: "admin-password" }, "密码", -1)), createVNode(unref(ElInput), {
						id: "admin-password",
						modelValue: passwordInput.value,
						"onUpdate:modelValue": _cache[1] || (_cache[1] = ($event) => passwordInput.value = $event),
						type: "password",
						"show-password": "",
						autocomplete: "current-password",
						disabled: loginPending.value,
						required: ""
					}, null, 8, ["modelValue", "disabled"])]),
					firstLogin.value ? (openBlock(), createElementBlock(Fragment, { key: 0 }, [createBaseVNode("div", _hoisted_5, [_cache[102] || (_cache[102] = createBaseVNode("label", { for: "new-password" }, "新密码", -1)), createVNode(unref(ElInput), {
						id: "new-password",
						modelValue: newPassword.value,
						"onUpdate:modelValue": _cache[2] || (_cache[2] = ($event) => newPassword.value = $event),
						type: "password",
						"show-password": "",
						autocomplete: "new-password",
						required: ""
					}, null, 8, ["modelValue"])]), createBaseVNode("div", _hoisted_6, [_cache[103] || (_cache[103] = createBaseVNode("label", { for: "confirm-password" }, "确认新密码", -1)), createVNode(unref(ElInput), {
						id: "confirm-password",
						modelValue: confirmPassword.value,
						"onUpdate:modelValue": _cache[3] || (_cache[3] = ($event) => confirmPassword.value = $event),
						type: "password",
						autocomplete: "new-password",
						required: ""
					}, null, 8, ["modelValue"])])], 64)) : createCommentVNode("", true)
				]),
				loginError.value ? (openBlock(), createElementBlock("p", _hoisted_7, toDisplayString(loginError.value), 1)) : createCommentVNode("", true),
				createVNode(unref(ElButton), {
					class: "login-submit",
					type: "primary",
					"native-type": "submit",
					loading: loginPending.value
				}, {
					default: withCtx(() => [createTextVNode(toDisplayString(firstLogin.value ? "修改密码并登录" : "登录"), 1)]),
					_: 1
				}, 8, ["loading"])
			], 32)])) : recovery.value ? (openBlock(), createElementBlock("main", _hoisted_8, [createBaseVNode("section", _hoisted_9, [
				createBaseVNode("header", null, [_cache[106] || (_cache[106] = createBaseVNode("strong", null, "Sac Manager", -1)), createVNode(unref(ElButton), {
					text: "",
					disabled: recoverySaving.value,
					onClick: logout
				}, {
					default: withCtx(() => [..._cache[105] || (_cache[105] = [createTextVNode("退出登录", -1)])]),
					_: 1
				}, 8, ["disabled"])]),
				_cache[108] || (_cache[108] = createBaseVNode("h1", { id: "recovery-heading" }, "采集和归档已暂停", -1)),
				createBaseVNode("p", _hoisted_10, toDisplayString(recovery.value.error), 1),
				_cache[109] || (_cache[109] = createBaseVNode("h2", null, "存储设置", -1)),
				createBaseVNode("p", null, [_cache[107] || (_cache[107] = createTextVNode("本地缓冲目录 ", -1)), createBaseVNode("code", null, toDisplayString(recovery.value.storage), 1)]),
				recovery.value.retry_only ? (openBlock(), createElementBlock("p", _hoisted_11, "请先恢复磁盘写入，再重试。重试沿用原存储配置，不会重新绑定目录或清理索引。")) : (openBlock(), createElementBlock("p", _hoisted_12, "请确认当前挂载正确。保存后将使用这个目录恢复采集和归档，自动清理本地已缺失文件的索引。即使目录为空也能启用。旧盘文件和已归档数据会保留。")),
				recoveryError.value ? (openBlock(), createElementBlock("p", _hoisted_13, toDisplayString(recoveryError.value), 1)) : createCommentVNode("", true),
				recoverySaving.value ? (openBlock(), createElementBlock("p", _hoisted_14, "正在恢复服务，请保持页面打开。")) : createCommentVNode("", true),
				createVNode(unref(ElButton), {
					class: "save-button",
					type: "primary",
					loading: recoverySaving.value,
					onClick: savePausedStorage
				}, {
					default: withCtx(() => [createTextVNode(toDisplayString(recovery.value.retry_only ? "重试恢复" : "保存存储设置"), 1)]),
					_: 1
				}, 8, ["loading"])
			])])) : (openBlock(), createElementBlock("div", _hoisted_15, [
				createBaseVNode("aside", _hoisted_16, [
					_cache[111] || (_cache[111] = createBaseVNode("div", { class: "brand" }, [createBaseVNode("span", {
						class: "wave-mark",
						"aria-hidden": "true"
					}, [createBaseVNode("span")]), createBaseVNode("div", null, [createBaseVNode("strong", null, "Sac Manager"), createBaseVNode("small", null, "地动仪数据采集系统")])], -1)),
					createBaseVNode("nav", _hoisted_17, [(openBlock(), createElementBlock(Fragment, null, renderList(nav, ([key, label, icon]) => {
						return createBaseVNode("button", {
							key,
							class: normalizeClass({ active: page.value === key }),
							"aria-current": page.value === key ? "page" : void 0,
							onClick: ($event) => navigate(key)
						}, [(openBlock(), createBlock(resolveDynamicComponent(icon), {
							class: "nav-icon",
							"aria-hidden": "true"
						})), createTextVNode(toDisplayString(label), 1)], 10, _hoisted_18);
					}), 64))]),
					createBaseVNode("button", {
						class: "signout",
						onClick: logout
					}, [createVNode(unref(switch_button_default), {
						class: "nav-icon",
						"aria-hidden": "true"
					}), _cache[110] || (_cache[110] = createTextVNode("退出登录", -1))])
				]),
				createBaseVNode("main", _hoisted_19, [createBaseVNode("header", _hoisted_20, [
					createBaseVNode("span", _hoisted_21, [
						_cache[112] || (_cache[112] = createTextVNode("数据系统 ", -1)),
						_cache[113] || (_cache[113] = createBaseVNode("span", { "aria-hidden": "true" }, "/", -1)),
						_cache[114] || (_cache[114] = createTextVNode(" ", -1)),
						createBaseVNode("strong", null, toDisplayString(title.value), 1)
					]),
					createVNode(unref(BeijingTime)),
					createBaseVNode("button", {
						class: "refresh",
						onClick: refreshPage,
						disabled: busy.value || liveLoading.value
					}, [createVNode(unref(refresh_right_default), { "aria-hidden": "true" }), createTextVNode(toDisplayString(busy.value || liveLoading.value ? "刷新中…" : "刷新"), 1)], 8, _hoisted_22)
				]), createBaseVNode("section", _hoisted_23, [
					createBaseVNode("div", _hoisted_24, [createBaseVNode("h1", null, toDisplayString(title.value), 1), page.value === "projects" ? (openBlock(), createBlock(unref(ElButton), {
						key: 0,
						icon: unref(plus_default),
						type: "primary",
						onClick: _cache[4] || (_cache[4] = ($event) => openProject(null))
					}, {
						default: withCtx(() => [..._cache[115] || (_cache[115] = [createTextVNode("新增项目", -1)])]),
						_: 1
					}, 8, ["icon"])) : createCommentVNode("", true)]),
					error.value || refreshError.value ? (openBlock(), createElementBlock("div", _hoisted_25, toDisplayString(error.value || refreshError.value), 1)) : createCommentVNode("", true),
					page.value === "overview" ? (openBlock(), createElementBlock(Fragment, { key: 1 }, [
						ingestHealth.value?.ingest_pause ? (openBlock(), createElementBlock("p", _hoisted_26, [_cache[116] || (_cache[116] = createBaseVNode("strong", null, "采集已暂停", -1)), createTextVNode("　" + toDisplayString(ingestHealth.value.ingest_pause) + "。归档转存继续运行，空间恢复后自动采集。 ", 1)])) : createCommentVNode("", true),
						ingestHealth.value?.storage_alerts?.length ? (openBlock(), createElementBlock("p", _hoisted_27, [_cache[117] || (_cache[117] = createBaseVNode("strong", null, "存储空间不足", -1)), createTextVNode("　" + toDisplayString(ingestHealth.value.storage_alerts.map((a) => a.name + "可用 " + size(a.available)).join("，")), 1)])) : createCommentVNode("", true),
						ingestAlert.value ? (openBlock(), createElementBlock("p", _hoisted_28, " 采集告警：本分钟丢弃 " + toDisplayString(ingestLatest.value.dropped ?? 0) + " 条报文（队列满/写入失败），请查看下方「采集健康」。 ", 1)) : createCommentVNode("", true),
						createBaseVNode("div", _hoisted_29, [
							createBaseVNode("article", _hoisted_30, [createBaseVNode("button", {
								class: "online-metric",
								onClick: _cache[5] || (_cache[5] = ($event) => navigate("stations"))
							}, [createBaseVNode("span", _hoisted_31, [
								createVNode(unref(circle_check_default), {
									class: "metric-icon",
									"aria-hidden": "true"
								}),
								_cache[118] || (_cache[118] = createTextVNode("在线台站", -1)),
								createVNode(unref(arrow_right_default), {
									class: "station-arrow",
									"aria-hidden": "true"
								})
							]), createBaseVNode("span", _hoisted_32, [createTextVNode(toDisplayString(unref(formatCount)(live.value?.online)) + " ", 1), _cache[119] || (_cache[119] = createBaseVNode("small", null, "台", -1))])])]),
							createBaseVNode("article", null, [createBaseVNode("div", _hoisted_33, [createVNode(unref(link_default), {
								class: "metric-icon",
								"aria-hidden": "true"
							}), _cache[120] || (_cache[120] = createTextVNode("MQTT 运行状态", -1))]), createBaseVNode("div", {
								class: normalizeClass(["metric-value mqtt-metric", mqttIndicator.value.tone]),
								role: "status"
							}, [createTextVNode(toDisplayString(mqttIndicator.value.text) + " ", 1), mqttIndicator.value.detail ? (openBlock(), createElementBlock("small", _hoisted_34, toDisplayString(mqttIndicator.value.detail), 1)) : createCommentVNode("", true)], 2)]),
							(openBlock(true), createElementBlock(Fragment, null, renderList(cards.value, ([label, value, unit, icon]) => {
								return openBlock(), createElementBlock("article", { key: label }, [createBaseVNode("div", _hoisted_35, [(openBlock(), createBlock(resolveDynamicComponent(icon), {
									class: "metric-icon",
									"aria-hidden": "true"
								})), createTextVNode(toDisplayString(label), 1)]), createBaseVNode("div", _hoisted_36, [createTextVNode(toDisplayString(value ?? "—") + " ", 1), createBaseVNode("small", null, toDisplayString(unit), 1)])]);
							}), 128))
						]),
						ingestHealthUnavailable.value && healthUpdated.value ? (openBlock(), createElementBlock("p", _hoisted_37, "采集统计暂不可用，以下显示 " + toDisplayString(unref(statusClock).format(healthUpdated.value)) + " 的数据。", 1)) : createCommentVNode("", true),
						createBaseVNode("article", _hoisted_38, [
							createBaseVNode("section", { class: normalizeClass(["panel volume-panel", { "ingest-alert": ingestAlert.value }]) }, [createBaseVNode("div", _hoisted_39, [createBaseVNode("h2", _hoisted_40, [
								createVNode(unref(data_line_default), { "aria-hidden": "true" }),
								_cache[121] || (_cache[121] = createTextVNode("采集健康 ", -1)),
								createBaseVNode("span", _hoisted_41, "每 " + toDisplayString(unref(3)) + " 秒更新", 1)
							]), ingestHealth.value?.ingest_pause ? (openBlock(), createElementBlock("span", _hoisted_42, "采集暂停")) : (openBlock(), createElementBlock("span", {
								key: 1,
								class: normalizeClass(["badge", ingestAlert.value ? "offline" : ingestStall.value || ingestMissing.value || ingestHealthUnavailable.value || ingestLatest.value.empty_payload > 0 ? "warning" : ingestLatest.value.submitted ? "good" : "neutral"]),
								role: "status"
							}, toDisplayString(ingestHealthUnavailable.value ? "统计暂不可用" : ingestAlert.value ? "告警：正在丢弃数据" : ingestStall.value ? "注意：归档落后" : ingestMissing.value ? "统计缺失" : ingestLatest.value.empty_payload > 0 ? "收到空报文" : ingestLatest.value.submitted ? "正常" : ingestLatest.value.minute != null ? "无提交" : "等待统计"), 3))]), visibleMinutes.value.length ? (openBlock(), createElementBlock(Fragment, { key: 0 }, [
								createBaseVNode("div", _hoisted_43, [createBaseVNode("strong", null, [_cache[122] || (_cache[122] = createTextVNode("每分钟提交量 ", -1)), ingestPeak.value ? (openBlock(), createElementBlock("small", _hoisted_44, "峰值 " + toDisplayString(unref(formatCount)(ingestPeak.value)), 1)) : createCommentVNode("", true)]), createBaseVNode("div", _hoisted_45, [(openBlock(), createElementBlock(Fragment, null, renderList([
									15,
									30,
									60
								], (n) => {
									return createBaseVNode("button", {
										key: n,
										"aria-pressed": trendMinutes.value === n,
										onClick: ($event) => trendMinutes.value = n
									}, toDisplayString(n) + " 分钟", 9, _hoisted_46);
								}), 64))])]),
								createBaseVNode("div", _hoisted_47, [
									createBaseVNode("div", _hoisted_48, [(openBlock(), createElementBlock(Fragment, null, renderList(4, (n) => {
										return createBaseVNode("i", { key: n });
									}), 64))]),
									!ingestPeak.value ? (openBlock(), createElementBlock("span", _hoisted_49, "所选时段暂无提交记录")) : createCommentVNode("", true),
									createBaseVNode("div", _hoisted_50, [(openBlock(true), createElementBlock(Fragment, null, renderList(visibleMinutes.value, (row) => {
										return openBlock(), createElementBlock("span", {
											key: row.minute,
											class: normalizeClass(row.color),
											style: normalizeStyle({ height: row.color === "missing" ? "8%" : unref(barHeight)(row.submitted, ingestPeak.value, row.color) }),
											title: `${unref(clock)(row.minute)} · ${row.label}${row.color === "missing" ? "" : ` · 提交 ${row.submitted} · 写入 ${row.written} · 丢弃 ${row.dropped} · 空报文 ${row.empty_payload ?? 0} · 入队 ${row.push_max_ms ?? 0} ms`}`
										}, null, 14, _hoisted_51);
									}), 128))])
								]),
								createBaseVNode("div", _hoisted_52, [(openBlock(true), createElementBlock(Fragment, null, renderList(trendTicks.value, (minute) => {
									return openBlock(), createElementBlock("span", { key: minute }, toDisplayString(unref(clock)(minute)), 1);
								}), 128))]),
								createVNode(unref(IngestLegend), { labels: ingestLabels })
							], 64)) : (openBlock(), createElementBlock("p", _hoisted_53, toDisplayString(ingestHealthUnavailable.value ? "暂时无法读取采集统计" : "等待采集统计写入…"), 1))], 2),
							createBaseVNode("section", _hoisted_54, [createBaseVNode("div", _hoisted_55, [createBaseVNode("h3", _hoisted_56, [createVNode(unref(box_default), { "aria-hidden": "true" }), _cache[123] || (_cache[123] = createTextVNode("波形缓存", -1))]), cacheCurrent.value ? (openBlock(), createElementBlock("span", _hoisted_57, toDisplayString(unref(statusClock).format(cacheCurrent.value.updated_at * 1e3)) + " 更新", 1)) : createCommentVNode("", true)]), cacheCurrent.value ? (openBlock(), createElementBlock(Fragment, { key: 0 }, [
								createBaseVNode("div", _hoisted_58, [createBaseVNode("div", _hoisted_59, [createBaseVNode("div", _hoisted_60, [_cache[124] || (_cache[124] = createBaseVNode("span", null, "内存占用", -1)), createBaseVNode("small", null, "总计 " + toDisplayString(size(cacheCurrent.value.capacity_bytes)), 1)]), createBaseVNode("div", {
									class: "cache-ring",
									role: "meter",
									"aria-label": "波形缓存占用",
									"aria-valuenow": cacheUsage.value,
									"aria-valuemin": "0",
									"aria-valuemax": "100"
								}, [(openBlock(), createElementBlock("svg", _hoisted_62, [_cache[125] || (_cache[125] = createBaseVNode("circle", {
									cx: "30",
									cy: "30",
									r: "27",
									stroke: "#e5edfd"
								}, null, -1)), cacheUsage.value ? (openBlock(), createElementBlock("circle", {
									key: 0,
									cx: "30",
									cy: "30",
									r: "27",
									pathLength: "100",
									"stroke-dasharray": `${cacheUsage.value} 100`,
									stroke: "currentColor",
									"stroke-linecap": "round",
									transform: "rotate(-90 30 30)"
								}, null, 8, _hoisted_63)) : createCommentVNode("", true)])), createBaseVNode("div", _hoisted_64, [createBaseVNode("b", null, toDisplayString(cacheUsage.value.toFixed(1)) + "%", 1), createBaseVNode("small", null, "已用 " + toDisplayString(size(cacheCurrent.value.bytes)), 1)])], 8, _hoisted_61)]), createBaseVNode("div", _hoisted_65, [
									createBaseVNode("div", _hoisted_66, [_cache[126] || (_cache[126] = createBaseVNode("span", null, "实际留存", -1)), createBaseVNode("small", null, "近 " + toDisplayString(ingestHealth.value?.window_minutes ?? 60) + " 分钟", 1)]),
									createBaseVNode("b", null, toDisplayString(cacheDuration(cacheCurrent.value.span_seconds)), 1),
									createVNode(unref(MetricTrend), {
										metric: retentionMetric,
										rows: cacheTimeline.value
									}, null, 8, ["rows"])
								])]),
								cacheCurrent.value.bytes > cacheCurrent.value.capacity_bytes ? (openBlock(), createElementBlock("small", _hoisted_67, "正在清除最早的缓存")) : createCommentVNode("", true),
								createBaseVNode("dl", _hoisted_68, [createBaseVNode("div", null, [
									_cache[128] || (_cache[128] = createBaseVNode("dt", null, "缓存报文", -1)),
									createBaseVNode("dd", null, [createTextVNode(toDisplayString(unref(formatCount)(cacheCurrent.value.packets)) + " ", 1), _cache[127] || (_cache[127] = createBaseVNode("small", null, "条", -1))]),
									cacheMinute.value ? (openBlock(), createElementBlock("small", _hoisted_69, "近 1 分钟清理 " + toDisplayString(unref(formatCount)(cacheMinute.value.evicted)) + " 条", 1)) : createCommentVNode("", true)
								]), createBaseVNode("div", null, [
									_cache[130] || (_cache[130] = createBaseVNode("dt", null, "数据回补", -1)),
									createBaseVNode("dd", null, [createTextVNode(toDisplayString(unref(formatCount)(cacheMinute.value?.replayed_windows)) + " ", 1), _cache[129] || (_cache[129] = createBaseVNode("small", null, "个区间", -1))]),
									cacheMinute.value ? (openBlock(), createElementBlock("small", _hoisted_70, "巡检 " + toDisplayString(unref(formatCount)(cacheMinute.value.checked_windows)) + " 个区间", 1)) : createCommentVNode("", true)
								])])
							], 64)) : (openBlock(), createElementBlock("p", _hoisted_71, toDisplayString(ingestHealthUnavailable.value ? "暂时无法读取波形缓存状态" : "等待波形缓存数据…"), 1))]),
							createBaseVNode("section", _hoisted_72, [createBaseVNode("h3", null, [
								createVNode(unref(odometer_default), { "aria-hidden": "true" }),
								_cache[131] || (_cache[131] = createTextVNode("采集指标 ", -1)),
								createBaseVNode("small", null, "采集 " + toDisplayString(ingestHealth.value?.window_minutes ?? 60) + " 分钟　·　文件与磁盘 5 分钟", 1)
							]), createBaseVNode("div", _hoisted_73, [(openBlock(true), createElementBlock(Fragment, null, renderList(ingestCharts.value, (item) => {
								return openBlock(), createElementBlock("section", {
									key: item.id,
									class: normalizeClass(["mini-metric", {
										"metric-danger": item.danger,
										"metric-warning": item.warning && !item.danger
									}])
								}, [
									item.values.length > 1 ? (openBlock(), createElementBlock("div", _hoisted_74, [(openBlock(true), createElementBlock(Fragment, null, renderList(item.values, (value, i) => {
										return openBlock(), createElementBlock("div", {
											key: i,
											class: normalizeClass({ flagged: item.flagged[i] })
										}, [createBaseVNode("h4", null, [createBaseVNode("i", { style: normalizeStyle({ background: item.lines[i][2] }) }, null, 4), createTextVNode(toDisplayString(item.lines[i][1]), 1)]), createBaseVNode("b", null, toDisplayString(value), 1)], 2);
									}), 128))])) : (openBlock(), createElementBlock(Fragment, { key: 1 }, [createBaseVNode("h4", null, toDisplayString(item.title), 1), createBaseVNode("b", null, toDisplayString(item.values[0]), 1)], 64)),
									createBaseVNode("div", { class: normalizeClass({ "capacity-row": item.usage != null }) }, [item.usage != null ? (openBlock(), createElementBlock("div", _hoisted_75, [createBaseVNode("meter", {
										min: "0",
										max: "100",
										value: Math.min(100, item.usage),
										"aria-label": item.title + "占用率"
									}, null, 8, _hoisted_76), createBaseVNode("span", null, toDisplayString(item.usage.toFixed(1)) + "%", 1)])) : createCommentVNode("", true), createVNode(unref(MetricTrend), {
										metric: item,
										rows: item.live ? diskSamples.value : ingestTimeline.value
									}, null, 8, ["metric", "rows"])], 2),
									item.note ? (openBlock(), createElementBlock("small", _hoisted_77, toDisplayString(item.note), 1)) : createCommentVNode("", true)
								], 2);
							}), 128))])]),
							ingestStations.value.length ? (openBlock(), createElementBlock("section", _hoisted_78, [_cache[133] || (_cache[133] = createBaseVNode("div", { class: "panel-heading" }, [createBaseVNode("h3", { id: "ingest-stations-title" }, "丢帧台站"), createBaseVNode("span", { class: "config-path" }, "最近 10 分钟累计 · 详情为最近一次异常原因")], -1)), createBaseVNode("div", _hoisted_79, [createBaseVNode("table", null, [_cache[132] || (_cache[132] = createBaseVNode("thead", null, [createBaseVNode("tr", null, [
								createBaseVNode("th", { scope: "col" }, "台站"),
								createBaseVNode("th", { scope: "col" }, "时间越界"),
								createBaseVNode("th", { scope: "col" }, "格式错误"),
								createBaseVNode("th", { scope: "col" }, "空报文"),
								createBaseVNode("th", { scope: "col" }, "详情")
							])], -1)), createBaseVNode("tbody", null, [(openBlock(true), createElementBlock(Fragment, null, renderList(ingestStations.value, (row) => {
								return openBlock(), createElementBlock("tr", {
									key: row.station,
									class: normalizeClass({ "payload-error": row.invalid > 0 || row.empty_payload > 0 })
								}, [
									createBaseVNode("td", null, toDisplayString(row.station), 1),
									(openBlock(), createElementBlock(Fragment, null, renderList([
										"stale",
										"invalid",
										"empty_payload"
									], (key) => {
										return createBaseVNode("td", {
											key,
											class: normalizeClass({ "loss-count": row[key] > 0 })
										}, toDisplayString(row[key] ?? 0), 3);
									}), 64)),
									createBaseVNode("td", {
										class: "detail-cell",
										title: row.detail
									}, toDisplayString(row.detail || "—"), 9, _hoisted_80)
								], 2);
							}), 128))])])])])) : createCommentVNode("", true)
						]),
						createVNode(Jopens_default, {
							view: "status",
							api,
							onReview: openHourReview
						}),
						createBaseVNode("article", _hoisted_81, [
							createBaseVNode("div", _hoisted_82, [createBaseVNode("h2", null, [
								_cache[134] || (_cache[134] = createTextVNode("在线台站 ", -1)),
								live.value ? (openBlock(), createElementBlock("span", _hoisted_83, toDisplayString(live.value.online) + " 台", 1)) : createCommentVNode("", true),
								_cache[135] || (_cache[135] = createTextVNode(" ", -1)),
								live.value ? (openBlock(), createElementBlock("span", _hoisted_84, "每 " + toDisplayString(unref(3)) + " 秒刷新 · 近 " + toDisplayString(live.value.window_seconds) + " 秒波形", 1)) : createCommentVNode("", true)
							])]),
							stationDetailsFailed.value ? (openBlock(), createElementBlock("p", _hoisted_85, " 台站资料刷新失败。" + toDisplayString(stationDetailsUpdated.value ? "归档信息可能已过期，上次更新于北京时间 " + unref(statusClock).format(stationDetailsUpdated.value) : "归档信息暂不可用") + "。 ", 1)) : createCommentVNode("", true),
							createBaseVNode("div", _hoisted_86, [createBaseVNode("table", null, [createBaseVNode("thead", null, [createBaseVNode("tr", null, [(openBlock(true), createElementBlock(Fragment, null, renderList(columns.live, ([key, label]) => {
								return openBlock(), createElementBlock("th", {
									key,
									scope: "col"
								}, toDisplayString(label), 1);
							}), 128)), createVNode(unref(LiveActions), {
								count: chosenStations.value.length,
								onPreview: _cache[6] || (_cache[6] = ($event) => previewLive(chosenStations.value)),
								onClear: _cache[7] || (_cache[7] = ($event) => liveChoices.value.clear())
							}, null, 8, ["count"])])]), createBaseVNode("tbody", null, [(openBlock(true), createElementBlock(Fragment, null, renderList(liveRows.value, (row) => {
								return openBlock(), createElementBlock("tr", {
									key: stationKey(row),
									class: normalizeClass({ "file-selected": isChosen(row) })
								}, [(openBlock(true), createElementBlock(Fragment, null, renderList(columns.live, ([key]) => {
									return openBlock(), createElementBlock("td", { key }, toDisplayString(showCell(row, key)), 1);
								}), 128)), createVNode(unref(LiveActions), {
									row,
									selected: isChosen(row),
									onToggle: ($event) => toggleStation(row),
									onPreview: ($event) => previewLive([row])
								}, null, 8, [
									"row",
									"selected",
									"onToggle",
									"onPreview"
								])], 2);
							}), 128)), !liveRows.value.length ? (openBlock(), createElementBlock("tr", _hoisted_87, [createBaseVNode("td", {
								colspan: columns.live.length + 1,
								class: "empty",
								role: "status"
							}, toDisplayString(liveError.value || (liveLoading.value ? "正在读取在线台站…" : "当前没有在线台站")), 9, _hoisted_88)])) : createCommentVNode("", true)])])])
						])
					], 64)) : createCommentVNode("", true),
					page.value === "overview" ? (openBlock(), createElementBlock("article", _hoisted_89, [
						createBaseVNode("div", _hoisted_90, [createBaseVNode("h2", _hoisted_91, "最近 " + toDisplayString(archiveDays.value) + " 天数据采集量", 1), createBaseVNode("div", _hoisted_92, [(openBlock(), createElementBlock(Fragment, null, renderList([
							7,
							15,
							30
						], (n) => {
							return createBaseVNode("button", {
								key: n,
								type: "button",
								"aria-pressed": archiveDays.value === n,
								onClick: ($event) => archiveDays.value = n
							}, toDisplayString(n) + " 天", 9, _hoisted_93);
						}), 64))])]),
						state.overview?.deferred_raw ? (openBlock(), createElementBlock("p", _hoisted_94, "有 " + toDisplayString(state.overview.deferred_raw) + " 个多通道波形包暂时无法确定排列，已自动暂存。", 1)) : createCommentVNode("", true),
						archiveTrend.value ? (openBlock(), createElementBlock(Fragment, { key: 1 }, [
							createBaseVNode("div", _hoisted_95, [
								createBaseVNode("span", null, [_cache[136] || (_cache[136] = createTextVNode("累计 ", -1)), createBaseVNode("b", null, toDisplayString(size(archiveTrend.value.total)), 1)]),
								createBaseVNode("span", null, [_cache[137] || (_cache[137] = createTextVNode("日均 ", -1)), createBaseVNode("b", null, toDisplayString(size(Math.round(archiveTrend.value.total / archiveDays.value))), 1)]),
								createBaseVNode("span", null, [_cache[138] || (_cache[138] = createTextVNode("单日峰值 ", -1)), createBaseVNode("b", null, toDisplayString(size(archiveTrend.value.peak)), 1)])
							]),
							createBaseVNode("div", _hoisted_96, [createBaseVNode("div", _hoisted_97, [(openBlock(), createElementBlock(Fragment, null, renderList([
								4,
								3,
								2,
								1,
								0
							], (tick) => {
								return createBaseVNode("span", { key: tick }, toDisplayString(archiveTrend.value.peak ? size(archiveTrend.value.scale * tick / 4) : ""), 1);
							}), 64))]), createBaseVNode("div", { class: normalizeClass(["archive-bars", "days-" + archiveDays.value]) }, [!archiveTrend.value.peak ? (openBlock(), createElementBlock("span", _hoisted_98, "所选时段暂无归档数据")) : createCommentVNode("", true), (openBlock(true), createElementBlock(Fragment, null, renderList(archiveTrend.value.days, ({ day, bytes }, i) => {
								return openBlock(), createElementBlock("button", {
									key: day,
									type: "button",
									"aria-label": day + " " + size(bytes),
									class: normalizeClass({ right: i >= archiveDays.value / 2 })
								}, [
									createBaseVNode("i", { style: normalizeStyle({ height: 100 * bytes / archiveTrend.value.scale + "%" }) }, null, 4),
									createBaseVNode("time", { datetime: day }, toDisplayString(day.slice(5)), 9, _hoisted_100),
									createBaseVNode("span", _hoisted_101, toDisplayString(day) + " · " + toDisplayString(size(bytes)), 1)
								], 10, _hoisted_99);
							}), 128))], 2)]),
							createBaseVNode("p", _hoisted_102, "按北京时间统计每日归档量 · 更新于 " + toDisplayString(show(state.overview.archive_updated, "latest")), 1)
						], 64)) : (openBlock(), createElementBlock("p", _hoisted_103, toDisplayString(refreshError.value ? "归档统计暂不可用" : "等待归档统计更新…"), 1))
					])) : page.value === "storage" ? (openBlock(), createElementBlock(Fragment, { key: 3 }, [createBaseVNode("nav", _hoisted_104, [(openBlock(), createElementBlock(Fragment, null, renderList(settingsNavigation, ([key, label, Icon]) => {
						return createBaseVNode("button", {
							key,
							type: "button",
							"aria-pressed": settingsSection.value === key,
							onClick: ($event) => settingsSection.value = key
						}, [
							(openBlock(), createBlock(resolveDynamicComponent(Icon), { "aria-hidden": "true" })),
							createTextVNode(" " + toDisplayString(label) + " ", 1),
							settingsStatus[key]?.dirty || key === "storage" && settingsStatus.archive.dirty ? (openBlock(), createElementBlock("span", _hoisted_106)) : createCommentVNode("", true)
						], 8, _hoisted_105);
					}), 64))]), settingsSection.value === "runtime" ? (openBlock(), createElementBlock("div", _hoisted_107, [createBaseVNode("div", _hoisted_108, [
						createBaseVNode("article", _hoisted_109, [
							_cache[140] || (_cache[140] = createBaseVNode("h2", null, "本地磁盘", -1)),
							createBaseVNode("p", _hoisted_110, [createTextVNode(toDisplayString(size(state.storage?.available)) + " ", 1), _cache[139] || (_cache[139] = createBaseVNode("small", null, "可用", -1))]),
							createBaseVNode("p", _hoisted_111, toDisplayString(state.storage?.path || "—"), 1),
							state.storage?.capacity ? (openBlock(), createElementBlock("p", _hoisted_112, "总容量 " + toDisplayString(size(state.storage.capacity)), 1)) : createCommentVNode("", true),
							state.storage?.archivetime ? (openBlock(), createElementBlock("p", _hoisted_113, "归档等待期 " + toDisplayString(state.storage.archivetime), 1)) : createCommentVNode("", true),
							state.storage && !state.storage.accessible ? (openBlock(), createElementBlock("span", _hoisted_114, "不可访问")) : state.storage?.capacity && state.storage.available < state.storage.capacity / 10 ? (openBlock(), createElementBlock("span", _hoisted_115, "可用空间低于 10%")) : createCommentVNode("", true)
						]),
						createBaseVNode("article", _hoisted_116, [
							_cache[142] || (_cache[142] = createBaseVNode("h2", null, "SAC 文件", -1)),
							createBaseVNode("p", _hoisted_117, [createTextVNode(toDisplayString(unref(formatCount)(state.storage?.files)) + " ", 1), _cache[141] || (_cache[141] = createBaseVNode("small", null, "个", -1))]),
							createBaseVNode("p", _hoisted_118, "已索引 " + toDisplayString(size(state.storage?.indexed_bytes)), 1),
							createBaseVNode("p", _hoisted_119, "到期待封存 " + toDisplayString(unref(formatCount)(state.storage?.pending_archives)) + " 路小时波形", 1),
							state.storage?.oldest_pending_hour ? (openBlock(), createElementBlock("p", _hoisted_120, "最早 " + toDisplayString(show(state.storage.oldest_pending_hour, "seen")), 1)) : createCommentVNode("", true)
						]),
						createBaseVNode("article", _hoisted_121, [
							_cache[143] || (_cache[143] = createBaseVNode("h2", null, "数据库", -1)),
							createBaseVNode("p", _hoisted_122, toDisplayString(size(state.storage?.database_bytes)), 1),
							state.storage?.database_capacity ? (openBlock(), createElementBlock("p", _hoisted_123, "所在磁盘 " + toDisplayString(size(state.storage.database_available)) + " 可用 / " + toDisplayString(size(state.storage.database_capacity)), 1)) : createCommentVNode("", true),
							state.storage?.database_low_space ? (openBlock(), createElementBlock("span", _hoisted_124, "可用空间低于 10%")) : createCommentVNode("", true)
						]),
						createBaseVNode("article", _hoisted_125, [
							_cache[144] || (_cache[144] = createBaseVNode("h2", null, "MQTT 连接", -1)),
							createBaseVNode("span", {
								class: normalizeClass(["badge", mqttIndicator.value.tone]),
								role: "status"
							}, toDisplayString(mqttIndicator.value.detail ? mqttIndicator.value.text + " · " + mqttIndicator.value.detail : mqttIndicator.value.text), 3),
							createBaseVNode("p", _hoisted_126, toDisplayString(state.storage?.mqtt_broker || "—"), 1)
						])
					]), createBaseVNode("section", _hoisted_127, [
						createBaseVNode("div", _hoisted_128, [_cache[146] || (_cache[146] = createBaseVNode("h2", { id: "settings-target-status-title" }, "归档位置运行状态", -1)), createVNode(unref(ElButton), {
							"native-type": "button",
							onClick: _cache[8] || (_cache[8] = ($event) => settingsSection.value = "storage")
						}, {
							default: withCtx(() => [..._cache[145] || (_cache[145] = [createTextVNode("归档设置", -1)])]),
							_: 1
						})]),
						state.storage?.archive_targets_pending ? (openBlock(), createElementBlock("p", _hoisted_129, "正在等待转存和后台检查结束，请等目标位置显示“已暂停”后再维护。")) : state.storage?.archive_targets?.length && state.storage.archive_targets.every((t) => t.paused) ? (openBlock(), createElementBlock("p", _hoisted_130, "所有归档位置已暂停，待转存文件保留在本地，请留意缓冲盘空间。")) : createCommentVNode("", true),
						state.storage?.archive_targets?.length ? (openBlock(), createElementBlock("div", _hoisted_131, [(openBlock(true), createElementBlock(Fragment, null, renderList(state.storage.archive_targets, (target) => {
							return openBlock(), createElementBlock("article", {
								key: target.id,
								class: "settings-archive-card"
							}, [
								createBaseVNode("header", null, [createBaseVNode("h3", null, toDisplayString(target.id), 1), createBaseVNode("span", { class: normalizeClass(["badge", target.paused ? "archive-paused" : target.error ? "offline" : target.phase === "processing" || target.checked ? "good" : ""]) }, toDisplayString(archivePhases[target.phase] || (target.error ? "待重试" : target.checked ? "可用" : "检测中")), 3)]),
								createBaseVNode("p", _hoisted_132, toDisplayString(target.path), 1),
								target.error ? (openBlock(), createElementBlock("p", _hoisted_133, toDisplayString(archiveErrorSummary(target)), 1)) : createCommentVNode("", true),
								target.volume_token ? (openBlock(), createElementBlock(Fragment, { key: 1 }, [createBaseVNode("p", _hoisted_134, "当前存储 " + toDisplayString(target.candidate_volume), 1), createVNode(unref(ElButton), {
									"native-type": "button",
									onClick: ($event) => confirmArchiveVolume(target)
								}, {
									default: withCtx(() => [..._cache[147] || (_cache[147] = [createTextVNode("确认绑定当前存储", -1)])]),
									_: 1
								}, 8, ["onClick"])], 64)) : createCommentVNode("", true),
								createBaseVNode("dl", _hoisted_135, [
									createBaseVNode("div", null, [
										_cache[148] || (_cache[148] = createBaseVNode("dt", null, "可用空间", -1)),
										createBaseVNode("dd", null, toDisplayString(size(target.capacity ? target.available : null)), 1),
										target.capacity ? (openBlock(), createElementBlock("dd", _hoisted_136, "总容量 " + toDisplayString(size(target.capacity)), 1)) : createCommentVNode("", true)
									]),
									createBaseVNode("div", null, [
										_cache[149] || (_cache[149] = createBaseVNode("dt", null, "待转存", -1)),
										createBaseVNode("dd", null, toDisplayString(target.counts_ready ? unref(formatCount)(target.pending_files) + " 个" : "—"), 1),
										target.counts_ready ? (openBlock(), createElementBlock("dd", _hoisted_137, toDisplayString(size(target.pending_bytes)), 1)) : createCommentVNode("", true)
									]),
									createBaseVNode("div", null, [
										_cache[150] || (_cache[150] = createBaseVNode("dt", null, "已转存", -1)),
										createBaseVNode("dd", null, toDisplayString(target.counts_ready ? unref(formatCount)(target.archived_files) + " 个" : "—"), 1),
										target.counts_ready ? (openBlock(), createElementBlock("dd", _hoisted_138, toDisplayString(size(target.archived_bytes)), 1)) : createCommentVNode("", true)
									])
								]),
								target.counts_ready && target.first_hour ? (openBlock(), createElementBlock("p", _hoisted_139, [createTextVNode("归档时段（北京时间）" + toDisplayString(target.first_hour), 1), target.last_hour !== target.first_hour ? (openBlock(), createElementBlock(Fragment, { key: 0 }, [createTextVNode(" 至 " + toDisplayString(target.last_hour), 1)], 64)) : createCommentVNode("", true)])) : createCommentVNode("", true),
								target.counts_ready && target.cleanup_pending_files ? (openBlock(), createElementBlock("p", _hoisted_140, toDisplayString(target.cleanup_pending_files) + " 个本地副本待清理", 1)) : createCommentVNode("", true),
								createBaseVNode("div", _hoisted_141, [createBaseVNode("details", _hoisted_142, [
									_cache[156] || (_cache[156] = createBaseVNode("summary", null, "运行详情", -1)),
									target.paused ? (openBlock(), createElementBlock("p", _hoisted_143, "转存和索引清理已暂停。维护期间请避免读取此盘文件。")) : createCommentVNode("", true),
									target.error && target.error !== archiveErrorSummary(target) ? (openBlock(), createElementBlock("p", _hoisted_144, toDisplayString(target.error), 1)) : createCommentVNode("", true),
									createBaseVNode("dl", null, [
										_cache[151] || (_cache[151] = createBaseVNode("dt", null, "最低保留空间", -1)),
										createBaseVNode("dd", null, toDisplayString(target.min_free_gib ?? 0) + " GiB", 1),
										_cache[152] || (_cache[152] = createBaseVNode("dt", null, "最近检查", -1)),
										createBaseVNode("dd", null, toDisplayString(show(target.last_check_at, "seen")), 1),
										_cache[153] || (_cache[153] = createBaseVNode("dt", null, "下次检查", -1)),
										createBaseVNode("dd", null, toDisplayString(show(target.next_check_at, "seen")), 1),
										_cache[154] || (_cache[154] = createBaseVNode("dt", null, "最近转存", -1)),
										createBaseVNode("dd", null, toDisplayString(show(target.last_moved_at, "seen")), 1),
										_cache[155] || (_cache[155] = createBaseVNode("dt", null, "最近一轮转存", -1)),
										createBaseVNode("dd", null, toDisplayString(target.last_check_at ? target.last_batch + " 个" : "—"), 1)
									]),
									_cache[157] || (_cache[157] = createBaseVNode("p", { class: "config-path" }, "以上时间均为北京时间。", -1))
								]), createVNode(unref(ElButton), {
									"native-type": "button",
									class: "archive-toggle",
									text: "",
									type: target.paused ? "primary" : "default",
									icon: target.paused ? unref(video_play_default) : unref(video_pause_default),
									disabled: settingsStatus.archive.saving || state.storage.archive_targets_pending,
									onClick: ($event) => toggleArchivePause(target)
								}, {
									default: withCtx(() => [createTextVNode(toDisplayString(target.paused ? "恢复归档" : "暂停归档"), 1)]),
									_: 2
								}, 1032, [
									"type",
									"icon",
									"disabled",
									"onClick"
								])])
							]);
						}), 128))])) : (openBlock(), createElementBlock("p", _hoisted_145, toDisplayString(state.storage ? "暂无运行中的归档位置。" : refreshError.value ? "归档运行状态暂不可用。" : "正在读取归档运行状态…"), 1))
					])])) : settingsSection.value === "storage" ? (openBlock(), createElementBlock("div", _hoisted_146, [createBaseVNode("form", {
						class: "panel settings-config interactive-form",
						"aria-labelledby": "settings-buffer-title",
						onSubmit: _cache[21] || (_cache[21] = withModifiers(($event) => saveSettings("storage"), ["prevent"]))
					}, [
						createBaseVNode("div", _hoisted_147, [_cache[159] || (_cache[159] = createBaseVNode("h2", { id: "settings-buffer-title" }, "本地采集", -1)), createVNode(unref(ElButton), {
							"native-type": "button",
							disabled: !state.settings || settingsStatus.storage.saving,
							onClick: fillCollectionDefaults
						}, {
							default: withCtx(() => [..._cache[158] || (_cache[158] = [createTextVNode("默认参数", -1)])]),
							_: 1
						}, 8, ["disabled"])]),
						createBaseVNode("fieldset", {
							class: "settings-edit-fields settings-buffer-fields",
							disabled: settingsStatus.storage.saving
						}, [
							createBaseVNode("label", null, [
								_cache[160] || (_cache[160] = createTextVNode("本地缓冲路径 ", -1)),
								createVNode(unref(ElInput), {
									modelValue: settingsForm.storage,
									"onUpdate:modelValue": _cache[9] || (_cache[9] = ($event) => settingsForm.storage = $event),
									"aria-label": "本地缓冲路径",
									onInput: _cache[10] || (_cache[10] = ($event) => markSettingsDirty("storage"))
								}, null, 8, ["modelValue"]),
								_cache[161] || (_cache[161] = createBaseVNode("span", { class: "settings-note" }, "切换缓冲路径前请先复制完整目录。使用空目录时请配套新数据库。", -1))
							]),
							createBaseVNode("label", null, [
								_cache[163] || (_cache[163] = createTextVNode("磁盘写入模式 ", -1)),
								withDirectives(createBaseVNode("select", {
									"onUpdate:modelValue": _cache[11] || (_cache[11] = ($event) => settingsForm.io_profile = $event),
									"aria-label": "磁盘写入模式",
									onChange: _cache[12] || (_cache[12] = ($event) => markSettingsDirty("storage"))
								}, [..._cache[162] || (_cache[162] = [
									createBaseVNode("option", { value: "standard" }, "实时优先 · 5 秒 / 32 MiB", -1),
									createBaseVNode("option", { value: "balanced" }, "均衡模式 · 10 秒 / 128 MiB", -1),
									createBaseVNode("option", { value: "maximum" }, "低频写入 · 30 秒 / 256 MiB", -1)
								])], 544), [[vModelSelect, settingsForm.io_profile]]),
								_cache[164] || (_cache[164] = createBaseVNode("span", { class: "settings-note" }, "每路独立计量。延长合并时间会增加断电时未落盘的数据量。", -1))
							]),
							createBaseVNode("label", null, [
								_cache[165] || (_cache[165] = createTextVNode("波形缓存容量（MiB） ", -1)),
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
								_cache[166] || (_cache[166] = createBaseVNode("span", { class: "settings-note" }, "保存后在线调整内存容量。", -1))
							]),
							createBaseVNode("label", null, [
								_cache[167] || (_cache[167] = createTextVNode("MQTT 接收队列（MiB） ", -1)),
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
								_cache[168] || (_cache[168] = createBaseVNode("span", { class: "settings-note" }, "缩容时保留积压，容量不足时拒收新包。", -1))
							]),
							createBaseVNode("label", null, [
								_cache[169] || (_cache[169] = createTextVNode("JOPENS 接收队列（包） ", -1)),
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
								_cache[170] || (_cache[170] = createBaseVNode("span", { class: "settings-note" }, "在线调整，队列满时等待写入。", -1))
							]),
							createBaseVNode("label", null, [
								_cache[171] || (_cache[171] = createTextVNode("MQTT 迟到接收时限 ", -1)),
								createVNode(unref(ElInput), {
									modelValue: settingsForm.mqtt_max_past,
									"onUpdate:modelValue": _cache[19] || (_cache[19] = ($event) => settingsForm.mqtt_max_past = $event),
									"aria-label": "MQTT 迟到接收时限",
									placeholder: "例如 720h",
									onInput: _cache[20] || (_cache[20] = ($event) => markSettingsDirty("storage"))
								}, null, 8, ["modelValue"]),
								_cache[172] || (_cache[172] = createBaseVNode("span", { class: "settings-note" }, "超过时限的 MQTT 数据将被忽略，保存后生效。", -1))
							])
						], 8, _hoisted_148),
						createBaseVNode("div", _hoisted_149, [settingsStatus.storage.error ? (openBlock(), createElementBlock("p", _hoisted_150, toDisplayString(settingsStatus.storage.error), 1)) : settingsStatus.storage.message ? (openBlock(), createElementBlock("p", _hoisted_151, toDisplayString(settingsStatus.storage.message), 1)) : createCommentVNode("", true), createVNode(unref(ElButton), {
							class: "save-button",
							type: "primary",
							"native-type": "submit",
							loading: settingsStatus.storage.saving,
							disabled: !canSaveSettings("storage")
						}, {
							default: withCtx(() => [..._cache[173] || (_cache[173] = [createTextVNode("保存采集设置", -1)])]),
							_: 1
						}, 8, ["loading", "disabled"])])
					], 32), createBaseVNode("form", {
						class: "panel settings-config interactive-form",
						"aria-labelledby": "settings-archive-title",
						onSubmit: _cache[29] || (_cache[29] = withModifiers(($event) => saveSettings("archive"), ["prevent"]))
					}, [
						createBaseVNode("div", _hoisted_152, [_cache[175] || (_cache[175] = createBaseVNode("h2", { id: "settings-archive-title" }, "归档设置", -1)), createVNode(unref(ElButton), {
							"native-type": "button",
							icon: unref(plus_default),
							disabled: !state.settings || settingsStatus.archive.saving || settingsForm.archive_targets.length >= 32,
							onClick: addArchiveTarget
						}, {
							default: withCtx(() => [..._cache[174] || (_cache[174] = [createTextVNode("添加归档位置", -1)])]),
							_: 1
						}, 8, ["icon", "disabled"])]),
						createBaseVNode("fieldset", {
							class: "settings-edit-fields settings-buffer-fields",
							disabled: settingsStatus.archive.saving
						}, [createBaseVNode("label", null, [
							_cache[176] || (_cache[176] = createTextVNode("归档等待期 ", -1)),
							createVNode(unref(ElInput), {
								modelValue: settingsForm.archivetime,
								"onUpdate:modelValue": _cache[22] || (_cache[22] = ($event) => settingsForm.archivetime = $event),
								"aria-label": "归档等待期",
								placeholder: "例如 24h",
								onInput: _cache[23] || (_cache[23] = ($event) => markSettingsDirty("archive"))
							}, null, 8, ["modelValue"]),
							_cache[177] || (_cache[177] = createBaseVNode("span", { class: "settings-note" }, "归档前额外保留 2 小时缓冲，保存后生效。", -1))
						]), createBaseVNode("label", null, [
							_cache[178] || (_cache[178] = createTextVNode("归档总限速（MiB/s） ", -1)),
							createVNode(unref(ElInput), {
								modelValue: settingsForm.archive_mib_s,
								"onUpdate:modelValue": _cache[24] || (_cache[24] = ($event) => settingsForm.archive_mib_s = $event),
								"aria-label": "归档总限速（MiB/s）",
								type: "number",
								min: "0",
								max: "1024",
								step: "1",
								required: "",
								onInput: _cache[25] || (_cache[25] = ($event) => markSettingsDirty("archive"))
							}, null, 8, ["modelValue"]),
							_cache[179] || (_cache[179] = createBaseVNode("span", { class: "settings-note" }, "0 表示不限速。启用限速后，实时写入繁忙时自动降速。", -1))
						])], 8, _hoisted_153),
						createBaseVNode("fieldset", {
							class: "settings-edit-fields settings-target-form",
							disabled: settingsStatus.archive.saving
						}, [
							_cache[183] || (_cache[183] = createBaseVNode("p", { class: "settings-note" }, "保存后在线切换归档位置，已转存的文件仍从原位置读取。", -1)),
							settingsForm.archive_targets.length > 1 ? (openBlock(), createElementBlock("p", _hoisted_155, "按列表顺序循环选盘，跳过已暂停的位置。扣除保留空间和待转存量后，当前盘放不下整小时文件时检查下一盘。所有位置都放不下时保留在本地。")) : createCommentVNode("", true),
							settingsForm.archive_targets.length ? (openBlock(), createElementBlock("p", _hoisted_156, "在“运行状态”中可单独暂停或恢复归档位置。")) : createCommentVNode("", true),
							!settingsForm.archive_targets.length ? (openBlock(), createElementBlock("p", _hoisted_157, "暂无已配置的归档位置。")) : createCommentVNode("", true),
							(openBlock(true), createElementBlock(Fragment, null, renderList(settingsForm.archive_targets, (target, index) => {
								return openBlock(), createElementBlock("div", {
									key: index,
									class: "archive-target-fields"
								}, [
									createBaseVNode("label", null, [createTextVNode("位置编号" + toDisplayString(target.paused ? "（已暂停）" : ""), 1), createVNode(unref(ElInput), {
										modelValue: target.id,
										"onUpdate:modelValue": ($event) => target.id = $event,
										"aria-label": "位置 " + (index + 1) + " 编号",
										onInput: _cache[26] || (_cache[26] = ($event) => markSettingsDirty("archive"))
									}, null, 8, [
										"modelValue",
										"onUpdate:modelValue",
										"aria-label"
									])]),
									createBaseVNode("label", null, [_cache[180] || (_cache[180] = createTextVNode("路径", -1)), createVNode(unref(ElInput), {
										modelValue: target.path,
										"onUpdate:modelValue": ($event) => target.path = $event,
										"aria-label": "位置 " + (index + 1) + " 路径",
										placeholder: "服务器上的绝对路径",
										onInput: _cache[27] || (_cache[27] = ($event) => markSettingsDirty("archive"))
									}, null, 8, [
										"modelValue",
										"onUpdate:modelValue",
										"aria-label"
									])]),
									createBaseVNode("label", null, [_cache[181] || (_cache[181] = createTextVNode("最低剩余 GiB", -1)), createVNode(unref(ElInput), {
										modelValue: target.min_free_gib,
										"onUpdate:modelValue": ($event) => target.min_free_gib = $event,
										modelModifiers: { number: true },
										"aria-label": "位置 " + (index + 1) + " 最低剩余空间",
										type: "number",
										min: "0",
										step: "1",
										onInput: _cache[28] || (_cache[28] = ($event) => markSettingsDirty("archive"))
									}, null, 8, [
										"modelValue",
										"onUpdate:modelValue",
										"aria-label"
									])]),
									createVNode(unref(ElButton), {
										"native-type": "button",
										onClick: ($event) => removeArchiveTarget(index)
									}, {
										default: withCtx(() => [..._cache[182] || (_cache[182] = [createTextVNode("移除", -1)])]),
										_: 1
									}, 8, ["onClick"])
								]);
							}), 128)),
							settingsForm.archive_targets.length ? (openBlock(), createElementBlock("p", _hoisted_158, "编号以英文字母或数字开头，可含短横线和下划线，最多 64 位，大小写视为相同。")) : createCommentVNode("", true)
						], 8, _hoisted_154),
						createBaseVNode("div", _hoisted_159, [settingsStatus.archive.error ? (openBlock(), createElementBlock("p", _hoisted_160, toDisplayString(settingsStatus.archive.error), 1)) : settingsStatus.archive.message ? (openBlock(), createElementBlock("p", _hoisted_161, toDisplayString(settingsStatus.archive.message), 1)) : createCommentVNode("", true), createVNode(unref(ElButton), {
							class: "save-button",
							type: "primary",
							"native-type": "submit",
							loading: settingsStatus.archive.saving,
							disabled: !canSaveSettings("archive")
						}, {
							default: withCtx(() => [..._cache[184] || (_cache[184] = [createTextVNode("保存归档设置", -1)])]),
							_: 1
						}, 8, ["loading", "disabled"])])
					], 32)])) : settingsSection.value === "service" ? (openBlock(), createElementBlock("div", _hoisted_162, [createBaseVNode("form", {
						class: "panel settings-config interactive-form",
						onSubmit: withModifiers(changeAccount, ["prevent"])
					}, [
						_cache[189] || (_cache[189] = createBaseVNode("div", { class: "panel-heading" }, [createBaseVNode("h2", null, "管理员账号")], -1)),
						createBaseVNode("fieldset", {
							class: "settings-edit-fields settings-mqtt-fields",
							disabled: account.saving
						}, [
							createBaseVNode("label", null, [_cache[185] || (_cache[185] = createTextVNode("用户名", -1)), createVNode(unref(ElInput), {
								modelValue: account.username,
								"onUpdate:modelValue": _cache[30] || (_cache[30] = ($event) => account.username = $event),
								autocomplete: "username"
							}, null, 8, ["modelValue"])]),
							createBaseVNode("label", null, [_cache[186] || (_cache[186] = createTextVNode("新密码（至少 8 位）", -1)), createVNode(unref(ElInput), {
								modelValue: account.password,
								"onUpdate:modelValue": _cache[31] || (_cache[31] = ($event) => account.password = $event),
								type: "password",
								"show-password": "",
								autocomplete: "new-password"
							}, null, 8, ["modelValue"])]),
							createBaseVNode("label", null, [_cache[187] || (_cache[187] = createTextVNode("确认新密码", -1)), createVNode(unref(ElInput), {
								modelValue: account.confirm,
								"onUpdate:modelValue": _cache[32] || (_cache[32] = ($event) => account.confirm = $event),
								type: "password",
								autocomplete: "new-password"
							}, null, 8, ["modelValue"])])
						], 8, _hoisted_163),
						createBaseVNode("div", _hoisted_164, [account.confirm && account.password !== account.confirm ? (openBlock(), createElementBlock("p", _hoisted_165, "两次输入的密码不一致")) : account.error ? (openBlock(), createElementBlock("p", _hoisted_166, toDisplayString(account.error), 1)) : createCommentVNode("", true), createVNode(unref(ElButton), {
							class: "save-button",
							type: "primary",
							"native-type": "submit",
							loading: account.saving,
							disabled: !canSaveAccount.value
						}, {
							default: withCtx(() => [..._cache[188] || (_cache[188] = [createTextVNode("保存并重新登录", -1)])]),
							_: 1
						}, 8, ["loading", "disabled"])])
					], 32), createBaseVNode("form", {
						class: "panel settings-config interactive-form",
						onSubmit: _cache[34] || (_cache[34] = withModifiers(($event) => saveSettings("service"), ["prevent"]))
					}, [
						_cache[191] || (_cache[191] = createBaseVNode("div", { class: "panel-heading" }, [createBaseVNode("div", null, [createBaseVNode("h2", null, "服务与采集参数"), createBaseVNode("p", { class: "settings-note" }, "切换数据库不会迁移数据。修改监听地址后请通过新地址访问，Docker 部署请在 Compose 中修改宿主机映射端口，容器监听地址固定。")])], -1)),
						createBaseVNode("fieldset", {
							class: "settings-edit-fields settings-mqtt-fields",
							disabled: settingsStatus.service.saving
						}, [(openBlock(), createElementBlock(Fragment, null, renderList(serviceFields, (label, key) => {
							return createBaseVNode("label", {
								key,
								class: normalizeClass({ "settings-field-wide": key === "database" })
							}, [createTextVNode(toDisplayString(label) + " ", 1), createVNode(unref(ElInput), {
								modelValue: serviceForm[key],
								"onUpdate:modelValue": ($event) => serviceForm[key] = $event,
								disabled: key === "listen" && state.settings?.docker,
								onInput: _cache[33] || (_cache[33] = ($event) => markSettingsDirty("service"))
							}, null, 8, [
								"modelValue",
								"onUpdate:modelValue",
								"disabled"
							])], 2);
						}), 64))], 8, _hoisted_167),
						createBaseVNode("div", _hoisted_168, [settingsStatus.service.error ? (openBlock(), createElementBlock("p", _hoisted_169, toDisplayString(settingsStatus.service.error), 1)) : settingsStatus.service.message ? (openBlock(), createElementBlock("p", _hoisted_170, toDisplayString(settingsStatus.service.message), 1)) : createCommentVNode("", true), createVNode(unref(ElButton), {
							class: "save-button",
							type: "primary",
							"native-type": "submit",
							loading: settingsStatus.service.saving,
							disabled: !canSaveSettings("service")
						}, {
							default: withCtx(() => [..._cache[190] || (_cache[190] = [createTextVNode("保存服务设置", -1)])]),
							_: 1
						}, 8, ["loading", "disabled"])])
					], 32)])) : settingsSection.value === "mqtt" ? (openBlock(), createElementBlock("div", _hoisted_171, [createBaseVNode("form", {
						class: "panel settings-config interactive-form",
						"aria-labelledby": "settings-mqtt-title",
						onSubmit: _cache[47] || (_cache[47] = withModifiers(($event) => saveSettings("mqtt"), ["prevent"]))
					}, [
						createBaseVNode("div", _hoisted_172, [_cache[192] || (_cache[192] = createBaseVNode("div", null, [createBaseVNode("h2", { id: "settings-mqtt-title" }, "Broker 与主题配置"), createBaseVNode("p", { class: "settings-note" }, "清空地址并保存可暂停采集。订阅失败时自动恢复原配置。")], -1)), createBaseVNode("button", {
							type: "button",
							class: "link",
							disabled: settingsStatus.mqtt.saving || probe.busy,
							onClick: switchEndpointMode
						}, toDisplayString(mqttAdvanced.value ? "分项填写" : "完整地址"), 9, _hoisted_173)]),
						createBaseVNode("fieldset", {
							class: "settings-edit-fields settings-mqtt-fields",
							disabled: !state.settings || settingsStatus.mqtt.saving || probe.busy,
							onInput: _cache[46] || (_cache[46] = ($event) => markSettingsDirty("mqtt"))
						}, [
							mqttAdvanced.value ? (openBlock(), createElementBlock("label", _hoisted_175, [
								_cache[193] || (_cache[193] = createTextVNode("MQTT Broker 完整地址 ", -1)),
								createVNode(unref(ElInput), {
									modelValue: settingsForm.mqtt_broker,
									"onUpdate:modelValue": _cache[35] || (_cache[35] = ($event) => settingsForm.mqtt_broker = $event),
									placeholder: "例如 wss://host:443/mqtt"
								}, null, 8, ["modelValue"]),
								_cache[194] || (_cache[194] = createBaseVNode("span", { class: "settings-note" }, "支持 TCP、TLS、WebSocket 和 Unix 套接字。用户名和密码请在下方填写。", -1))
							])) : (openBlock(), createElementBlock(Fragment, { key: 1 }, [createBaseVNode("label", null, [_cache[195] || (_cache[195] = createTextVNode("服务器主机", -1)), createVNode(unref(ElInput), {
								modelValue: endpoint.host,
								"onUpdate:modelValue": _cache[36] || (_cache[36] = ($event) => endpoint.host = $event),
								placeholder: "域名或 IP 地址",
								pattern: "[^/?#@\\s]+"
							}, null, 8, ["modelValue"])]), createBaseVNode("label", null, [_cache[196] || (_cache[196] = createTextVNode("端口", -1)), createVNode(unref(ElInput), {
								modelValue: endpoint.port,
								"onUpdate:modelValue": _cache[37] || (_cache[37] = ($event) => endpoint.port = $event),
								type: "number",
								min: "1",
								max: "65535",
								step: "1",
								required: !!endpoint.host.trim()
							}, null, 8, ["modelValue", "required"])])], 64)),
							createBaseVNode("label", null, [_cache[197] || (_cache[197] = createTextVNode("客户端 ID", -1)), createVNode(unref(ElInput), {
								modelValue: settingsForm.mqtt_client_id,
								"onUpdate:modelValue": _cache[38] || (_cache[38] = ($event) => settingsForm.mqtt_client_id = $event),
								maxlength: "128",
								placeholder: defaultClientID.value
							}, null, 8, ["modelValue", "placeholder"])]),
							createBaseVNode("label", null, [_cache[199] || (_cache[199] = createTextVNode("QoS", -1)), withDirectives(createBaseVNode("select", {
								"onUpdate:modelValue": _cache[39] || (_cache[39] = ($event) => settingsForm.qos = $event),
								"aria-label": "QoS"
							}, [..._cache[198] || (_cache[198] = [createBaseVNode("option", { value: 0 }, "0 · 最多一次", -1), createBaseVNode("option", { value: 1 }, "1 · 至少一次", -1)])], 512), [[vModelSelect, settingsForm.qos]])]),
							createBaseVNode("label", null, [_cache[200] || (_cache[200] = createTextVNode("MQTT 用户名", -1)), createVNode(unref(ElInput), {
								modelValue: settingsForm.mqtt_username,
								"onUpdate:modelValue": _cache[40] || (_cache[40] = ($event) => settingsForm.mqtt_username = $event),
								autocomplete: "username",
								required: !!mqttAddress.value
							}, null, 8, ["modelValue", "required"])]),
							createBaseVNode("label", null, [_cache[201] || (_cache[201] = createTextVNode("MQTT 密码", -1)), createVNode(unref(ElInput), {
								modelValue: settingsForm.mqtt_password,
								"onUpdate:modelValue": _cache[41] || (_cache[41] = ($event) => settingsForm.mqtt_password = $event),
								type: "password",
								"show-password": "",
								autocomplete: "new-password",
								placeholder: state.settings?.mqtt_password_set ? "留空使用已保存的密码" : "请输入密码"
							}, null, 8, ["modelValue", "placeholder"])]),
							createBaseVNode("label", null, [_cache[202] || (_cache[202] = createTextVNode("Keep Alive（秒）", -1)), createVNode(unref(ElInput), {
								modelValue: settingsForm.mqtt_keep_alive_seconds,
								"onUpdate:modelValue": _cache[42] || (_cache[42] = ($event) => settingsForm.mqtt_keep_alive_seconds = $event),
								type: "number",
								min: "1",
								max: "65535",
								step: "1",
								required: ""
							}, null, 8, ["modelValue"])]),
							createBaseVNode("label", null, [_cache[203] || (_cache[203] = createTextVNode("重连间隔（秒）", -1)), createVNode(unref(ElInput), {
								modelValue: settingsForm.mqtt_reconnect_seconds,
								"onUpdate:modelValue": _cache[43] || (_cache[43] = ($event) => settingsForm.mqtt_reconnect_seconds = $event),
								type: "number",
								min: "1",
								max: "300",
								step: "1",
								required: ""
							}, null, 8, ["modelValue"])]),
							!mqttAdvanced.value ? (openBlock(), createElementBlock("label", _hoisted_176, [_cache[205] || (_cache[205] = createTextVNode("TLS 加密", -1)), withDirectives(createBaseVNode("select", {
								"onUpdate:modelValue": _cache[44] || (_cache[44] = ($event) => endpoint.tls = $event),
								"aria-label": "TLS 加密",
								onChange: changeTLS
							}, [..._cache[204] || (_cache[204] = [createBaseVNode("option", { value: false }, "禁用", -1), createBaseVNode("option", { value: true }, "启用", -1)])], 544), [[vModelSelect, endpoint.tls]])])) : createCommentVNode("", true),
							createBaseVNode("label", _hoisted_177, [_cache[206] || (_cache[206] = createTextVNode("订阅主题（每行一个）", -1)), withDirectives(createBaseVNode("textarea", {
								"onUpdate:modelValue": _cache[45] || (_cache[45] = ($event) => settingsForm.topics = $event),
								rows: "3",
								required: ""
							}, null, 512), [[vModelText, settingsForm.topics]])]),
							createBaseVNode("p", _hoisted_178, "客户端 ID 留空时使用 " + toDisplayString(defaultClientID.value) + "。更换 ID 会建立新的持久会话。断线后逐步延长重试时间，最长为设定的重连间隔。", 1)
						], 40, _hoisted_174),
						createBaseVNode("div", _hoisted_179, [
							probe.error ? (openBlock(), createElementBlock("p", _hoisted_180, toDisplayString(probe.error), 1)) : probe.message ? (openBlock(), createElementBlock("p", _hoisted_181, toDisplayString(probe.message), 1)) : settingsStatus.mqtt.error ? (openBlock(), createElementBlock("p", _hoisted_182, toDisplayString(settingsStatus.mqtt.error), 1)) : settingsStatus.mqtt.message ? (openBlock(), createElementBlock("p", _hoisted_183, toDisplayString(settingsStatus.mqtt.message), 1)) : createCommentVNode("", true),
							createVNode(unref(ElButton), {
								"native-type": "button",
								loading: probe.busy,
								disabled: !mqttAddress.value || settingsStatus.mqtt.saving,
								onClick: testMQTT
							}, {
								default: withCtx(() => [..._cache[207] || (_cache[207] = [createTextVNode("测试连接", -1)])]),
								_: 1
							}, 8, ["loading", "disabled"]),
							createVNode(unref(ElButton), {
								class: "save-button",
								type: "primary",
								"native-type": "submit",
								loading: settingsStatus.mqtt.saving,
								disabled: probe.busy || !canSaveSettings("mqtt")
							}, {
								default: withCtx(() => [..._cache[208] || (_cache[208] = [createTextVNode("保存 MQTT 设置", -1)])]),
								_: 1
							}, 8, ["loading", "disabled"])
						])
					], 32), state.settings ? (openBlock(), createElementBlock("aside", _hoisted_184, [
						createBaseVNode("div", _hoisted_185, [_cache[209] || (_cache[209] = createBaseVNode("h2", null, "当前连接状态", -1)), createBaseVNode("span", {
							class: normalizeClass(["badge", mqttIndicator.value.tone]),
							role: "status"
						}, toDisplayString(mqttIndicator.value.text), 3)]),
						createBaseVNode("div", _hoisted_186, [_cache[210] || (_cache[210] = createBaseVNode("span", null, "MQTT 3.1.1", -1)), createBaseVNode("strong", null, toDisplayString(mqttUnavailable.value || !mqtt.value ? "订阅状态未知" : mqttIndicator.value.detail || (mqtt.value.enabled ? "订阅未就绪" : "未启用订阅")), 1)]),
						createBaseVNode("dl", null, [
							createBaseVNode("div", null, [_cache[211] || (_cache[211] = createBaseVNode("dt", null, "Broker", -1)), createBaseVNode("dd", null, toDisplayString(state.settings.mqtt_broker || "未配置"), 1)]),
							createBaseVNode("div", null, [_cache[212] || (_cache[212] = createBaseVNode("dt", null, "客户端 ID", -1)), createBaseVNode("dd", null, toDisplayString(state.settings.mqtt_client_id || defaultClientID.value), 1)]),
							createBaseVNode("div", null, [_cache[213] || (_cache[213] = createBaseVNode("dt", null, "订阅主题", -1)), createBaseVNode("dd", null, toDisplayString(state.settings.topics.join("\n")), 1)]),
							createBaseVNode("div", null, [_cache[214] || (_cache[214] = createBaseVNode("dt", null, "采集状态", -1)), createBaseVNode("dd", null, toDisplayString(collectionStatus.value), 1)]),
							createBaseVNode("div", null, [_cache[215] || (_cache[215] = createBaseVNode("dt", null, "QoS", -1)), createBaseVNode("dd", null, toDisplayString(state.settings.qos), 1)]),
							createBaseVNode("div", null, [_cache[216] || (_cache[216] = createBaseVNode("dt", null, "Keep Alive", -1)), createBaseVNode("dd", null, toDisplayString(state.settings.mqtt_keep_alive_seconds) + " 秒", 1)]),
							createBaseVNode("div", null, [_cache[217] || (_cache[217] = createBaseVNode("dt", null, "重连间隔", -1)), createBaseVNode("dd", null, toDisplayString(state.settings.mqtt_reconnect_seconds) + " 秒", 1)]),
							createBaseVNode("div", null, [_cache[218] || (_cache[218] = createBaseVNode("dt", null, "传输方式", -1)), createBaseVNode("dd", null, toDisplayString(mqttTransport(state.settings.mqtt_broker)), 1)])
						])
					])) : createCommentVNode("", true)])) : createCommentVNode("", true)], 64)) : page.value === "projects" ? (openBlock(), createElementBlock(Fragment, { key: 4 }, [projectNotice.value ? (openBlock(), createElementBlock("p", _hoisted_187, [createVNode(unref(circle_check_default), { "aria-hidden": "true" }), createTextVNode(toDisplayString(projectNotice.value), 1)])) : createCommentVNode("", true), createBaseVNode("div", _hoisted_188, [createBaseVNode("section", {
						class: "project-list",
						"aria-labelledby": "project-list-heading",
						"aria-busy": busy.value
					}, [createBaseVNode("div", _hoisted_190, [createBaseVNode("div", _hoisted_191, [_cache[219] || (_cache[219] = createBaseVNode("h2", { id: "project-list-heading" }, "项目列表", -1)), state.projects ? (openBlock(), createElementBlock("span", _hoisted_192, toDisplayString(projectSearch.value.trim() ? `${filteredProjects.value.length} / ${state.projects.length}` : `共 ${state.projects.length} 个`), 1)) : createCommentVNode("", true)]), createVNode(unref(ElInput), {
						modelValue: projectSearch.value,
						"onUpdate:modelValue": _cache[48] || (_cache[48] = ($event) => projectSearch.value = $event),
						"prefix-icon": unref(search_default),
						"aria-label": "搜索项目",
						placeholder: "搜索项目名称或编号",
						clearable: ""
					}, null, 8, ["modelValue", "prefix-icon"])]), filteredProjects.value.length ? (openBlock(), createElementBlock("ul", _hoisted_193, [(openBlock(true), createElementBlock(Fragment, null, renderList(filteredProjects.value, (project) => {
						return openBlock(), createElementBlock("li", { key: project.id }, [createBaseVNode("button", {
							type: "button",
							class: "project-picker",
							"aria-pressed": project.id === activeProjectId.value,
							onClick: ($event) => {
								selectedProjectId.value = project.id;
								projectNotice.value = "";
							}
						}, [
							createBaseVNode("span", _hoisted_195, [createVNode(unref(folder_opened_default), { "aria-hidden": "true" })]),
							createBaseVNode("span", _hoisted_196, [createBaseVNode("strong", null, toDisplayString(project.name), 1), createBaseVNode("small", null, toDisplayString(project.id), 1)]),
							createVNode(unref(arrow_right_default), {
								class: "project-picker-arrow",
								"aria-hidden": "true"
							})
						], 8, _hoisted_194)]);
					}), 128))])) : (openBlock(), createElementBlock("div", _hoisted_197, [createBaseVNode("p", null, toDisplayString(busy.value ? "正在读取项目…" : refreshError.value ? "项目列表暂不可用" : projectSearch.value.trim() && state.projects?.length ? "没有匹配的项目" : "暂无项目"), 1), !busy.value && !refreshError.value && projectSearch.value.trim() && state.projects?.length ? (openBlock(), createElementBlock("button", {
						key: 0,
						class: "link",
						onClick: _cache[49] || (_cache[49] = ($event) => projectSearch.value = "")
					}, "清除搜索")) : createCommentVNode("", true)]))], 8, _hoisted_189), activeProject.value ? (openBlock(), createElementBlock("div", {
						class: "project-detail",
						key: activeProject.value.id
					}, [
						createBaseVNode("section", _hoisted_198, [createBaseVNode("div", _hoisted_199, [createBaseVNode("div", _hoisted_200, [createBaseVNode("span", _hoisted_201, [createVNode(unref(folder_opened_default), { "aria-hidden": "true" })]), createBaseVNode("div", null, [createBaseVNode("h2", _hoisted_202, toDisplayString(activeProject.value.name), 1), createBaseVNode("p", _hoisted_203, [createBaseVNode("span", null, "项目编号 " + toDisplayString(activeProject.value.id), 1), !activeProject.value.number_editable ? (openBlock(), createElementBlock("span", _hoisted_204, "默认采集")) : createCommentVNode("", true)])])]), createBaseVNode("div", _hoisted_205, [createVNode(unref(ElButton), {
							icon: unref(edit_pen_default),
							onClick: _cache[50] || (_cache[50] = ($event) => openProject(activeProject.value))
						}, {
							default: withCtx(() => [..._cache[220] || (_cache[220] = [createTextVNode("编辑项目", -1)])]),
							_: 1
						}, 8, ["icon"]), createVNode(unref(ElButton), {
							icon: unref(document_default),
							type: "primary",
							onClick: _cache[51] || (_cache[51] = ($event) => showProjectFiles(activeProject.value.id))
						}, {
							default: withCtx(() => [..._cache[221] || (_cache[221] = [createTextVNode("查看 SAC 文件", -1)])]),
							_: 1
						}, 8, ["icon"])])]), createBaseVNode("dl", _hoisted_206, [
							createBaseVNode("div", null, [createBaseVNode("dt", null, [createVNode(unref(connection_default), { "aria-hidden": "true" }), _cache[222] || (_cache[222] = createTextVNode("台站", -1))]), createBaseVNode("dd", null, toDisplayString(unref(formatCount)(projectStations.value?.length)), 1)]),
							createBaseVNode("div", null, [createBaseVNode("dt", null, [createVNode(unref(document_default), { "aria-hidden": "true" }), _cache[223] || (_cache[223] = createTextVNode("SAC 文件", -1))]), createBaseVNode("dd", null, toDisplayString(unref(formatCount)(activeProject.value.files)), 1)]),
							createBaseVNode("div", null, [createBaseVNode("dt", null, [createVNode(unref(box_default), { "aria-hidden": "true" }), _cache[224] || (_cache[224] = createTextVNode("归档数据量", -1))]), createBaseVNode("dd", null, toDisplayString(size(activeProject.value.bytes)), 1)])
						])]),
						createBaseVNode("section", _hoisted_207, [
							createBaseVNode("div", _hoisted_208, [_cache[226] || (_cache[226] = createBaseVNode("h2", { id: "project-stations-heading" }, "项目台站", -1)), createBaseVNode("div", _hoisted_209, [createVNode(unref(ElInput), {
								modelValue: projectStationSearch.value,
								"onUpdate:modelValue": _cache[52] || (_cache[52] = ($event) => projectStationSearch.value = $event),
								"prefix-icon": unref(search_default),
								class: "station-search",
								"aria-label": "搜索项目台站",
								placeholder: "搜索台站编号或名称",
								clearable: ""
							}, null, 8, ["modelValue", "prefix-icon"]), createVNode(unref(ElButton), {
								icon: unref(plus_default),
								plain: "",
								disabled: savingProjectStation.value,
								onClick: _cache[53] || (_cache[53] = ($event) => editProjectStation())
							}, {
								default: withCtx(() => [..._cache[225] || (_cache[225] = [createTextVNode("登记台站", -1)])]),
								_: 1
							}, 8, ["icon", "disabled"])])]),
							stationForm.mode ? (openBlock(), createElementBlock("form", {
								key: 0,
								ref_key: "stationEditor",
								ref: stationEditor,
								class: "interactive-form station-form project-station-editor",
								onSubmit: withModifiers(saveStation, ["prevent"])
							}, [
								createBaseVNode("label", null, [_cache[227] || (_cache[227] = createTextVNode("台站编号", -1)), createVNode(unref(ElInput), {
									modelValue: stationForm.station,
									"onUpdate:modelValue": _cache[54] || (_cache[54] = ($event) => stationForm.station = $event),
									modelModifiers: { trim: true },
									disabled: stationForm.mode === "edit" || savingProjectStation.value,
									required: ""
								}, null, 8, ["modelValue", "disabled"])]),
								createBaseVNode("label", null, [_cache[228] || (_cache[228] = createTextVNode("台站名称", -1)), createVNode(unref(ElInput), {
									modelValue: stationForm.name,
									"onUpdate:modelValue": _cache[55] || (_cache[55] = ($event) => stationForm.name = $event),
									modelModifiers: { trim: true },
									disabled: savingProjectStation.value,
									required: ""
								}, null, 8, ["modelValue", "disabled"])]),
								stationForm.error ? (openBlock(), createElementBlock("p", _hoisted_210, toDisplayString(stationForm.error), 1)) : createCommentVNode("", true),
								createBaseVNode("div", _hoisted_211, [createVNode(unref(ElButton), {
									disabled: savingProjectStation.value,
									onClick: _cache[56] || (_cache[56] = ($event) => stationForm.mode = "")
								}, {
									default: withCtx(() => [..._cache[229] || (_cache[229] = [createTextVNode("取消", -1)])]),
									_: 1
								}, 8, ["disabled"]), createVNode(unref(ElButton), {
									class: "save-button",
									type: "primary",
									"native-type": "submit",
									loading: savingProjectStation.value,
									disabled: !canSaveStation.value
								}, {
									default: withCtx(() => [..._cache[230] || (_cache[230] = [createTextVNode("保存台站", -1)])]),
									_: 1
								}, 8, ["loading", "disabled"])])
							], 544)) : createCommentVNode("", true),
							projectStationError.value ? (openBlock(), createElementBlock("div", _hoisted_212, [createBaseVNode("p", _hoisted_213, toDisplayString(projectStationError.value), 1), createBaseVNode("button", {
								class: "link",
								onClick: loadProjectStations
							}, "重试")])) : createCommentVNode("", true),
							createBaseVNode("div", {
								class: "table-scroll",
								"aria-busy": projectStationsLoading.value
							}, [createBaseVNode("table", null, [_cache[231] || (_cache[231] = createBaseVNode("thead", null, [createBaseVNode("tr", null, [
								createBaseVNode("th", { scope: "col" }, "台站编号"),
								createBaseVNode("th", { scope: "col" }, "台站名称"),
								createBaseVNode("th", { scope: "col" }, "操作")
							])], -1)), createBaseVNode("tbody", null, [(openBlock(true), createElementBlock(Fragment, null, renderList(unref(shownProjectStations), (station) => {
								return openBlock(), createElementBlock("tr", { key: station.station }, [
									createBaseVNode("td", null, toDisplayString(station.station), 1),
									createBaseVNode("td", null, toDisplayString(station.name || "—"), 1),
									createBaseVNode("td", null, [createBaseVNode("button", {
										class: "link",
										"aria-label": `编辑台站 ${station.station} 的名称`,
										disabled: savingProjectStation.value,
										onClick: ($event) => editProjectStation(station)
									}, "编辑名称", 8, _hoisted_215)])
								]);
							}), 128)), !unref(shownProjectStations).length ? (openBlock(), createElementBlock("tr", _hoisted_216, [createBaseVNode("td", _hoisted_217, [createBaseVNode("p", null, toDisplayString(projectStationsLoading.value ? "正在读取台站…" : projectStationError.value ? "台站列表暂不可用" : projectStationSearch.value.trim() ? "没有匹配的台站" : "暂无台站"), 1), !projectStationsLoading.value && !projectStationError.value && projectStationSearch.value.trim() ? (openBlock(), createElementBlock("button", {
								key: 0,
								class: "link",
								onClick: _cache[57] || (_cache[57] = ($event) => projectStationSearch.value = "")
							}, "清除搜索")) : createCommentVNode("", true)])])) : createCommentVNode("", true)])])], 8, _hoisted_214),
							projectStations.value?.length ? (openBlock(), createElementBlock("footer", _hoisted_218, [createBaseVNode("span", null, toDisplayString(projectStationSearch.value.trim() ? `匹配 ${filteredProjectStations.value.length} 台` : `共 ${projectStations.value.length} 台`), 1), unref(projectStationPageCount) > 1 ? (openBlock(), createElementBlock(Fragment, { key: 0 }, [
								createBaseVNode("span", null, "第 " + toDisplayString(unref(projectStationPage)) + " / " + toDisplayString(unref(projectStationPageCount)) + " 页", 1),
								createVNode(unref(ElButton), {
									disabled: unref(projectStationPage) === 1,
									onClick: _cache[58] || (_cache[58] = ($event) => projectStationPage.value--)
								}, {
									default: withCtx(() => [..._cache[232] || (_cache[232] = [createTextVNode("上一页", -1)])]),
									_: 1
								}, 8, ["disabled"]),
								createVNode(unref(ElButton), {
									disabled: unref(projectStationPage) === unref(projectStationPageCount),
									onClick: _cache[59] || (_cache[59] = ($event) => projectStationPage.value++)
								}, {
									default: withCtx(() => [..._cache[233] || (_cache[233] = [createTextVNode("下一页", -1)])]),
									_: 1
								}, 8, ["disabled"])
							], 64)) : createCommentVNode("", true)])) : createCommentVNode("", true)
						]),
						activeProject.value.number_editable ? (openBlock(), createElementBlock("footer", _hoisted_219, [createBaseVNode("button", {
							class: "link project-delete",
							onClick: _cache[60] || (_cache[60] = ($event) => openProject(activeProject.value, "project-delete"))
						}, [createVNode(unref(delete_default), { "aria-hidden": "true" }), _cache[234] || (_cache[234] = createTextVNode("删除项目", -1))])])) : createCommentVNode("", true)
					])) : (openBlock(), createElementBlock("div", _hoisted_220, [createVNode(unref(folder_opened_default), { "aria-hidden": "true" }), createBaseVNode("p", null, toDisplayString(busy.value ? "正在读取项目…" : refreshError.value ? "项目详情暂不可用" : "新建项目后可登记台站并查看 SAC 文件"), 1)]))])], 64)) : (openBlock(), createElementBlock(Fragment, { key: 5 }, [
						page.value === "stations" ? (openBlock(), createElementBlock("nav", _hoisted_221, [createBaseVNode("button", {
							type: "button",
							"aria-pressed": stationSource.value === "mqtt",
							onClick: _cache[61] || (_cache[61] = ($event) => stationSource.value = "mqtt")
						}, [createVNode(unref(connection_default)), _cache[235] || (_cache[235] = createTextVNode("MQTT 台站", -1))], 8, _hoisted_222), createBaseVNode("button", {
							type: "button",
							"aria-pressed": stationSource.value === "jopens",
							onClick: _cache[62] || (_cache[62] = ($event) => stationSource.value = "jopens")
						}, [createVNode(unref(data_line_default)), _cache[236] || (_cache[236] = createTextVNode("JOPENS 台站", -1))], 8, _hoisted_223)])) : createCommentVNode("", true),
						page.value === "files" ? (openBlock(), createElementBlock("nav", _hoisted_224, [createBaseVNode("button", {
							type: "button",
							"aria-pressed": !directoryVisible.value,
							onClick: _cache[63] || (_cache[63] = ($event) => switchFileView(false))
						}, [createVNode(unref(search_default)), _cache[237] || (_cache[237] = createTextVNode("文件检索", -1))], 8, _hoisted_225), createBaseVNode("button", {
							type: "button",
							"aria-pressed": directoryVisible.value,
							onClick: _cache[64] || (_cache[64] = ($event) => switchFileView(true))
						}, [createVNode(unref(folder_opened_default)), _cache[238] || (_cache[238] = createTextVNode("目录索引", -1))], 8, _hoisted_226)])) : createCommentVNode("", true),
						page.value === "stations" && stationSource.value === "jopens" ? (openBlock(), createBlock(Jopens_default, {
							key: 2,
							ref_key: "jopensStations",
							ref: jopensStations,
							view: "stations",
							api,
							"projects-for-station": projectsForStation,
							onPreview: previewLive,
							onOnline: _cache[65] || (_cache[65] = ($event) => pruneLivePreview($event, true))
						}, null, 512)) : (openBlock(), createElementBlock("article", {
							key: 3,
							class: normalizeClass(["panel table-panel", {
								"mqtt-stations": page.value === "stations",
								"file-panel": page.value === "files",
								"directory-panel": directoryVisible.value
							}]),
							"aria-label": directoryVisible.value ? "SAC 文件目录索引" : void 0
						}, [
							page.value === "stations" ? (openBlock(), createElementBlock(Fragment, { key: 0 }, [
								createBaseVNode("div", _hoisted_228, [createBaseVNode("h2", null, [_cache[239] || (_cache[239] = createTextVNode("MQTT 台站列表 ", -1)), stationLive.value ? (openBlock(), createElementBlock("span", _hoisted_229, "在线 " + toDisplayString(stationLive.value.online) + " 台", 1)) : createCommentVNode("", true)]), createBaseVNode("small", null, "实时状态每 " + toDisplayString(unref(3)) + " 秒刷新", 1)]),
								createVNode(unref(StationFilters), {
									search: unref(stationSearch),
									"onUpdate:search": _cache[66] || (_cache[66] = ($event) => /* @__PURE__ */ isRef(stationSearch) ? stationSearch.value = $event : null),
									filter: unref(stationFilter),
									"onUpdate:filter": _cache[67] || (_cache[67] = ($event) => /* @__PURE__ */ isRef(stationFilter) ? stationFilter.value = $event : null),
									label: "搜索 MQTT 台站"
								}, null, 8, ["search", "filter"]),
								confirmingRemoval.value ? (openBlock(), createElementBlock("p", _hoisted_230, "仅删除所选 " + toDisplayString(offlineChoices.value.size) + " 个离线台站的状态记录，保留 SAC 文件和项目归属。重新上线后自动恢复显示。", 1)) : createCommentVNode("", true),
								removalError.value ? (openBlock(), createElementBlock("p", _hoisted_231, toDisplayString(removalError.value), 1)) : createCommentVNode("", true),
								liveError.value ? (openBlock(), createElementBlock("p", _hoisted_232, "台站在线状态暂不可用")) : createCommentVNode("", true)
							], 64)) : createCommentVNode("", true),
							page.value === "files" ? (openBlock(), createElementBlock("form", {
								key: 1,
								class: "panel-heading search archive-search",
								onSubmit: _cache[76] || (_cache[76] = withModifiers(($event) => directoryVisible.value ? browseDirectory(directoryParts.value) : searchFiles(), ["prevent"]))
							}, [directoryVisible.value ? (openBlock(), createElementBlock(Fragment, { key: 0 }, [
								createBaseVNode("select", {
									"aria-label": "存储位置",
									value: directoryTarget.value,
									onChange: _cache[68] || (_cache[68] = ($event) => browseDirectory([], $event.target.value))
								}, [_cache[240] || (_cache[240] = createBaseVNode("option", { value: "" }, "本地磁盘", -1)), (openBlock(true), createElementBlock(Fragment, null, renderList(directoryTargets.value, (id) => {
									return openBlock(), createElementBlock("option", {
										key: id,
										value: id
									}, "归档 · " + toDisplayString(id), 9, _hoisted_234);
								}), 128))], 40, _hoisted_233),
								createVNode(unref(ElInput), {
									modelValue: directoryQuery.value,
									"onUpdate:modelValue": _cache[69] || (_cache[69] = ($event) => directoryQuery.value = $event),
									"prefix-icon": unref(search_default),
									placeholder: "筛选当前目录的文件或子目录",
									clearable: "",
									"aria-label": "筛选当前目录"
								}, null, 8, ["modelValue", "prefix-icon"]),
								createVNode(unref(ElButton), {
									"native-type": "button",
									icon: unref(refresh_right_default),
									loading: directoryLoading.value,
									onClick: _cache[70] || (_cache[70] = ($event) => browseDirectory(directoryParts.value))
								}, {
									default: withCtx(() => [..._cache[241] || (_cache[241] = [createTextVNode("刷新", -1)])]),
									_: 1
								}, 8, ["icon", "loading"])
							], 64)) : (openBlock(), createElementBlock(Fragment, { key: 1 }, [
								createBaseVNode("label", null, [_cache[242] || (_cache[242] = createTextVNode("起始日期 ", -1)), withDirectives(createBaseVNode("input", {
									"onUpdate:modelValue": _cache[71] || (_cache[71] = ($event) => fileFrom.value = $event),
									type: "date",
									required: ""
								}, null, 512), [[vModelText, fileFrom.value]])]),
								createBaseVNode("label", null, [_cache[243] || (_cache[243] = createTextVNode("结束日期 ", -1)), withDirectives(createBaseVNode("input", {
									"onUpdate:modelValue": _cache[72] || (_cache[72] = ($event) => fileTo.value = $event),
									type: "date",
									required: ""
								}, null, 512), [[vModelText, fileTo.value]])]),
								createBaseVNode("label", null, [_cache[245] || (_cache[245] = createTextVNode("小时（北京时间） ", -1)), withDirectives(createBaseVNode("select", { "onUpdate:modelValue": _cache[73] || (_cache[73] = ($event) => fileHour.value = $event) }, [_cache[244] || (_cache[244] = createBaseVNode("option", { value: "" }, "全部小时", -1)), (openBlock(true), createElementBlock(Fragment, null, renderList(unref(fileHours), (hour) => {
									return openBlock(), createElementBlock("option", {
										key: hour,
										value: hour
									}, toDisplayString(hour) + ":00–" + toDisplayString(hour) + ":59", 9, _hoisted_235);
								}), 128))], 512), [[vModelSelect, fileHour.value]])]),
								createVNode(unref(ElInput), {
									modelValue: filter.value,
									"onUpdate:modelValue": _cache[74] || (_cache[74] = ($event) => filter.value = $event),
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
									default: withCtx(() => [..._cache[246] || (_cache[246] = [createTextVNode("搜索", -1)])]),
									_: 1
								}, 8, ["disabled"])
							], 64)), createBaseVNode("div", _hoisted_236, [
								createVNode(unref(ElButton), {
									"native-type": "button",
									type: canCompareWaves.value ? "primary" : void 0,
									disabled: !canCompareWaves.value,
									onClick: _cache[75] || (_cache[75] = ($event) => preview(waveChoices.value))
								}, {
									default: withCtx(() => [_cache[247] || (_cache[247] = createTextVNode("对比波形", -1)), waveChoices.value.length ? (openBlock(), createElementBlock("span", _hoisted_237, "（" + toDisplayString(waveChoices.value.length) + "）", 1)) : createCommentVNode("", true)]),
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
									default: withCtx(() => [createTextVNode(toDisplayString(downloadingFiles.value ? "正在下载" : batches.value.length && batchIndex.value === batches.value.length ? "重新下载" : batches.value.length > 1 ? "下载第 " + (batchIndex.value + 1) + " 批" : "批量下载"), 1)]),
									_: 1
								}, 8, [
									"type",
									"icon",
									"disabled",
									"loading"
								]),
								downloadingFiles.value ? (openBlock(), createBlock(unref(ElButton), {
									key: 0,
									"native-type": "button",
									onClick: cancelBatch
								}, {
									default: withCtx(() => [..._cache[248] || (_cache[248] = [createTextVNode("取消下载", -1)])]),
									_: 1
								})) : createCommentVNode("", true)
							])], 32)) : createCommentVNode("", true),
							directoryVisible.value ? (openBlock(), createElementBlock("div", _hoisted_238, [createBaseVNode("nav", _hoisted_239, [createBaseVNode("button", { onClick: _cache[77] || (_cache[77] = ($event) => browseDirectory([])) }, "根目录"), (openBlock(true), createElementBlock(Fragment, null, renderList(directoryParts.value, (part, i) => {
								return openBlock(), createElementBlock(Fragment, { key: i }, [_cache[249] || (_cache[249] = createTextVNode(" / ", -1)), createBaseVNode("button", { onClick: ($event) => browseDirectory(directoryParts.value.slice(0, i + 1)) }, toDisplayString(part), 9, _hoisted_240)], 64);
							}), 128))]), directoryLoading.value ? (openBlock(), createElementBlock("p", _hoisted_241, "正在读取目录…")) : directoryError.value ? (openBlock(), createElementBlock("p", _hoisted_242, toDisplayString(directoryError.value), 1)) : (openBlock(), createElementBlock("div", _hoisted_243, [createBaseVNode("span", null, [createTextVNode("当前目录有 " + toDisplayString(directoryEntries.value.length - directoryCount.value) + " 个子目录，" + toDisplayString(directoryCount.value) + " 个 SAC 文件 ", 1), directoryQuery.value.trim() ? (openBlock(), createElementBlock(Fragment, { key: 0 }, [createTextVNode(" · 匹配 " + toDisplayString(directoryMatches.value.length) + " 项", 1)], 64)) : createCommentVNode("", true)])]))])) : createCommentVNode("", true),
							page.value === "files" && waveChoices.value.length ? (openBlock(), createElementBlock("p", _hoisted_244, [createTextVNode(" 已选 " + toDisplayString(waveChoices.value.length) + " 个文件，约 " + toDisplayString(size(selectedBytes.value)) + " · 已发起 " + toDisplayString(batchIndex.value) + "/" + toDisplayString(batches.value.length) + " 批下载（每包最多 512 MiB，单文件直接下载） ", 1), createBaseVNode("button", {
								type: "button",
								class: "link",
								disabled: downloadingFiles.value,
								onClick: clearFileSelection
							}, "清空选择", 8, _hoisted_245)])) : createCommentVNode("", true),
							page.value === "files" && batchError.value ? (openBlock(), createElementBlock("p", _hoisted_246, toDisplayString(batchError.value), 1)) : createCommentVNode("", true),
							page.value === "files" && !directoryVisible.value && fileQuery.value.project ? (openBlock(), createElementBlock("div", _hoisted_247, [createBaseVNode("span", _hoisted_248, "项目 " + toDisplayString(fileQuery.value.project), 1), createBaseVNode("button", {
								class: "link",
								onClick: _cache[78] || (_cache[78] = ($event) => showProjectFiles(""))
							}, "查看全部项目")])) : createCommentVNode("", true),
							createBaseVNode("div", {
								class: normalizeClass(["table-scroll", { "file-table": page.value === "files" }]),
								tabindex: page.value === "files" ? 0 : void 0,
								role: page.value === "files" ? "region" : void 0,
								"aria-label": page.value === "files" ? "SAC 文件表格" : void 0
							}, [createBaseVNode("table", null, [createBaseVNode("thead", null, [createBaseVNode("tr", null, [(openBlock(true), createElementBlock(Fragment, null, renderList(listColumns.value, ([key, label]) => {
								return openBlock(), createElementBlock("th", {
									key,
									scope: "col",
									"aria-sort": page.value === "files" ? key === activeOrder.value.key ? activeOrder.value.descending ? "descending" : "ascending" : "none" : void 0
								}, [page.value === "files" ? (openBlock(), createElementBlock("button", {
									key: 0,
									class: "file-sort",
									type: "button",
									onClick: ($event) => sortFiles(key)
								}, [createTextVNode(toDisplayString(label) + " ", 1), createBaseVNode("span", _hoisted_252, toDisplayString(key !== activeOrder.value.key ? "↕" : activeOrder.value.descending ? "↓" : "↑"), 1)], 8, _hoisted_251)) : (openBlock(), createElementBlock(Fragment, { key: 1 }, [createTextVNode(toDisplayString(label), 1)], 64))], 8, _hoisted_250);
							}), 128)), page.value === "files" ? (openBlock(), createElementBlock("th", _hoisted_253, "操作")) : page.value === "stations" ? (openBlock(), createBlock(unref(LiveActions), {
								key: 1,
								count: chosenStations.value.length,
								"offline-count": offlineChoices.value.size,
								confirming: confirmingRemoval.value,
								deleting: deletingStation.value,
								onRemove: _cache[79] || (_cache[79] = ($event) => confirmingRemoval.value = true),
								onCancel: _cache[80] || (_cache[80] = ($event) => confirmingRemoval.value = false),
								onConfirm: deleteOfflineStations,
								onPreview: _cache[81] || (_cache[81] = ($event) => previewLive(chosenStations.value)),
								onClear: clearStationChoices
							}, null, 8, [
								"count",
								"offline-count",
								"confirming",
								"deleting"
							])) : createCommentVNode("", true)])]), createBaseVNode("tbody", null, [(openBlock(true), createElementBlock(Fragment, null, renderList(rows.value, (row, i) => {
								return openBlock(), createElementBlock("tr", {
									key: page.value === "stations" ? stationKey(row) : row.id ?? row.name ?? i,
									class: normalizeClass({ "file-selected": page.value === "stations" ? isChosen(row) : waveChoiceIDs.value.has(row.id) })
								}, [
									(openBlock(true), createElementBlock(Fragment, null, renderList(listColumns.value, ([key]) => {
										return openBlock(), createElementBlock("td", { key }, [directoryVisible.value && key === "name" ? (openBlock(), createElementBlock(Fragment, { key: 0 }, [row.folder ? (openBlock(), createElementBlock("button", {
											key: 0,
											class: "directory-entry link",
											type: "button",
											onClick: ($event) => browseDirectory([...directoryParts.value, row.name])
										}, [createVNode(unref(folder_opened_default)), createTextVNode(toDisplayString(row.name) + "/", 1)], 8, _hoisted_254)) : (openBlock(), createElementBlock("button", {
											key: 1,
											class: "directory-entry link",
											type: "button",
											title: row.name,
											onClick: ($event) => preview([row])
										}, [createVNode(unref(document_default)), createTextVNode(toDisplayString(row.name), 1)], 8, _hoisted_255)), !row.folder ? (openBlock(), createElementBlock("small", _hoisted_256, [
											createTextVNode(toDisplayString(showCell(row, "station")) + " · " + toDisplayString(showCell(row, "channel")) + " · " + toDisplayString(showCell(row, "sample_rate_hz")) + " · " + toDisplayString(size(row.size)), 1),
											_cache[250] || (_cache[250] = createBaseVNode("br", null, null, -1)),
											createTextVNode(" 开始 " + toDisplayString(showCell(row, "start")), 1),
											_cache[251] || (_cache[251] = createBaseVNode("br", null, null, -1)),
											createTextVNode(" 总点数 " + toDisplayString(showCell(row, "points")) + " · 有效 " + toDisplayString(showCell(row, "recorded_points")) + " · 缺失 " + toDisplayString(showCell(row, "missing")), 1)
										])) : createCommentVNode("", true)], 64)) : key === "status" ? (openBlock(), createBlock(unref(StationStatus), {
											key: 1,
											status: row.status
										}, null, 8, ["status"])) : (openBlock(), createElementBlock(Fragment, { key: 2 }, [createTextVNode(toDisplayString(showCell(row, key)), 1)], 64))]);
									}), 128)),
									page.value === "stations" ? (openBlock(), createBlock(unref(LiveActions), {
										key: 0,
										row,
										selected: isChosen(row),
										deleting: deletingStation.value,
										onToggle: ($event) => toggleStation(row),
										onPreview: ($event) => previewLive([row])
									}, null, 8, [
										"row",
										"selected",
										"deleting",
										"onToggle",
										"onPreview"
									])) : createCommentVNode("", true),
									page.value === "files" ? (openBlock(), createElementBlock("td", _hoisted_257, [!row.folder ? (openBlock(), createElementBlock("div", _hoisted_258, [
										createBaseVNode("label", _hoisted_259, [createBaseVNode("input", {
											type: "checkbox",
											"aria-label": `选择 ${row.name}`,
											checked: waveChoiceIDs.value.has(row.id),
											onChange: ($event) => toggleWaveChoice(row)
										}, null, 40, _hoisted_260), createBaseVNode("span", _hoisted_261, [createVNode(unref(check_default))])]),
										createBaseVNode("button", {
											type: "button",
											class: "file-action",
											"aria-label": "查看波形",
											onClick: ($event) => preview([row])
										}, [createVNode(unref(data_line_default), { "aria-hidden": "true" })], 8, _hoisted_262),
										createBaseVNode("button", {
											type: "button",
											class: "file-action",
											"aria-label": "数据下载",
											onClick: ($event) => download(row)
										}, [createVNode(unref(download_default), { "aria-hidden": "true" })], 8, _hoisted_263)
									])) : createCommentVNode("", true)])) : createCommentVNode("", true)
								], 2);
							}), 128))])])], 10, _hoisted_249),
							directoryVisible.value && !rows.value.length && !directoryError.value && !directoryLoading.value ? (openBlock(), createElementBlock("div", _hoisted_264, [createVNode(unref(folder_opened_default), { "aria-hidden": "true" }), createTextVNode(toDisplayString(directoryQuery.value.trim() ? "没有匹配项" : "此目录下没有子目录或 SAC 文件"), 1)])) : createCommentVNode("", true),
							!directoryVisible.value && !rows.value.length ? (openBlock(), createElementBlock("div", _hoisted_265, [!busy.value ? (openBlock(), createBlock(unref(folder_opened_default), {
								key: 0,
								"aria-hidden": "true"
							})) : createCommentVNode("", true), createTextVNode(toDisplayString(busy.value ? "加载中…" : "暂无记录"), 1)])) : createCommentVNode("", true),
							directoryVisible.value ? (openBlock(), createBlock(_sfc_main$2, {
								key: 8,
								total: directoryMatches.value.length,
								unit: "项",
								size: unref(directoryLimit),
								page: unref(directoryPage),
								pages: unref(directoryPages),
								onChange: _cache[82] || (_cache[82] = ($event) => directoryPage.value = $event),
								onResize: setPageSize
							}, null, 8, [
								"total",
								"size",
								"page",
								"pages"
							])) : page.value === "files" ? (openBlock(), createBlock(_sfc_main$2, {
								key: 9,
								total: state.files?.total,
								unit: "个文件",
								size: filePageSize.value,
								page: filePage.value,
								pages: filePageCount.value,
								disabled: busy.value,
								onChange: changeFilePage,
								onResize: setPageSize
							}, null, 8, [
								"total",
								"size",
								"page",
								"pages",
								"disabled"
							])) : page.value === "stations" ? (openBlock(), createBlock(_sfc_main$2, {
								key: 10,
								total: unref(filteredStations).length,
								unit: "个台站",
								size: unref(stationPageSize),
								page: unref(stationPage),
								pages: unref(stationPageCount),
								onChange: _cache[83] || (_cache[83] = ($event) => stationPage.value = $event),
								onResize: setPageSize
							}, null, 8, [
								"total",
								"size",
								"page",
								"pages"
							])) : createCommentVNode("", true)
						], 10, _hoisted_227))
					], 64)),
					(openBlock(), createBlock(KeepAlive, null, [page.value === "storage" && settingsSection.value === "jopens" ? (openBlock(), createBlock(Jopens_default, {
						key: 0,
						view: "settings",
						review: hourReview.value,
						onReviewed: _cache[84] || (_cache[84] = ($event) => hourReview.value = null),
						api,
						onDirty: _cache[85] || (_cache[85] = ($event) => settingsStatus.jopens.dirty = $event)
					}, null, 8, ["review"])) : createCommentVNode("", true)], 1024))
				])]),
				dialogMounted.value ? (openBlock(), createBlock(unref(ElDialog), {
					key: 0,
					class: normalizeClass(["console-dialog", { "wave-dialog": dialog.value === "wave" }]),
					"model-value": !!dialog.value,
					title: dialogTitle.value,
					width: dialog.value === "wave" ? "min(96vw, 1500px)" : "min(480px, 94vw)",
					"align-center": dialog.value === "wave",
					"append-to-body": "",
					"show-close": !savingProject.value,
					"close-on-click-modal": !savingProject.value,
					"close-on-press-escape": !savingProject.value,
					"onUpdate:modelValue": _cache[99] || (_cache[99] = (value) => {
						if (!value && !savingProject.value) dialog.value = "";
					}),
					onOpened: drawWave
				}, {
					default: withCtx(() => [dialog.value === "wave" ? (openBlock(), createElementBlock(Fragment, { key: 0 }, [
						createBaseVNode("div", _hoisted_266, [
							createBaseVNode("div", _hoisted_267, [createBaseVNode("button", {
								type: "button",
								"aria-pressed": waveNormalization.value === "station",
								onClick: _cache[86] || (_cache[86] = ($event) => waveNormalization.value = "station")
							}, "单台归一化", 8, _hoisted_268), createBaseVNode("button", {
								type: "button",
								"aria-pressed": waveNormalization.value === "global",
								onClick: _cache[87] || (_cache[87] = ($event) => waveNormalization.value = "global")
							}, toDisplayString(wavePageCount.value > 1 ? "本页统一归一化" : "全局归一化"), 9, _hoisted_269)]),
							createBaseVNode("div", _hoisted_270, [
								_cache[252] || (_cache[252] = createBaseVNode("span", null, "幅值倍数", -1)),
								createBaseVNode("button", {
									type: "button",
									"aria-label": "减小幅值倍数",
									disabled: waveGain.value <= .25,
									onClick: _cache[88] || (_cache[88] = ($event) => waveGain.value -= .25)
								}, "−", 8, _hoisted_271),
								createBaseVNode("output", _hoisted_272, toDisplayString(waveGain.value), 1),
								createBaseVNode("button", {
									type: "button",
									"aria-label": "增大幅值倍数",
									disabled: waveGain.value >= 8,
									onClick: _cache[89] || (_cache[89] = ($event) => waveGain.value += .25)
								}, "+", 8, _hoisted_273)
							]),
							liveStations.value ? (openBlock(), createElementBlock(Fragment, { key: 0 }, [
								createBaseVNode("span", null, "近 60 秒 · " + toDisplayString(livePaused.value ? "已暂停" : "每 2 秒刷新") + " · 峰值保留", 1),
								createBaseVNode("button", {
									type: "button",
									disabled: !livePaused.value && !waveTraces.value.length,
									onClick: _cache[90] || (_cache[90] = ($event) => livePaused.value = !livePaused.value)
								}, toDisplayString(livePaused.value ? "继续刷新" : "暂停刷新"), 9, _hoisted_274),
								createBaseVNode("span", _hoisted_275, toDisplayString([...new Set(waveTraces.value.map(({ header }) => header.channel + " " + Math.round(1 / header.delta) + " Hz"))].join(" · ")), 1)
							], 64)) : (openBlock(), createElementBlock(Fragment, { key: 1 }, [
								createBaseVNode("label", null, [_cache[253] || (_cache[253] = createTextVNode("降采样间隔（毫秒） ", -1)), withDirectives(createBaseVNode("select", { "onUpdate:modelValue": _cache[91] || (_cache[91] = ($event) => waveInterval.value = $event) }, [(openBlock(), createElementBlock(Fragment, null, renderList([
									40,
									80,
									160,
									320,
									640,
									1e3
								], (interval) => {
									return createBaseVNode("option", {
										key: interval,
										value: interval
									}, toDisplayString(interval), 9, _hoisted_276);
								}), 64))], 512), [[
									vModelSelect,
									waveInterval.value,
									void 0,
									{ number: true }
								]])]),
								createBaseVNode("label", null, [_cache[255] || (_cache[255] = createTextVNode("降采样方式 ", -1)), withDirectives(createBaseVNode("select", { "onUpdate:modelValue": _cache[92] || (_cache[92] = ($event) => waveSampling.value = $event) }, [..._cache[254] || (_cache[254] = [createBaseVNode("option", { value: "decimate" }, "抽取法降采样", -1), createBaseVNode("option", { value: "extrema" }, "峰值保留", -1)])], 512), [[vModelSelect, waveSampling.value]])]),
								effectiveIntervals.value.some((interval) => Math.abs(interval - waveInterval.value) > .05) ? (openBlock(), createElementBlock("span", _hoisted_277, "实际间隔 " + toDisplayString(effectiveIntervals.value.join(" / ")) + " ms", 1)) : createCommentVNode("", true)
							], 64))
						]),
						wavePageCount.value > 1 ? (openBlock(), createElementBlock("div", _hoisted_278, [
							createBaseVNode("button", {
								type: "button",
								disabled: wavePage.value === 1 || liveStations.value && livePaused.value,
								onClick: _cache[93] || (_cache[93] = ($event) => wavePage.value--)
							}, "上一页", 8, _hoisted_279),
							createBaseVNode("span", _hoisted_280, "第 " + toDisplayString(wavePage.value) + " / " + toDisplayString(wavePageCount.value) + " 页 · " + toDisplayString(liveStations.value ? liveCountLabel.value : waveRows.value.length + " 条波形"), 1),
							createBaseVNode("button", {
								type: "button",
								disabled: wavePage.value === wavePageCount.value || liveStations.value && livePaused.value,
								onClick: _cache[94] || (_cache[94] = ($event) => wavePage.value++)
							}, "下一页", 8, _hoisted_281)
						])) : createCommentVNode("", true),
						liveStations.value && liveNotice.value ? (openBlock(), createElementBlock("p", _hoisted_282, toDisplayString(liveNotice.value), 1)) : createCommentVNode("", true),
						waveFailures.value.length ? (openBlock(), createElementBlock("div", _hoisted_283, [createBaseVNode("p", null, toDisplayString(waveFailures.value.length) + " 个文件读取失败", 1), createBaseVNode("ul", null, [(openBlock(true), createElementBlock(Fragment, null, renderList(waveFailures.value, ({ row, error: message }) => {
							return openBlock(), createElementBlock("li", { key: row.id }, [createTextVNode(toDisplayString(row.name) + "（" + toDisplayString(message) + "） ", 1), createBaseVNode("button", {
								type: "button",
								class: "link",
								"aria-label": `重试读取 ${row.name}`,
								disabled: waveLoading.value,
								onClick: ($event) => loadWave(row.id)
							}, "重试", 8, _hoisted_284)]);
						}), 128))])])) : createCommentVNode("", true),
						withDirectives(createBaseVNode("div", {
							class: "wave-panel",
							"aria-busy": waveLoading.value
						}, [createBaseVNode("div", {
							ref_key: "waveBox",
							ref: waveBox,
							class: "wave-chart",
							role: "img",
							"aria-label": "SAC 波形图，北京时间横轴",
							style: normalizeStyle({
								minHeight: waveTraces.value.length * 64 + 21 + "px",
								visibility: !waveTraces.value.length || waveError.value ? "hidden" : "visible"
							})
						}, null, 4), waveLoading.value && !waveTraces.value.length ? (openBlock(), createElementBlock("p", _hoisted_286, "正在读取 SAC 波形…")) : waveError.value ? (openBlock(), createElementBlock("div", _hoisted_287, [createBaseVNode("p", null, toDisplayString(waveError.value), 1), !liveStations.value ? (openBlock(), createElementBlock("button", {
							key: 0,
							class: "link",
							onClick: _cache[95] || (_cache[95] = ($event) => loadWave())
						}, "重试")) : createCommentVNode("", true)])) : createCommentVNode("", true)], 8, _hoisted_285), [[vShow, waveLoading.value || waveTraces.value.length || waveError.value]])
					], 64)) : dialog.value === "project-delete" ? (openBlock(), createElementBlock("div", _hoisted_288, [
						createBaseVNode("p", null, "删除项目「" + toDisplayString(form.name) + "」（" + toDisplayString(form.originalId) + "）？已有 SAC 文件仍可在 SAC 文件页面查看和下载。", 1),
						projectFormError.value ? (openBlock(), createElementBlock("p", _hoisted_289, toDisplayString(projectFormError.value), 1)) : createCommentVNode("", true),
						createBaseVNode("div", _hoisted_290, [createVNode(unref(ElButton), {
							disabled: savingProject.value,
							onClick: _cache[96] || (_cache[96] = ($event) => dialog.value = "")
						}, {
							default: withCtx(() => [..._cache[256] || (_cache[256] = [createTextVNode("取消", -1)])]),
							_: 1
						}, 8, ["disabled"]), createVNode(unref(ElButton), {
							type: "danger",
							loading: savingProject.value,
							onClick: deleteProject
						}, {
							default: withCtx(() => [..._cache[257] || (_cache[257] = [createTextVNode("确认删除", -1)])]),
							_: 1
						}, 8, ["loading"])])
					])) : (openBlock(), createElementBlock("form", {
						key: 2,
						class: "interactive-form",
						onSubmit: withModifiers(save, ["prevent"])
					}, [
						createBaseVNode("label", null, [_cache[258] || (_cache[258] = createTextVNode("项目编号", -1)), createVNode(unref(ElInput), {
							modelValue: form.id,
							"onUpdate:modelValue": _cache[97] || (_cache[97] = ($event) => form.id = $event),
							disabled: savingProject.value || !!form.originalId && !form.numberEditable,
							required: ""
						}, null, 8, ["modelValue", "disabled"])]),
						form.originalId && !form.numberEditable ? (openBlock(), createElementBlock("small", _hoisted_291, "默认采集项目编号固定")) : createCommentVNode("", true),
						createBaseVNode("label", null, [_cache[259] || (_cache[259] = createTextVNode("项目名称", -1)), createVNode(unref(ElInput), {
							modelValue: form.name,
							"onUpdate:modelValue": _cache[98] || (_cache[98] = ($event) => form.name = $event),
							disabled: savingProject.value,
							required: ""
						}, null, 8, ["modelValue", "disabled"])]),
						projectFormError.value ? (openBlock(), createElementBlock("p", _hoisted_292, toDisplayString(projectFormError.value), 1)) : createCommentVNode("", true),
						createVNode(unref(ElButton), {
							class: "save-button",
							type: "primary",
							"native-type": "submit",
							loading: savingProject.value,
							disabled: !canSaveProject.value
						}, {
							default: withCtx(() => [createTextVNode(toDisplayString(form.originalId ? "保存" : "创建项目"), 1)]),
							_: 1
						}, 8, ["loading", "disabled"])
					], 32))]),
					_: 1
				}, 8, [
					"class",
					"model-value",
					"title",
					"width",
					"align-center",
					"show-close",
					"close-on-click-modal",
					"close-on-press-escape"
				])) : createCommentVNode("", true)
			]));
		};
	}
}).mount("#app");
export { watchEffect as $, vShow as A, getCurrentInstance as B, isBoolean as C, withInstall as D, useTimeoutFn as E, createCommentVNode as F, onBeforeUnmount as G, inject as H, createElementBlock as I, provide as J, onMounted as K, createSlots as L, computed as M, createBaseVNode as N, clamp as O, createBlock as P, watch as Q, createVNode as R, throwError as S, isClient as T, mergeProps as U, h as V, nextTick as W, resolveDynamicComponent as X, renderSlot as Y, useSlots as Z, UPDATE_MODEL_EVENT as _, useLocale as a, unref as at, useId as b, FOCUS_TRAP_INJECTION_KEY as c, isFunction$1 as ct, addUnit as d, normalizeStyle as dt, withCtx as et, getStyle as f, toDisplayString as ft, iconPropType as g, CloseComponents as h, getScrollBarWidth as i, ref as it, Teleport as j, Transition as k, ElIcon as l, isObject$2 as lt, removeClass as m, useDeprecated as n, isRef as nt, useZIndex as o, NOOP as ot, hasClass as p, openBlock as q, useGlobalConfig as r, onScopeDispose as rt, focus_trap_default$1 as s, isArray$1 as st, statusClock as t, withDirectives as tt, addClass as u, normalizeClass as ut, buildProps as v, useNamespace as w, debugWarn as x, definePropType as y, defineComponent as z };
