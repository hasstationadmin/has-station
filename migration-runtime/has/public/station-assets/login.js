// tmp/domain-mail-20261129/device-passkey-name.js
function e(e = globalThis.navigator || {}) {
	let t = String(e.userAgent || ""), n = /iPad/i.test(t) || /Macintosh/i.test(t) && Number(e.maxTouchPoints) > 1 ? "iPad" : /iPhone/i.test(t) ? "iPhone" : /Android/i.test(t) ? "Android" : /Windows/i.test(t) ? "Windows" : /Mac/i.test(t) ? "Mac" : /CrOS/i.test(t) ? "Chromebook" : /Linux/i.test(t) ? "Linux" : "This device", r = /Edg(?:A|iOS)?\//i.test(t) ? "Edge" : /SamsungBrowser\//i.test(t) ? "Samsung Internet" : /Firefox\/|FxiOS\//i.test(t) ? "Firefox" : /Chrome\/|CriOS\//i.test(t) ? "Chrome" : /Safari\//i.test(t) ? "Safari" : "";
	return r ? `${n} · ${r}` : n;
}
// node_modules/@firebase/util/dist/postinstall.mjs
var t = () => void 0, n = function(e) {
	let t = [], n = 0;
	for (let r = 0; r < e.length; r++) {
		let i = e.charCodeAt(r);
		i < 128 ? t[n++] = i : i < 2048 ? (t[n++] = i >> 6 | 192, t[n++] = i & 63 | 128) : (i & 64512) == 55296 && r + 1 < e.length && (e.charCodeAt(r + 1) & 64512) == 56320 ? (i = 65536 + ((i & 1023) << 10) + (e.charCodeAt(++r) & 1023), t[n++] = i >> 18 | 240, t[n++] = i >> 12 & 63 | 128, t[n++] = i >> 6 & 63 | 128, t[n++] = i & 63 | 128) : (t[n++] = i >> 12 | 224, t[n++] = i >> 6 & 63 | 128, t[n++] = i & 63 | 128);
	}
	return t;
}, r = function(e) {
	let t = [], n = 0, r = 0;
	for (; n < e.length;) {
		let i = e[n++];
		if (i < 128) t[r++] = String.fromCharCode(i);
		else if (i > 191 && i < 224) {
			let a = e[n++];
			t[r++] = String.fromCharCode((i & 31) << 6 | a & 63);
		} else if (i > 239 && i < 365) {
			let a = e[n++], o = e[n++], s = e[n++], c = ((i & 7) << 18 | (a & 63) << 12 | (o & 63) << 6 | s & 63) - 65536;
			t[r++] = String.fromCharCode(55296 + (c >> 10)), t[r++] = String.fromCharCode(56320 + (c & 1023));
		} else {
			let a = e[n++], o = e[n++];
			t[r++] = String.fromCharCode((i & 15) << 12 | (a & 63) << 6 | o & 63);
		}
	}
	return t.join("");
}, i = {
	byteToCharMap_: null,
	charToByteMap_: null,
	byteToCharMapWebSafe_: null,
	charToByteMapWebSafe_: null,
	ENCODED_VALS_BASE: "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789",
	get ENCODED_VALS() {
		return this.ENCODED_VALS_BASE + "+/=";
	},
	get ENCODED_VALS_WEBSAFE() {
		return this.ENCODED_VALS_BASE + "-_.";
	},
	HAS_NATIVE_SUPPORT: typeof atob == "function",
	encodeByteArray(e, t) {
		if (!Array.isArray(e)) throw Error("encodeByteArray takes an array as a parameter");
		this.init_();
		let n = t ? this.byteToCharMapWebSafe_ : this.byteToCharMap_, r = [];
		for (let t = 0; t < e.length; t += 3) {
			let i = e[t], a = t + 1 < e.length, o = a ? e[t + 1] : 0, s = t + 2 < e.length, c = s ? e[t + 2] : 0, l = i >> 2, u = (i & 3) << 4 | o >> 4, d = (o & 15) << 2 | c >> 6, f = c & 63;
			s || (f = 64, a || (d = 64)), r.push(n[l], n[u], n[d], n[f]);
		}
		return r.join("");
	},
	encodeString(e, t) {
		return this.HAS_NATIVE_SUPPORT && !t ? btoa(e) : this.encodeByteArray(n(e), t);
	},
	decodeString(e, t) {
		return this.HAS_NATIVE_SUPPORT && !t ? atob(e) : r(this.decodeStringToByteArray(e, t));
	},
	decodeStringToByteArray(e, t) {
		this.init_();
		let n = t ? this.charToByteMapWebSafe_ : this.charToByteMap_, r = [];
		for (let t = 0; t < e.length;) {
			let i = n[e.charAt(t++)], o = t < e.length ? n[e.charAt(t)] : 0;
			++t;
			let s = t < e.length ? n[e.charAt(t)] : 64;
			++t;
			let c = t < e.length ? n[e.charAt(t)] : 64;
			if (++t, i == null || o == null || s == null || c == null) throw new a();
			let l = i << 2 | o >> 4;
			if (r.push(l), s !== 64) {
				let e = o << 4 & 240 | s >> 2;
				if (r.push(e), c !== 64) {
					let e = s << 6 & 192 | c;
					r.push(e);
				}
			}
		}
		return r;
	},
	init_() {
		if (!this.byteToCharMap_) {
			this.byteToCharMap_ = {}, this.charToByteMap_ = {}, this.byteToCharMapWebSafe_ = {}, this.charToByteMapWebSafe_ = {};
			for (let e = 0; e < this.ENCODED_VALS.length; e++) this.byteToCharMap_[e] = this.ENCODED_VALS.charAt(e), this.charToByteMap_[this.byteToCharMap_[e]] = e, this.byteToCharMapWebSafe_[e] = this.ENCODED_VALS_WEBSAFE.charAt(e), this.charToByteMapWebSafe_[this.byteToCharMapWebSafe_[e]] = e, e >= this.ENCODED_VALS_BASE.length && (this.charToByteMap_[this.ENCODED_VALS_WEBSAFE.charAt(e)] = e, this.charToByteMapWebSafe_[this.ENCODED_VALS.charAt(e)] = e);
		}
	}
}, a = class extends Error {
	constructor() {
		super(...arguments), this.name = "DecodeBase64StringError";
	}
}, o = function(e) {
	let t = n(e);
	return i.encodeByteArray(t, !0);
}, s = function(e) {
	return o(e).replace(/\./g, "");
}, c = function(e) {
	try {
		return i.decodeString(e, !0);
	} catch (e) {
		console.error("base64Decode failed: ", e);
	}
	return null;
};
function l() {
	if (typeof self < "u") return self;
	if (typeof window < "u") return window;
	if (typeof global < "u") return global;
	throw Error("Unable to locate global object.");
}
var u = () => l().__FIREBASE_DEFAULTS__, d = () => {
	if (typeof process > "u" || process.env === void 0) return;
	let e = process.env.__FIREBASE_DEFAULTS__;
	if (e) return JSON.parse(e);
}, f = () => {
	if (typeof document > "u") return;
	let e;
	try {
		e = document.cookie.match(/__FIREBASE_DEFAULTS__=([^;]+)/);
	} catch {
		return;
	}
	let t = e && c(e[1]);
	return t && JSON.parse(t);
}, p = () => {
	try {
		return t() || u() || d() || f();
	} catch (e) {
		console.info(`Unable to get __FIREBASE_DEFAULTS__ due to: ${e}`);
		return;
	}
}, ee = (e) => p()?.emulatorHosts?.[e], te = () => p()?.config, ne = (e) => p()?.[`_${e}`], re = class {
	constructor() {
		this.reject = () => {}, this.resolve = () => {}, this.promise = new Promise((e, t) => {
			this.resolve = e, this.reject = t;
		});
	}
	wrapCallback(e) {
		return (t, n) => {
			t ? this.reject(t) : this.resolve(n), typeof e == "function" && (this.promise.catch(() => {}), e.length === 1 ? e(t) : e(t, n));
		};
	}
};
function m() {
	return typeof navigator < "u" && typeof navigator.userAgent == "string" ? navigator.userAgent : "";
}
function ie() {
	return typeof window < "u" && !!(window.cordova || window.phonegap || window.PhoneGap) && /ios|iphone|ipod|ipad|android|blackberry|iemobile/i.test(m());
}
function ae() {
	return typeof navigator < "u" && navigator.userAgent === "Cloudflare-Workers";
}
function oe() {
	let e = typeof chrome == "object" ? chrome.runtime : typeof browser == "object" ? browser.runtime : void 0;
	return typeof e == "object" && e.id !== void 0;
}
function se() {
	return typeof navigator == "object" && navigator.product === "ReactNative";
}
function ce() {
	let e = m();
	return e.indexOf("MSIE ") >= 0 || e.indexOf("Trident/") >= 0;
}
function le() {
	try {
		return typeof indexedDB == "object";
	} catch {
		return !1;
	}
}
function ue() {
	return new Promise((e, t) => {
		try {
			let n = !0, r = "validate-browser-context-for-indexeddb-analytics-module", i = self.indexedDB.open(r);
			i.onsuccess = () => {
				i.result.close(), n || self.indexedDB.deleteDatabase(r), e(!0);
			}, i.onupgradeneeded = () => {
				n = !1;
			}, i.onerror = () => {
				t(i.error?.message || "");
			};
		} catch (e) {
			t(e);
		}
	});
}
var de = "FirebaseError", fe = class e extends Error {
	constructor(t, n, r) {
		super(n), this.code = t, this.customData = r, this.name = de, Object.setPrototypeOf(this, e.prototype), Error.captureStackTrace && Error.captureStackTrace(this, pe.prototype.create);
	}
}, pe = class {
	constructor(e, t, n) {
		this.service = e, this.serviceName = t, this.errors = n;
	}
	create(e, ...t) {
		let n = t[0] || {}, r = `${this.service}/${e}`, i = this.errors[e], a = i ? me(i, n) : "Error";
		return new fe(r, `${this.serviceName}: ${a} (${r}).`, n);
	}
};
function me(e, t) {
	try {
		let n = 0, r = "";
		for (; n < e.length;) {
			let i = e.indexOf("{$", n);
			if (i === -1) {
				r += e.substring(n);
				break;
			}
			let a = e.indexOf("}", i + 2);
			if (a === -1) {
				r += e.substring(n);
				break;
			}
			let o = e.substring(i + 2, a), s = t[o];
			r += e.substring(n, i) + (s == null ? `<${o}?>` : String(s)), n = a + 1;
		}
		return r;
	} catch {
		return e;
	}
}
function he(e) {
	for (let t in e) if (Object.prototype.hasOwnProperty.call(e, t)) return !1;
	return !0;
}
function h(e, t) {
	if (e === t) return !0;
	let n = Object.keys(e), r = Object.keys(t);
	for (let i of n) {
		if (!r.includes(i)) return !1;
		let n = e[i], a = t[i];
		if (ge(n) && ge(a)) {
			if (!h(n, a)) return !1;
		} else if (n !== a) return !1;
	}
	for (let e of r) if (!n.includes(e)) return !1;
	return !0;
}
function ge(e) {
	return typeof e == "object" && !!e;
}
function _e(e) {
	let t = [];
	for (let [n, r] of Object.entries(e)) Array.isArray(r) ? r.forEach((e) => {
		t.push(encodeURIComponent(n) + "=" + encodeURIComponent(e));
	}) : t.push(encodeURIComponent(n) + "=" + encodeURIComponent(r));
	return t.length ? "&" + t.join("&") : "";
}
function ve(e) {
	let t = {};
	return e.replace(/^\?/, "").split("&").forEach((e) => {
		if (e) {
			let [n, r] = e.split("=");
			t[decodeURIComponent(n)] = decodeURIComponent(r);
		}
	}), t;
}
function ye(e) {
	let t = e.indexOf("?");
	if (!t) return "";
	let n = e.indexOf("#", t);
	return e.substring(t, n > 0 ? n : void 0);
}
function be(e, t) {
	let n = new xe(e, t);
	return n.subscribe.bind(n);
}
var xe = class {
	constructor(e, t) {
		this.observers = [], this.unsubscribes = [], this.observerCount = 0, this.task = Promise.resolve(), this.finalized = !1, this.onNoObservers = t, this.task.then(() => {
			e(this);
		}).catch((e) => {
			this.error(e);
		});
	}
	next(e) {
		this.forEachObserver((t) => {
			t.next(e);
		});
	}
	error(e) {
		this.forEachObserver((t) => {
			t.error(e);
		}), this.close(e);
	}
	complete() {
		this.forEachObserver((e) => {
			e.complete();
		}), this.close();
	}
	subscribe(e, t, n) {
		let r;
		if (e === void 0 && t === void 0 && n === void 0) throw Error("Missing Observer.");
		r = Se(e, [
			"next",
			"error",
			"complete"
		]) ? e : {
			next: e,
			error: t,
			complete: n
		}, r.next === void 0 && (r.next = Ce), r.error === void 0 && (r.error = Ce), r.complete === void 0 && (r.complete = Ce);
		let i = this.unsubscribeOne.bind(this, this.observers.length);
		return this.finalized && this.task.then(() => {
			try {
				this.finalError ? r.error(this.finalError) : r.complete();
			} catch {}
		}), this.observers.push(r), i;
	}
	unsubscribeOne(e) {
		this.observers !== void 0 && this.observers[e] !== void 0 && (delete this.observers[e], --this.observerCount, this.observerCount === 0 && this.onNoObservers !== void 0 && this.onNoObservers(this));
	}
	forEachObserver(e) {
		if (!this.finalized) for (let t = 0; t < this.observers.length; t++) this.sendOne(t, e);
	}
	sendOne(e, t) {
		this.task.then(() => {
			if (this.observers !== void 0 && this.observers[e] !== void 0) try {
				t(this.observers[e]);
			} catch (e) {
				typeof console < "u" && console.error && console.error(e);
			}
		});
	}
	close(e) {
		this.finalized || (this.finalized = !0, e !== void 0 && (this.finalError = e), this.task.then(() => {
			this.observers = void 0, this.onNoObservers = void 0;
		}));
	}
};
function Se(e, t) {
	if (typeof e != "object" || !e) return !1;
	for (let n of t) if (n in e && typeof e[n] == "function") return !0;
	return !1;
}
function Ce() {}
function g(e) {
	return e && e._delegate ? e._delegate : e;
}
function we(e) {
	try {
		return (e.startsWith("http://") || e.startsWith("https://") ? new URL(e).hostname : e).endsWith(".cloudworkstations.dev");
	} catch {
		return !1;
	}
}
async function Te(e) {
	return (await fetch(e, { credentials: "include" })).ok;
}
// node_modules/@firebase/component/dist/esm/index.esm.js
var Ee = class {
	constructor(e, t, n) {
		this.name = e, this.instanceFactory = t, this.type = n, this.multipleInstances = !1, this.serviceProps = {}, this.instantiationMode = "LAZY", this.onInstanceCreated = null;
	}
	setInstantiationMode(e) {
		return this.instantiationMode = e, this;
	}
	setMultipleInstances(e) {
		return this.multipleInstances = e, this;
	}
	setServiceProps(e) {
		return this.serviceProps = e, this;
	}
	setInstanceCreatedCallback(e) {
		return this.onInstanceCreated = e, this;
	}
}, _ = "[DEFAULT]", De = class {
	constructor(e, t) {
		this.name = e, this.container = t, this.component = null, this.instances = /* @__PURE__ */ new Map(), this.instancesDeferred = /* @__PURE__ */ new Map(), this.instancesOptions = /* @__PURE__ */ new Map(), this.onInitCallbacks = /* @__PURE__ */ new Map();
	}
	get(e) {
		let t = this.normalizeInstanceIdentifier(e);
		if (!this.instancesDeferred.has(t)) {
			let e = new re();
			if (this.instancesDeferred.set(t, e), this.isInitialized(t) || this.shouldAutoInitialize()) try {
				let n = this.getOrInitializeService({ instanceIdentifier: t });
				n && e.resolve(n);
			} catch {}
		}
		return this.instancesDeferred.get(t).promise;
	}
	getImmediate(e) {
		let t = this.normalizeInstanceIdentifier(e?.identifier), n = e?.optional ?? !1;
		if (this.isInitialized(t) || this.shouldAutoInitialize()) try {
			return this.getOrInitializeService({ instanceIdentifier: t });
		} catch (e) {
			if (n) return null;
			throw e;
		}
		if (n) return null;
		throw Error(`Service ${this.name} is not available`);
	}
	getComponent() {
		return this.component;
	}
	setComponent(e) {
		if (e.name !== this.name) throw Error(`Mismatching Component ${e.name} for Provider ${this.name}.`);
		if (this.component) throw Error(`Component for ${this.name} has already been provided`);
		if (this.component = e, this.shouldAutoInitialize()) {
			if (ke(e)) try {
				this.getOrInitializeService({ instanceIdentifier: _ });
			} catch {}
			for (let [e, t] of this.instancesDeferred.entries()) {
				let n = this.normalizeInstanceIdentifier(e);
				try {
					let e = this.getOrInitializeService({ instanceIdentifier: n });
					t.resolve(e);
				} catch {}
			}
		}
	}
	clearInstance(e = _) {
		this.instancesDeferred.delete(e), this.instancesOptions.delete(e), this.instances.delete(e);
	}
	async delete() {
		let e = Array.from(this.instances.values());
		await Promise.all([...e.filter((e) => "INTERNAL" in e).map((e) => e.INTERNAL.delete()), ...e.filter((e) => "_delete" in e).map((e) => e._delete())]);
	}
	isComponentSet() {
		return this.component != null;
	}
	isInitialized(e = _) {
		return this.instances.has(e);
	}
	getOptions(e = _) {
		return this.instancesOptions.get(e) || {};
	}
	initialize(e = {}) {
		let { options: t = {} } = e, n = this.normalizeInstanceIdentifier(e.instanceIdentifier);
		if (this.isInitialized(n)) throw Error(`${this.name}(${n}) has already been initialized`);
		if (!this.isComponentSet()) throw Error(`Component ${this.name} has not been registered yet`);
		let r = this.getOrInitializeService({
			instanceIdentifier: n,
			options: t
		});
		for (let [e, t] of this.instancesDeferred.entries()) n === this.normalizeInstanceIdentifier(e) && t.resolve(r);
		return r;
	}
	onInit(e, t) {
		let n = this.normalizeInstanceIdentifier(t), r = this.onInitCallbacks.get(n) ?? /* @__PURE__ */ new Set();
		r.add(e), this.onInitCallbacks.set(n, r);
		let i = this.instances.get(n);
		return i && e(i, n), () => {
			r.delete(e);
		};
	}
	invokeOnInitCallbacks(e, t) {
		let n = this.onInitCallbacks.get(t);
		if (n) for (let r of n) try {
			r(e, t);
		} catch {}
	}
	getOrInitializeService({ instanceIdentifier: e, options: t = {} }) {
		let n = this.instances.get(e);
		if (!n && this.component && (n = this.component.instanceFactory(this.container, {
			instanceIdentifier: Oe(e),
			options: t
		}), this.instances.set(e, n), this.instancesOptions.set(e, t), this.invokeOnInitCallbacks(n, e), this.component.onInstanceCreated)) try {
			this.component.onInstanceCreated(this.container, e, n);
		} catch {}
		return n || null;
	}
	normalizeInstanceIdentifier(e = _) {
		return this.component ? this.component.multipleInstances ? e : _ : e;
	}
	shouldAutoInitialize() {
		return !!this.component && this.component.instantiationMode !== "EXPLICIT";
	}
};
function Oe(e) {
	return e === _ ? void 0 : e;
}
function ke(e) {
	return e.instantiationMode === "EAGER";
}
var Ae = class {
	constructor(e) {
		this.name = e, this.providers = /* @__PURE__ */ new Map();
	}
	addComponent(e) {
		let t = this.getProvider(e.name);
		if (t.isComponentSet()) throw Error(`Component ${e.name} has already been registered with ${this.name}`);
		t.setComponent(e);
	}
	addOrOverwriteComponent(e) {
		this.getProvider(e.name).isComponentSet() && this.providers.delete(e.name), this.addComponent(e);
	}
	getProvider(e) {
		if (this.providers.has(e)) return this.providers.get(e);
		let t = new De(e, this);
		return this.providers.set(e, t), t;
	}
	getProviders() {
		return Array.from(this.providers.values());
	}
}, je = [], v;
(function(e) {
	e[e.DEBUG = 0] = "DEBUG", e[e.VERBOSE = 1] = "VERBOSE", e[e.INFO = 2] = "INFO", e[e.WARN = 3] = "WARN", e[e.ERROR = 4] = "ERROR", e[e.SILENT = 5] = "SILENT";
})(v ||= {});
var Me = {
	debug: v.DEBUG,
	verbose: v.VERBOSE,
	info: v.INFO,
	warn: v.WARN,
	error: v.ERROR,
	silent: v.SILENT
}, Ne = v.INFO, Pe = {
	[v.DEBUG]: "log",
	[v.VERBOSE]: "log",
	[v.INFO]: "info",
	[v.WARN]: "warn",
	[v.ERROR]: "error"
}, Fe = (e, t, ...n) => {
	if (t < e.logLevel) return;
	let r = (/* @__PURE__ */ new Date()).toISOString(), i = Pe[t];
	if (i) console[i](`[${r}]  ${e.name}:`, ...n);
	else throw Error(`Attempted to log a message with an invalid logType (value: ${t})`);
}, Ie = class {
	constructor(e) {
		this.name = e, this._logLevel = Ne, this._logHandler = Fe, this._userLogHandler = null, je.push(this);
	}
	get logLevel() {
		return this._logLevel;
	}
	set logLevel(e) {
		if (!(e in v)) throw TypeError(`Invalid value "${e}" assigned to \`logLevel\``);
		this._logLevel = e;
	}
	setLogLevel(e) {
		this._logLevel = typeof e == "string" ? Me[e] : e;
	}
	get logHandler() {
		return this._logHandler;
	}
	set logHandler(e) {
		if (typeof e != "function") throw TypeError("Value assigned to `logHandler` must be a function");
		this._logHandler = e;
	}
	get userLogHandler() {
		return this._userLogHandler;
	}
	set userLogHandler(e) {
		this._userLogHandler = e;
	}
	debug(...e) {
		this._userLogHandler && this._userLogHandler(this, v.DEBUG, ...e), this._logHandler(this, v.DEBUG, ...e);
	}
	log(...e) {
		this._userLogHandler && this._userLogHandler(this, v.VERBOSE, ...e), this._logHandler(this, v.VERBOSE, ...e);
	}
	info(...e) {
		this._userLogHandler && this._userLogHandler(this, v.INFO, ...e), this._logHandler(this, v.INFO, ...e);
	}
	warn(...e) {
		this._userLogHandler && this._userLogHandler(this, v.WARN, ...e), this._logHandler(this, v.WARN, ...e);
	}
	error(...e) {
		this._userLogHandler && this._userLogHandler(this, v.ERROR, ...e), this._logHandler(this, v.ERROR, ...e);
	}
}, Le = (e, t) => t.some((t) => e instanceof t), Re, ze;
function Be() {
	return Re ||= [
		IDBDatabase,
		IDBObjectStore,
		IDBIndex,
		IDBCursor,
		IDBTransaction
	];
}
function Ve() {
	return ze ||= [
		IDBCursor.prototype.advance,
		IDBCursor.prototype.continue,
		IDBCursor.prototype.continuePrimaryKey
	];
}
var He = /* @__PURE__ */ new WeakMap(), Ue = /* @__PURE__ */ new WeakMap(), We = /* @__PURE__ */ new WeakMap(), Ge = /* @__PURE__ */ new WeakMap(), Ke = /* @__PURE__ */ new WeakMap();
function qe(e) {
	let t = new Promise((t, n) => {
		let r = () => {
			e.removeEventListener("success", i), e.removeEventListener("error", a);
		}, i = () => {
			t(y(e.result)), r();
		}, a = () => {
			n(e.error), r();
		};
		e.addEventListener("success", i), e.addEventListener("error", a);
	});
	return t.then((t) => {
		t instanceof IDBCursor && He.set(t, e);
	}).catch(() => {}), Ke.set(t, e), t;
}
function Je(e) {
	if (Ue.has(e)) return;
	let t = new Promise((t, n) => {
		let r = () => {
			e.removeEventListener("complete", i), e.removeEventListener("error", a), e.removeEventListener("abort", a);
		}, i = () => {
			t(), r();
		}, a = () => {
			n(e.error || new DOMException("AbortError", "AbortError")), r();
		};
		e.addEventListener("complete", i), e.addEventListener("error", a), e.addEventListener("abort", a);
	});
	Ue.set(e, t);
}
var Ye = {
	get(e, t, n) {
		if (e instanceof IDBTransaction) {
			if (t === "done") return Ue.get(e);
			if (t === "objectStoreNames") return e.objectStoreNames || We.get(e);
			if (t === "store") return n.objectStoreNames[1] ? void 0 : n.objectStore(n.objectStoreNames[0]);
		}
		return y(e[t]);
	},
	set(e, t, n) {
		return e[t] = n, !0;
	},
	has(e, t) {
		return e instanceof IDBTransaction && (t === "done" || t === "store") || t in e;
	}
};
function Xe(e) {
	Ye = e(Ye);
}
function Ze(e) {
	return e === IDBDatabase.prototype.transaction && !("objectStoreNames" in IDBTransaction.prototype) ? function(t, ...n) {
		let r = e.call($e(this), t, ...n);
		return We.set(r, t.sort ? t.sort() : [t]), y(r);
	} : Ve().includes(e) ? function(...t) {
		return e.apply($e(this), t), y(He.get(this));
	} : function(...t) {
		return y(e.apply($e(this), t));
	};
}
function Qe(e) {
	return typeof e == "function" ? Ze(e) : (e instanceof IDBTransaction && Je(e), Le(e, Be()) ? new Proxy(e, Ye) : e);
}
function y(e) {
	if (e instanceof IDBRequest) return qe(e);
	if (Ge.has(e)) return Ge.get(e);
	let t = Qe(e);
	return t !== e && (Ge.set(e, t), Ke.set(t, e)), t;
}
var $e = (e) => Ke.get(e);
// node_modules/idb/build/index.js
function et(e, t, { blocked: n, upgrade: r, blocking: i, terminated: a } = {}) {
	let o = indexedDB.open(e, t), s = y(o);
	return r && o.addEventListener("upgradeneeded", (e) => {
		r(y(o.result), e.oldVersion, e.newVersion, y(o.transaction), e);
	}), n && o.addEventListener("blocked", (e) => n(e.oldVersion, e.newVersion, e)), s.then((e) => {
		a && e.addEventListener("close", () => a()), i && e.addEventListener("versionchange", (e) => i(e.oldVersion, e.newVersion, e));
	}).catch(() => {}), s;
}
var tt = [
	"get",
	"getKey",
	"getAll",
	"getAllKeys",
	"count"
], nt = [
	"put",
	"add",
	"delete",
	"clear"
], rt = /* @__PURE__ */ new Map();
function it(e, t) {
	if (!(e instanceof IDBDatabase && !(t in e) && typeof t == "string")) return;
	if (rt.get(t)) return rt.get(t);
	let n = t.replace(/FromIndex$/, ""), r = t !== n, i = nt.includes(n);
	if (!(n in (r ? IDBIndex : IDBObjectStore).prototype) || !(i || tt.includes(n))) return;
	let a = async function(e, ...t) {
		let a = this.transaction(e, i ? "readwrite" : "readonly"), o = a.store;
		return r && (o = o.index(t.shift())), (await Promise.all([o[n](...t), i && a.done]))[0];
	};
	return rt.set(t, a), a;
}
Xe((e) => ({
	...e,
	get: (t, n, r) => it(t, n) || e.get(t, n, r),
	has: (t, n) => !!it(t, n) || e.has(t, n)
}));
// node_modules/@firebase/app/dist/esm/index.esm.js
var at = class {
	constructor(e) {
		this.container = e;
	}
	getPlatformInfoString() {
		return this.container.getProviders().map((e) => {
			if (ot(e)) {
				let t = e.getImmediate();
				return `${t.library}/${t.version}`;
			}
			return null;
		}).filter((e) => e).join(" ");
	}
};
function ot(e) {
	return e.getComponent()?.type === "VERSION";
}
var st = "@firebase/app", ct = "0.16.5", b = new Ie("@firebase/app"), lt = "@firebase/app-compat", ut = "@firebase/analytics-compat", dt = "@firebase/analytics", ft = "@firebase/app-check-compat", pt = "@firebase/app-check", mt = "@firebase/auth", ht = "@firebase/auth-compat", gt = "@firebase/crashlytics", _t = "@firebase/database", vt = "@firebase/data-connect", yt = "@firebase/database-compat", bt = "@firebase/functions", xt = "@firebase/functions-compat", St = "@firebase/installations", Ct = "@firebase/installations-compat", wt = "@firebase/messaging", Tt = "@firebase/messaging-compat", Et = "@firebase/performance", Dt = "@firebase/performance-compat", Ot = "@firebase/remote-config", kt = "@firebase/remote-config-compat", At = "@firebase/storage", jt = "@firebase/storage-compat", Mt = "@firebase/firestore", Nt = "@firebase/ai", Pt = "@firebase/firestore-compat", Ft = "firebase", It = "13.2.0", Lt = "[DEFAULT]", Rt = {
	[st]: "fire-core",
	[lt]: "fire-core-compat",
	[dt]: "fire-analytics",
	[ut]: "fire-analytics-compat",
	[pt]: "fire-app-check",
	[ft]: "fire-app-check-compat",
	[mt]: "fire-auth",
	[ht]: "fire-auth-compat",
	[gt]: "fire-cls",
	[_t]: "fire-rtdb",
	[vt]: "fire-data-connect",
	[yt]: "fire-rtdb-compat",
	[bt]: "fire-fn",
	[xt]: "fire-fn-compat",
	[St]: "fire-iid",
	[Ct]: "fire-iid-compat",
	[wt]: "fire-fcm",
	[Tt]: "fire-fcm-compat",
	[Et]: "fire-perf",
	[Dt]: "fire-perf-compat",
	[Ot]: "fire-rc",
	[kt]: "fire-rc-compat",
	[At]: "fire-gcs",
	[jt]: "fire-gcs-compat",
	[Mt]: "fire-fst",
	[Pt]: "fire-fst-compat",
	[Nt]: "fire-vertex",
	"fire-js": "fire-js",
	[Ft]: "fire-js-all"
}, zt = /* @__PURE__ */ new Map(), Bt = /* @__PURE__ */ new Map(), Vt = /* @__PURE__ */ new Map();
function Ht(e, t) {
	try {
		e.container.addComponent(t);
	} catch (n) {
		b.debug(`Component ${t.name} failed to register with FirebaseApp ${e.name}`, n);
	}
}
function Ut(e) {
	let t = e.name;
	if (Vt.has(t)) return b.debug(`There were multiple attempts to register component ${t}.`), !1;
	Vt.set(t, e);
	for (let t of zt.values()) Ht(t, e);
	for (let t of Bt.values()) Ht(t, e);
	return !0;
}
function Wt(e, t) {
	let n = e.container.getProvider("heartbeat").getImmediate({ optional: !0 });
	return n && n.triggerHeartbeat(), e.container.getProvider(t);
}
function x(e) {
	return e != null && e.settings !== void 0;
}
var S = new pe("app", "Firebase", {
	"no-app": "No Firebase App '{$appName}' has been created - call initializeApp() first",
	"bad-app-name": "Illegal App name: '{$appName}'",
	"duplicate-app": "Firebase App named '{$appName}' already exists with different {$mismatchedParam}. Existing: '{$oldValue}'. New: '{$newValue}'.",
	"app-deleted": "Firebase App named '{$appName}' already deleted",
	"server-app-deleted": "Firebase Server App has been deleted",
	"no-options": "Need to provide options, when not being deployed to hosting via source.",
	"invalid-app-argument": "firebase.{$appName}() takes either no argument or a Firebase App instance.",
	"invalid-log-argument": "First argument to `onLog` must be null or a function.",
	"idb-open": "Error thrown when opening IndexedDB. Original error: {$originalErrorMessage}.",
	"idb-get": "Error thrown when reading from IndexedDB. Original error: {$originalErrorMessage}.",
	"idb-set": "Error thrown when writing to IndexedDB. Original error: {$originalErrorMessage}.",
	"idb-delete": "Error thrown when deleting from IndexedDB. Original error: {$originalErrorMessage}.",
	"finalization-registry-not-supported": "FirebaseServerApp deleteOnDeref field defined but the JS runtime does not support FinalizationRegistry.",
	"invalid-server-app-environment": "FirebaseServerApp is not for use in browser environments."
}), Gt = class {
	constructor(e, t, n) {
		this._isDeleted = !1, this._options = { ...e }, this._config = { ...t }, this._name = t.name, this._automaticDataCollectionEnabled = t.automaticDataCollectionEnabled, this._container = n, this.container.addComponent(new Ee("app", () => this, "PUBLIC"));
	}
	get automaticDataCollectionEnabled() {
		return this.checkDestroyed(), this._automaticDataCollectionEnabled;
	}
	set automaticDataCollectionEnabled(e) {
		this.checkDestroyed(), this._automaticDataCollectionEnabled = e;
	}
	get name() {
		return this.checkDestroyed(), this._name;
	}
	get options() {
		return this.checkDestroyed(), this._options;
	}
	get config() {
		return this.checkDestroyed(), this._config;
	}
	get container() {
		return this._container;
	}
	get isDeleted() {
		return this._isDeleted;
	}
	set isDeleted(e) {
		this._isDeleted = e;
	}
	checkDestroyed() {
		if (this.isDeleted) throw S.create("app-deleted", { appName: this._name });
	}
}, Kt = It;
function qt(e, t = {}) {
	let n = e;
	typeof t != "object" && (t = { name: t });
	let r = {
		name: Lt,
		automaticDataCollectionEnabled: !0,
		...t
	}, i = r.name;
	if (typeof i != "string" || !i) throw S.create("bad-app-name", { appName: String(i) });
	if (n ||= te(), !n) throw S.create("no-options");
	let a = zt.get(i);
	if (a) {
		if (!h(n, a.options)) throw S.create("duplicate-app", {
			appName: i,
			mismatchedParam: "options",
			oldValue: JSON.stringify(a.options),
			newValue: JSON.stringify(n)
		});
		if (h(r, a.config)) return a;
		throw S.create("duplicate-app", {
			appName: i,
			mismatchedParam: "config",
			oldValue: JSON.stringify(a.config),
			newValue: JSON.stringify(r)
		});
	}
	let o = new Ae(i);
	for (let e of Vt.values()) o.addComponent(e);
	let s = new Gt(n, r, o);
	return zt.set(i, s), s;
}
function Jt(e = Lt) {
	let t = zt.get(e);
	if (!t && e === "[DEFAULT]" && te()) return qt();
	if (!t) throw S.create("no-app", { appName: e });
	return t;
}
function Yt(e, t, n) {
	let r = Rt[e] ?? e;
	n && (r += `-${n}`);
	let i = r.match(/\s|\//), a = t.match(/\s|\//);
	if (i || a) {
		let e = [`Unable to register library "${r}" with version "${t}":`];
		i && e.push(`library name "${r}" contains illegal characters (whitespace or "/")`), i && a && e.push("and"), a && e.push(`version name "${t}" contains illegal characters (whitespace or "/")`), b.warn(e.join(" "));
	} else Ut(new Ee(`${r}-version`, () => ({
		library: r,
		version: t
	}), "VERSION"));
}
var Xt = "firebase-heartbeat-database", Zt = 1, Qt = "firebase-heartbeat-store", $t = null;
function en() {
	return $t ||= et(Xt, Zt, { upgrade: (e, t) => {
		if (t === 0) try {
			e.createObjectStore(Qt);
		} catch (e) {
			console.warn(e);
		}
	} }).catch((e) => {
		throw S.create("idb-open", { originalErrorMessage: e.message });
	}), $t;
}
async function tn(e) {
	try {
		let t = (await en()).transaction(Qt), n = await t.objectStore(Qt).get(rn(e));
		return await t.done, n;
	} catch (e) {
		if (e instanceof fe) b.warn(e.message);
		else {
			let t = S.create("idb-get", { originalErrorMessage: e?.message });
			b.warn(t.message);
		}
	}
}
async function nn(e, t) {
	try {
		let n = (await en()).transaction(Qt, "readwrite");
		await n.objectStore(Qt).put(t, rn(e)), await n.done;
	} catch (e) {
		if (e instanceof fe) b.warn(e.message);
		else {
			let t = S.create("idb-set", { originalErrorMessage: e?.message });
			b.warn(t.message);
		}
	}
}
function rn(e) {
	return `${e.name}!${e.options.appId}`;
}
var an = 1024, on = 30, sn = class {
	constructor(e) {
		this.container = e, this._heartbeatsCache = null;
		let t = this.container.getProvider("app").getImmediate();
		this._storage = new un(t), this._heartbeatsCachePromise = this._storage.read().then((e) => (this._heartbeatsCache = e, e));
	}
	async triggerHeartbeat() {
		try {
			let e = this.container.getProvider("platform-logger").getImmediate().getPlatformInfoString(), t = cn();
			if (this._heartbeatsCache?.heartbeats == null && (this._heartbeatsCache = await this._heartbeatsCachePromise, this._heartbeatsCache?.heartbeats == null) || this._heartbeatsCache.lastSentHeartbeatDate === t || this._heartbeatsCache.heartbeats.some((e) => e.date === t)) return;
			if (this._heartbeatsCache.heartbeats.push({
				date: t,
				agent: e
			}), this._heartbeatsCache.heartbeats.length > on) {
				let e = fn(this._heartbeatsCache.heartbeats);
				this._heartbeatsCache.heartbeats.splice(e, 1);
			}
			return this._storage.overwrite(this._heartbeatsCache);
		} catch (e) {
			b.warn(e);
		}
	}
	async getHeartbeatsHeader() {
		try {
			if (this._heartbeatsCache === null && await this._heartbeatsCachePromise, this._heartbeatsCache?.heartbeats == null || this._heartbeatsCache.heartbeats.length === 0) return "";
			let e = cn(), { heartbeatsToSend: t, unsentEntries: n } = ln(this._heartbeatsCache.heartbeats), r = s(JSON.stringify({
				version: 2,
				heartbeats: t
			}));
			return this._heartbeatsCache.lastSentHeartbeatDate = e, n.length > 0 ? (this._heartbeatsCache.heartbeats = n, await this._storage.overwrite(this._heartbeatsCache)) : (this._heartbeatsCache.heartbeats = [], this._storage.overwrite(this._heartbeatsCache)), r;
		} catch (e) {
			return b.warn(e), "";
		}
	}
};
function cn() {
	return (/* @__PURE__ */ new Date()).toISOString().substring(0, 10);
}
function ln(e, t = an) {
	let n = [], r = e.slice();
	for (let i of e) {
		let e = n.find((e) => e.agent === i.agent);
		if (!e) {
			if (n.push({
				agent: i.agent,
				dates: [i.date]
			}), dn(n) > t) {
				n.pop();
				break;
			}
		} else if (e.dates.push(i.date), dn(n) > t) {
			e.dates.pop();
			break;
		}
		r = r.slice(1);
	}
	return {
		heartbeatsToSend: n,
		unsentEntries: r
	};
}
var un = class {
	constructor(e) {
		this.app = e, this._canUseIndexedDBPromise = this.runIndexedDBEnvironmentCheck();
	}
	async runIndexedDBEnvironmentCheck() {
		return le() ? ue().then(() => !0).catch(() => !1) : !1;
	}
	async read() {
		if (await this._canUseIndexedDBPromise) {
			let e = await tn(this.app);
			return e?.heartbeats ? e : { heartbeats: [] };
		}
		return { heartbeats: [] };
	}
	async overwrite(e) {
		if (await this._canUseIndexedDBPromise) {
			let t = await this.read();
			return nn(this.app, {
				lastSentHeartbeatDate: e.lastSentHeartbeatDate ?? t.lastSentHeartbeatDate,
				heartbeats: e.heartbeats
			});
		}
	}
	async add(e) {
		if (await this._canUseIndexedDBPromise) {
			let t = await this.read();
			return nn(this.app, {
				lastSentHeartbeatDate: e.lastSentHeartbeatDate ?? t.lastSentHeartbeatDate,
				heartbeats: [...t.heartbeats, ...e.heartbeats]
			});
		}
	}
};
function dn(e) {
	return s(JSON.stringify({
		version: 2,
		heartbeats: e
	})).length;
}
function fn(e) {
	if (e.length === 0) return -1;
	let t = 0, n = e[0].date;
	for (let r = 1; r < e.length; r++) e[r].date < n && (n = e[r].date, t = r);
	return t;
}
function pn(e) {
	Ut(new Ee("platform-logger", (e) => new at(e), "PRIVATE")), Ut(new Ee("heartbeat", (e) => new sn(e), "PRIVATE")), Yt(st, ct, e), Yt(st, ct, "esm2020"), Yt("fire-js", "");
}
// node_modules/firebase/app/dist/esm/index.esm.js
pn(""), Yt("firebase", "13.2.0", "app");
// node_modules/@firebase/auth/dist/esm/index-Bz2J43nW.js
function mn() {
	return { "dependent-sdk-initialized-before-auth": "Another Firebase SDK was initialized and is trying to use Auth before Auth is initialized. Please be sure to call `initializeAuth` or `getAuth` before starting any other Firebase SDK." };
}
var hn = mn, gn = new pe("auth", "Firebase", mn()), _n = new Ie("@firebase/auth");
function vn(e, ...t) {
	_n.logLevel <= v.WARN && _n.warn(`Auth (${Kt}): ${e}`, ...t);
}
function yn(e, ...t) {
	_n.logLevel <= v.ERROR && _n.error(`Auth (${Kt}): ${e}`, ...t);
}
function C(e, ...t) {
	throw xn(e, ...t);
}
function w(e, ...t) {
	return xn(e, ...t);
}
function bn(e, t, n) {
	return new pe("auth", "Firebase", {
		...hn(),
		[t]: n
	}).create(t, { appName: e.name });
}
function T(e) {
	return bn(e, "operation-not-supported-in-this-environment", "Operations that alter the current user are not supported in conjunction with FirebaseServerApp");
}
function xn(e, ...t) {
	if (typeof e != "string") {
		let n = t[0], r = [...t.slice(1)];
		return r[0] && (r[0].appName = e.name), e._errorFactory.create(n, ...r);
	}
	return gn.create(e, ...t);
}
function E(e, t, ...n) {
	if (!e) throw xn(t, ...n);
}
function D(e) {
	let t = "INTERNAL ASSERTION FAILED: " + e;
	throw yn(t), Error(t);
}
function O(e, t) {
	e || D(t);
}
function Sn() {
	return typeof self < "u" && self.location?.href || "";
}
function Cn() {
	return wn() === "http:" || wn() === "https:";
}
function wn() {
	return typeof self < "u" && self.location?.protocol || null;
}
function Tn() {
	return typeof navigator < "u" && navigator && "onLine" in navigator && typeof navigator.onLine == "boolean" && (Cn() || oe() || "connection" in navigator) ? navigator.onLine : !0;
}
function En() {
	if (typeof navigator > "u") return null;
	let e = navigator;
	return e.languages && e.languages[0] || e.language || null;
}
var Dn = class {
	constructor(e, t) {
		this.shortDelay = e, this.longDelay = t, O(t > e, "Short delay should be less than long delay!"), this.isMobile = ie() || se();
	}
	get() {
		return Tn() ? this.isMobile ? this.longDelay : this.shortDelay : Math.min(5e3, this.shortDelay);
	}
};
function On(e, t) {
	O(e.emulator, "Emulator should always be set here");
	let { url: n } = e.emulator;
	return t ? `${n}${t.startsWith("/") ? t.slice(1) : t}` : n;
}
var kn = class {
	static initialize(e, t, n) {
		this.fetchImpl = e, t && (this.headersImpl = t), n && (this.responseImpl = n);
	}
	static fetch() {
		if (this.fetchImpl) return this.fetchImpl;
		if (typeof self < "u" && "fetch" in self) return self.fetch;
		if (typeof globalThis < "u" && globalThis.fetch) return globalThis.fetch;
		if (typeof fetch < "u") return fetch;
		D("Could not find fetch implementation, make sure you call FetchProvider.initialize() with an appropriate polyfill");
	}
	static headers() {
		if (this.headersImpl) return this.headersImpl;
		if (typeof self < "u" && "Headers" in self) return self.Headers;
		if (typeof globalThis < "u" && globalThis.Headers) return globalThis.Headers;
		if (typeof Headers < "u") return Headers;
		D("Could not find Headers implementation, make sure you call FetchProvider.initialize() with an appropriate polyfill");
	}
	static response() {
		if (this.responseImpl) return this.responseImpl;
		if (typeof self < "u" && "Response" in self) return self.Response;
		if (typeof globalThis < "u" && globalThis.Response) return globalThis.Response;
		if (typeof Response < "u") return Response;
		D("Could not find Response implementation, make sure you call FetchProvider.initialize() with an appropriate polyfill");
	}
}, An = {
	CREDENTIAL_MISMATCH: "custom-token-mismatch",
	MISSING_CUSTOM_TOKEN: "internal-error",
	INVALID_IDENTIFIER: "invalid-email",
	MISSING_CONTINUE_URI: "internal-error",
	INVALID_PASSWORD: "wrong-password",
	MISSING_PASSWORD: "missing-password",
	INVALID_LOGIN_CREDENTIALS: "invalid-credential",
	EMAIL_EXISTS: "email-already-in-use",
	PASSWORD_LOGIN_DISABLED: "operation-not-allowed",
	INVALID_IDP_RESPONSE: "invalid-credential",
	INVALID_PENDING_TOKEN: "invalid-credential",
	FEDERATED_USER_ID_ALREADY_LINKED: "credential-already-in-use",
	MISSING_REQ_TYPE: "internal-error",
	EMAIL_NOT_FOUND: "user-not-found",
	RESET_PASSWORD_EXCEED_LIMIT: "too-many-requests",
	EXPIRED_OOB_CODE: "expired-action-code",
	INVALID_OOB_CODE: "invalid-action-code",
	MISSING_OOB_CODE: "internal-error",
	CREDENTIAL_TOO_OLD_LOGIN_AGAIN: "requires-recent-login",
	INVALID_ID_TOKEN: "invalid-user-token",
	TOKEN_EXPIRED: "user-token-expired",
	USER_NOT_FOUND: "user-token-expired",
	TOO_MANY_ATTEMPTS_TRY_LATER: "too-many-requests",
	PASSWORD_DOES_NOT_MEET_REQUIREMENTS: "password-does-not-meet-requirements",
	INVALID_CODE: "invalid-verification-code",
	INVALID_SESSION_INFO: "invalid-verification-id",
	INVALID_TEMPORARY_PROOF: "invalid-credential",
	MISSING_SESSION_INFO: "missing-verification-id",
	SESSION_EXPIRED: "code-expired",
	MISSING_ANDROID_PACKAGE_NAME: "missing-android-pkg-name",
	UNAUTHORIZED_DOMAIN: "unauthorized-continue-uri",
	INVALID_OAUTH_CLIENT_ID: "invalid-oauth-client-id",
	ADMIN_ONLY_OPERATION: "admin-restricted-operation",
	INVALID_MFA_PENDING_CREDENTIAL: "invalid-multi-factor-session",
	MFA_ENROLLMENT_NOT_FOUND: "multi-factor-info-not-found",
	MISSING_MFA_ENROLLMENT_ID: "missing-multi-factor-info",
	MISSING_MFA_PENDING_CREDENTIAL: "missing-multi-factor-session",
	SECOND_FACTOR_EXISTS: "second-factor-already-in-use",
	SECOND_FACTOR_LIMIT_EXCEEDED: "maximum-second-factor-count-exceeded",
	BLOCKING_FUNCTION_ERROR_RESPONSE: "internal-error",
	RECAPTCHA_NOT_ENABLED: "recaptcha-not-enabled",
	MISSING_RECAPTCHA_TOKEN: "missing-recaptcha-token",
	INVALID_RECAPTCHA_TOKEN: "invalid-recaptcha-token",
	INVALID_RECAPTCHA_ACTION: "invalid-recaptcha-action",
	MISSING_CLIENT_TYPE: "missing-client-type",
	MISSING_RECAPTCHA_VERSION: "missing-recaptcha-version",
	INVALID_RECAPTCHA_VERSION: "invalid-recaptcha-version",
	INVALID_REQ_TYPE: "invalid-req-type"
}, jn = [
	"/v1/accounts:signInWithCustomToken",
	"/v1/accounts:signInWithEmailLink",
	"/v1/accounts:signInWithIdp",
	"/v1/accounts:signInWithPassword",
	"/v1/accounts:signInWithPhoneNumber",
	"/v1/token"
], Mn = new Dn(3e4, 6e4);
function k(e, t) {
	return e.tenantId && !t.tenantId ? {
		...t,
		tenantId: e.tenantId
	} : t;
}
async function A(e, t, n, r, i = {}) {
	return Nn(e, i, async () => {
		let i = {}, a = {};
		r && (t === "GET" ? a = r : i = { body: JSON.stringify(r) });
		let o = _e({
			...a,
			key: e.config.apiKey
		}).slice(1), s = await e._getAdditionalHeaders();
		s["Content-Type"] = "application/json", e.languageCode && (s["X-Firebase-Locale"] = e.languageCode);
		let c = {
			method: t,
			headers: s,
			...i
		};
		return ae() || (c.referrerPolicy = "strict-origin-when-cross-origin"), e.emulatorConfig && we(e.emulatorConfig.host) && (c.credentials = "include"), kn.fetch()(await Fn(e, e.config.apiHost, n, o), c);
	});
}
async function Nn(e, t, n) {
	e._canInitEmulator = !1;
	let r = {
		...An,
		...t
	};
	try {
		let t = new Ln(e), i = await Promise.race([n(), t.promise]);
		t.clearNetworkTimeout();
		let a = await i.json();
		if ("needConfirmation" in a) throw Rn(e, "account-exists-with-different-credential", a);
		if (i.ok && !("errorMessage" in a)) return a;
		{
			let [t, n] = (i.ok ? a.errorMessage : a.error.message).split(" : ");
			if (t === "FEDERATED_USER_ID_ALREADY_LINKED") throw Rn(e, "credential-already-in-use", a);
			if (t === "EMAIL_EXISTS") throw Rn(e, "email-already-in-use", a);
			if (t === "USER_DISABLED") throw Rn(e, "user-disabled", a);
			let o = r[t] || t.toLowerCase().replace(/[_\s]+/g, "-");
			if (n) throw bn(e, o, n);
			C(e, o);
		}
	} catch (t) {
		if (t instanceof fe) throw t;
		C(e, "network-request-failed", { message: String(t) });
	}
}
async function Pn(e, t, n, r, i = {}) {
	let a = await A(e, t, n, r, i);
	return "mfaPendingCredential" in a && C(e, "multi-factor-auth-required", { _serverResponse: a }), a;
}
async function Fn(e, t, n, r) {
	let i = `${t}${n}?${r}`, a = e, o = a.config.emulator ? On(e.config, i) : `${e.config.apiScheme}://${i}`;
	return jn.includes(n) && (await a._persistenceManagerAvailable, a._getPersistenceType() === "COOKIE") ? a._getPersistence()._getFinalTarget(o).toString() : o;
}
function In(e) {
	switch (e) {
		case "ENFORCE": return "ENFORCE";
		case "AUDIT": return "AUDIT";
		case "OFF": return "OFF";
		default: return "ENFORCEMENT_STATE_UNSPECIFIED";
	}
}
var Ln = class {
	clearNetworkTimeout() {
		clearTimeout(this.timer);
	}
	constructor(e) {
		this.auth = e, this.timer = null, this.promise = new Promise((e, t) => {
			this.timer = setTimeout(() => t(w(this.auth, "network-request-failed")), Mn.get());
		});
	}
};
function Rn(e, t, n) {
	let r = { appName: e.name };
	n.email && (r.email = n.email), n.phoneNumber && (r.phoneNumber = n.phoneNumber);
	let i = w(e, t, r);
	return i.customData._tokenResponse = n, i;
}
function zn(e) {
	return e !== void 0 && e.enterprise !== void 0;
}
var Bn = class {
	constructor(e) {
		if (this.siteKey = "", this.recaptchaEnforcementState = [], e.recaptchaKey === void 0) throw Error("recaptchaKey undefined");
		this.siteKey = e.recaptchaKey.split("/")[3], this.recaptchaEnforcementState = e.recaptchaEnforcementState;
	}
	getProviderEnforcementState(e) {
		if (!this.recaptchaEnforcementState || this.recaptchaEnforcementState.length === 0) return null;
		for (let t of this.recaptchaEnforcementState) if (t.provider && t.provider === e) return In(t.enforcementState);
		return null;
	}
	isProviderEnabled(e) {
		return this.getProviderEnforcementState(e) === "ENFORCE" || this.getProviderEnforcementState(e) === "AUDIT";
	}
	isAnyProviderEnabled() {
		return this.isProviderEnabled("EMAIL_PASSWORD_PROVIDER") || this.isProviderEnabled("PHONE_PROVIDER");
	}
};
async function Vn(e, t) {
	return A(e, "GET", "/v2/recaptchaConfig", k(e, t));
}
async function Hn(e, t) {
	return A(e, "POST", "/v1/accounts:delete", t);
}
async function Un(e, t) {
	return A(e, "POST", "/v1/accounts:lookup", t);
}
function Wn(e) {
	if (e) try {
		let t = new Date(Number(e));
		if (!isNaN(t.getTime())) return t.toUTCString();
	} catch {}
}
async function Gn(e, t = !1) {
	let n = g(e), r = await n.getIdToken(t), i = qn(r);
	E(i && i.exp && i.auth_time && i.iat, n.auth, "internal-error");
	let a = typeof i.firebase == "object" ? i.firebase : void 0, o = a?.sign_in_provider;
	return {
		claims: i,
		token: r,
		authTime: Wn(Kn(i.auth_time)),
		issuedAtTime: Wn(Kn(i.iat)),
		expirationTime: Wn(Kn(i.exp)),
		signInProvider: o || null,
		signInSecondFactor: a?.sign_in_second_factor || null
	};
}
function Kn(e) {
	return Number(e) * 1e3;
}
function qn(e) {
	let [t, n, r] = e.split(".");
	if (t === void 0 || n === void 0 || r === void 0) return yn("JWT malformed, contained fewer than 3 sections"), null;
	try {
		let e = c(n);
		return e ? JSON.parse(e) : (yn("Failed to decode base64 JWT payload"), null);
	} catch (e) {
		return yn("Caught error parsing JWT payload as JSON", e?.toString()), null;
	}
}
function Jn(e) {
	let t = qn(e);
	return E(t, "internal-error"), E(t.exp !== void 0, "internal-error"), E(t.iat !== void 0, "internal-error"), Number(t.exp) - Number(t.iat);
}
async function Yn(e, t, n = !1) {
	if (n) return t;
	try {
		return await t;
	} catch (t) {
		throw Xn(t) && e.auth.currentUser === e && await e.auth.signOut(), t;
	}
}
function Xn(e) {
	return e instanceof fe ? e.code === "auth/user-disabled" || e.code === "auth/user-token-expired" : !1;
}
var Zn = class {
	constructor(e) {
		this.user = e, this.isRunning = !1, this.timerId = null, this.errorBackoff = 3e4;
	}
	_start() {
		this.isRunning || (this.isRunning = !0, this.schedule());
	}
	_stop() {
		this.isRunning && (this.isRunning = !1, this.timerId !== null && clearTimeout(this.timerId));
	}
	getInterval(e) {
		if (e) {
			let e = this.errorBackoff;
			return this.errorBackoff = Math.min(this.errorBackoff * 2, 96e4), e;
		}
		{
			this.errorBackoff = 3e4;
			let e = (this.user.stsTokenManager.expirationTime ?? 0) - Date.now() - 3e5;
			return Math.max(0, e);
		}
	}
	schedule(e = !1) {
		if (!this.isRunning) return;
		let t = this.getInterval(e);
		this.timerId = setTimeout(async () => {
			await this.iteration();
		}, t);
	}
	async iteration() {
		try {
			await this.user.getIdToken(!0);
		} catch (e) {
			e?.code === "auth/network-request-failed" && this.schedule(!0);
			return;
		}
		this.schedule();
	}
}, Qn = class {
	constructor(e, t) {
		this.createdAt = e, this.lastLoginAt = t, this._initializeTime();
	}
	_initializeTime() {
		this.lastSignInTime = Wn(this.lastLoginAt), this.creationTime = Wn(this.createdAt);
	}
	_copy(e) {
		this.createdAt = e.createdAt, this.lastLoginAt = e.lastLoginAt, this._initializeTime();
	}
	toJSON() {
		return {
			createdAt: this.createdAt,
			lastLoginAt: this.lastLoginAt
		};
	}
};
async function $n(e) {
	let t = e.auth, n = await Yn(e, Un(t, { idToken: await e.getIdToken() }));
	E(n?.users.length, t, "internal-error");
	let r = n.users[0];
	e._notifyReloadListener(r);
	let i = r.providerUserInfo?.length ? nr(r.providerUserInfo) : [], a = tr(e.providerData, i), o = e.isAnonymous, s = !(e.email && r.passwordHash) && !a?.length, c = o ? s : !1, l = {
		uid: r.localId,
		displayName: r.displayName || null,
		photoURL: r.photoUrl || null,
		email: r.email || null,
		emailVerified: r.emailVerified || !1,
		phoneNumber: r.phoneNumber || null,
		tenantId: r.tenantId || null,
		providerData: a,
		metadata: new Qn(r.createdAt, r.lastLoginAt),
		isAnonymous: c
	};
	Object.assign(e, l);
}
async function er(e) {
	let t = g(e);
	await $n(t), await t.auth._persistUserIfCurrent(t), t.auth._notifyListenersIfCurrent(t);
}
function tr(e, t) {
	return [...e.filter((e) => !t.some((t) => t.providerId === e.providerId)), ...t];
}
function nr(e) {
	return e.map(({ providerId: e, ...t }) => ({
		providerId: e,
		uid: t.rawId || "",
		displayName: t.displayName || null,
		email: t.email || null,
		phoneNumber: t.phoneNumber || null,
		photoURL: t.photoUrl || null
	}));
}
async function rr(e, t) {
	let n = await Nn(e, {}, async () => {
		let n = _e({
			grant_type: "refresh_token",
			refresh_token: t
		}).slice(1), { tokenApiHost: r, apiKey: i } = e.config, a = await Fn(e, r, "/v1/token", `key=${i}`), o = await e._getAdditionalHeaders();
		o["Content-Type"] = "application/x-www-form-urlencoded";
		let s = {
			method: "POST",
			headers: o,
			body: n
		};
		return e.emulatorConfig && we(e.emulatorConfig.host) && (s.credentials = "include"), kn.fetch()(a, s);
	});
	return {
		accessToken: n.access_token,
		expiresIn: n.expires_in,
		refreshToken: n.refresh_token
	};
}
async function ir(e, t) {
	return A(e, "POST", "/v2/accounts:revokeToken", k(e, t));
}
var ar = class e {
	constructor() {
		this.refreshToken = null, this.accessToken = null, this.expirationTime = null;
	}
	get isExpired() {
		return !this.expirationTime || Date.now() > this.expirationTime - 3e5;
	}
	updateFromServerResponse(e) {
		E(e.idToken, "internal-error"), E(e.idToken !== void 0, "internal-error"), E(e.refreshToken !== void 0, "internal-error");
		let t = "expiresIn" in e && e.expiresIn !== void 0 ? Number(e.expiresIn) : Jn(e.idToken);
		this.updateTokensAndExpiration(e.idToken, e.refreshToken, t);
	}
	updateFromIdToken(e) {
		E(e.length !== 0, "internal-error");
		let t = Jn(e);
		this.updateTokensAndExpiration(e, null, t);
	}
	async getToken(e, t = !1) {
		return !t && this.accessToken && !this.isExpired ? this.accessToken : (E(this.refreshToken, e, "user-token-expired"), this.refreshToken ? (await this.refresh(e, this.refreshToken), this.accessToken) : null);
	}
	clearRefreshToken() {
		this.refreshToken = null;
	}
	async refresh(e, t) {
		let { accessToken: n, refreshToken: r, expiresIn: i } = await rr(e, t);
		this.updateTokensAndExpiration(n, r, Number(i));
	}
	updateTokensAndExpiration(e, t, n) {
		this.refreshToken = t || null, this.accessToken = e || null, this.expirationTime = Date.now() + n * 1e3;
	}
	static fromJSON(t, n) {
		let { refreshToken: r, accessToken: i, expirationTime: a } = n, o = new e();
		return r && (E(typeof r == "string", "internal-error", { appName: t }), o.refreshToken = r), i && (E(typeof i == "string", "internal-error", { appName: t }), o.accessToken = i), a && (E(typeof a == "number", "internal-error", { appName: t }), o.expirationTime = a), o;
	}
	toJSON() {
		return {
			refreshToken: this.refreshToken,
			accessToken: this.accessToken,
			expirationTime: this.expirationTime
		};
	}
	_assign(e) {
		this.accessToken = e.accessToken, this.refreshToken = e.refreshToken, this.expirationTime = e.expirationTime;
	}
	_clone() {
		return Object.assign(new e(), this.toJSON());
	}
	_performRefresh() {
		return D("not implemented");
	}
};
function j(e, t) {
	E(typeof e == "string" || e === void 0, "internal-error", { appName: t });
}
var or = class e {
	constructor({ uid: e, auth: t, stsTokenManager: n, ...r }) {
		this.providerId = "firebase", this.proactiveRefresh = new Zn(this), this.reloadUserInfo = null, this.reloadListener = null, this.uid = e, this.auth = t, this.stsTokenManager = n, this.accessToken = n.accessToken, this.displayName = r.displayName || null, this.email = r.email || null, this.emailVerified = r.emailVerified || !1, this.phoneNumber = r.phoneNumber || null, this.photoURL = r.photoURL || null, this.isAnonymous = r.isAnonymous || !1, this.tenantId = r.tenantId || null, this.providerData = r.providerData ? [...r.providerData] : [], this.metadata = new Qn(r.createdAt || void 0, r.lastLoginAt || void 0);
	}
	async getIdToken(e) {
		let t = await Yn(this, this.stsTokenManager.getToken(this.auth, e));
		return E(t, this.auth, "internal-error"), this.accessToken !== t && (this.accessToken = t, await this.auth._persistUserIfCurrent(this), this.auth._notifyListenersIfCurrent(this)), t;
	}
	getIdTokenResult(e) {
		return Gn(this, e);
	}
	reload() {
		return er(this);
	}
	_assign(e) {
		this !== e && (E(this.uid === e.uid, this.auth, "internal-error"), this.displayName = e.displayName, this.photoURL = e.photoURL, this.email = e.email, this.emailVerified = e.emailVerified, this.phoneNumber = e.phoneNumber, this.isAnonymous = e.isAnonymous, this.tenantId = e.tenantId, this.providerData = e.providerData.map((e) => ({ ...e })), this.metadata._copy(e.metadata), this.stsTokenManager._assign(e.stsTokenManager));
	}
	_clone(t) {
		let n = new e({
			...this,
			auth: t,
			stsTokenManager: this.stsTokenManager._clone()
		});
		return n.metadata._copy(this.metadata), n;
	}
	_onReload(e) {
		E(!this.reloadListener, this.auth, "internal-error"), this.reloadListener = e, this.reloadUserInfo &&= (this._notifyReloadListener(this.reloadUserInfo), null);
	}
	_notifyReloadListener(e) {
		this.reloadListener ? this.reloadListener(e) : this.reloadUserInfo = e;
	}
	_startProactiveRefresh() {
		this.proactiveRefresh._start();
	}
	_stopProactiveRefresh() {
		this.proactiveRefresh._stop();
	}
	async _updateTokensIfNecessary(e, t = !1) {
		let n = !1;
		e.idToken && e.idToken !== this.stsTokenManager.accessToken && (this.stsTokenManager.updateFromServerResponse(e), n = !0), t && await $n(this), await this.auth._persistUserIfCurrent(this), n && this.auth._notifyListenersIfCurrent(this);
	}
	async delete() {
		if (x(this.auth.app)) return Promise.reject(T(this.auth));
		let e = await this.getIdToken();
		return await Yn(this, Hn(this.auth, { idToken: e })), this.stsTokenManager.clearRefreshToken(), this.auth.signOut();
	}
	toJSON() {
		return {
			uid: this.uid,
			email: this.email || void 0,
			emailVerified: this.emailVerified,
			displayName: this.displayName || void 0,
			isAnonymous: this.isAnonymous,
			photoURL: this.photoURL || void 0,
			phoneNumber: this.phoneNumber || void 0,
			tenantId: this.tenantId || void 0,
			providerData: this.providerData.map((e) => ({ ...e })),
			stsTokenManager: this.stsTokenManager.toJSON(),
			_redirectEventId: this._redirectEventId,
			...this.metadata.toJSON(),
			apiKey: this.auth.config.apiKey,
			appName: this.auth.name
		};
	}
	get refreshToken() {
		return this.stsTokenManager.refreshToken || "";
	}
	static _fromJSON(t, n) {
		let r = n.displayName ?? void 0, i = n.email ?? void 0, a = n.phoneNumber ?? void 0, o = n.photoURL ?? void 0, s = n.tenantId ?? void 0, c = n._redirectEventId ?? void 0, l = n.createdAt ?? void 0, u = n.lastLoginAt ?? void 0, { uid: d, emailVerified: f, isAnonymous: p, providerData: ee, stsTokenManager: te } = n;
		E(d && te, t, "internal-error");
		let ne = ar.fromJSON(this.name, te);
		E(typeof d == "string", t, "internal-error"), j(r, t.name), j(i, t.name), E(typeof f == "boolean", t, "internal-error"), E(typeof p == "boolean", t, "internal-error"), j(a, t.name), j(o, t.name), j(s, t.name), j(c, t.name), j(l, t.name), j(u, t.name);
		let re = new e({
			uid: d,
			auth: t,
			email: i,
			emailVerified: f,
			displayName: r,
			isAnonymous: p,
			photoURL: o,
			phoneNumber: a,
			tenantId: s,
			stsTokenManager: ne,
			createdAt: l,
			lastLoginAt: u
		});
		return ee && Array.isArray(ee) && (re.providerData = ee.map((e) => ({ ...e }))), c && (re._redirectEventId = c), re;
	}
	static async _fromIdTokenResponse(t, n, r = !1) {
		let i = new ar();
		i.updateFromServerResponse(n);
		let a = new e({
			uid: n.localId,
			auth: t,
			stsTokenManager: i,
			isAnonymous: r
		});
		return await $n(a), a;
	}
	static async _fromGetAccountInfoResponse(t, n, r) {
		let i = n.users[0];
		E(i.localId !== void 0, "internal-error");
		let a = i.providerUserInfo === void 0 ? [] : nr(i.providerUserInfo), o = !(i.email && i.passwordHash) && !a?.length, s = new ar();
		s.updateFromIdToken(r);
		let c = new e({
			uid: i.localId,
			auth: t,
			stsTokenManager: s,
			isAnonymous: o
		}), l = {
			uid: i.localId,
			displayName: i.displayName || null,
			photoURL: i.photoUrl || null,
			email: i.email || null,
			emailVerified: i.emailVerified || !1,
			phoneNumber: i.phoneNumber || null,
			tenantId: i.tenantId || null,
			providerData: a,
			metadata: new Qn(i.createdAt, i.lastLoginAt),
			isAnonymous: !(i.email && i.passwordHash) && !a?.length
		};
		return Object.assign(c, l), c;
	}
}, sr = /* @__PURE__ */ new Map();
function M(e) {
	O(e instanceof Function, "Expected a class definition");
	let t = sr.get(e);
	return t ? (O(t instanceof e, "Instance stored in cache mismatched with class"), t) : (t = new e(), sr.set(e, t), t);
}
var cr = class {
	constructor() {
		this.type = "NONE", this.storage = {};
	}
	async _isAvailable() {
		return !0;
	}
	async _set(e, t) {
		this.storage[e] = t;
	}
	async _get(e) {
		let t = this.storage[e];
		return t === void 0 ? null : t;
	}
	async _remove(e) {
		delete this.storage[e];
	}
	_addListener(e, t) {}
	_removeListener(e, t) {}
};
cr.type = "NONE";
var lr = cr;
function ur(e, t, n) {
	return `firebase:${e}:${t}:${n}`;
}
var dr = class e {
	constructor(e, t, n) {
		this.persistence = e, this.auth = t, this.userKey = n;
		let { config: r, name: i } = this.auth;
		this.fullUserKey = ur(this.userKey, r.apiKey, i), this.fullPersistenceKey = ur("persistence", r.apiKey, i), this.boundEventHandler = t._onStorageEvent.bind(t);
		try {
			this.persistence._addListener(this.fullUserKey, this.boundEventHandler);
		} catch {}
	}
	setCurrentUser(e) {
		return this.persistence._set(this.fullUserKey, e.toJSON());
	}
	async getCurrentUser() {
		let e = await this.persistence._get(this.fullUserKey);
		if (!e) return null;
		if (typeof e == "string") {
			let t = await Un(this.auth, { idToken: e }).catch(() => void 0);
			return t ? or._fromGetAccountInfoResponse(this.auth, t, e) : null;
		}
		return or._fromJSON(this.auth, e);
	}
	removeCurrentUser() {
		return this.persistence._remove(this.fullUserKey);
	}
	savePersistenceForRedirect() {
		return this.persistence._set(this.fullPersistenceKey, this.persistence.type);
	}
	async setPersistence(e) {
		if (this.persistence === e) return;
		let t = await this.getCurrentUser();
		if (await this.removeCurrentUser(), this.persistence = e, t) return this.setCurrentUser(t);
	}
	delete() {
		try {
			this.persistence._removeListener(this.fullUserKey, this.boundEventHandler);
		} catch {}
	}
	static async create(t, n, r = "authUser") {
		if (!n.length) return new e(M(lr), t, r);
		let i = (await Promise.all(n.map(async (e) => {
			try {
				if (await e._isAvailable()) return e;
			} catch {
				return;
			}
		}))).filter((e) => e), a = i[0] || M(lr), o = ur(r, t.config.apiKey, t.name), s = null;
		for (let e of n) try {
			let n = await e._get(o);
			if (n) {
				let r;
				if (typeof n == "string") {
					let e = await Un(t, { idToken: n }).catch(() => void 0);
					if (!e) break;
					r = await or._fromGetAccountInfoResponse(t, e, n);
				} else r = or._fromJSON(t, n);
				e !== a && (s = r), a = e;
				break;
			}
		} catch {}
		let c = i.filter((e) => e._shouldAllowMigration);
		return !a._shouldAllowMigration || !c.length || (a = c[0], s && await a._set(o, s.toJSON()), await Promise.all(n.map(async (e) => {
			if (e !== a) try {
				await e._remove(o);
			} catch {}
		}))), new e(a, t, r);
	}
};
function fr(e) {
	let t = e.toLowerCase();
	if (t.includes("opera/") || t.includes("opr/") || t.includes("opios/")) return "Opera";
	if (gr(t)) return "IEMobile";
	if (t.includes("msie") || t.includes("trident/")) return "IE";
	if (t.includes("edge/")) return "Edge";
	if (pr(t)) return "Firefox";
	if (t.includes("silk/")) return "Silk";
	if (vr(t)) return "Blackberry";
	if (yr(t)) return "Webos";
	if (mr(t)) return "Safari";
	if ((t.includes("chrome/") || hr(t)) && !t.includes("edge/")) return "Chrome";
	if (_r(t)) return "Android";
	{
		let t = e.match(/([a-zA-Z\d\.]+)\/[a-zA-Z\d\.]*$/);
		if (t?.length === 2) return t[1];
	}
	return "Other";
}
function pr(e = m()) {
	return /firefox\//i.test(e);
}
function mr(e = m()) {
	let t = e.toLowerCase();
	return t.includes("safari/") && !t.includes("chrome/") && !t.includes("crios/") && !t.includes("android");
}
function hr(e = m()) {
	return /crios\//i.test(e);
}
function gr(e = m()) {
	return /iemobile/i.test(e);
}
function _r(e = m()) {
	return /android/i.test(e);
}
function vr(e = m()) {
	return /blackberry/i.test(e);
}
function yr(e = m()) {
	return /webos/i.test(e);
}
function br(e = m()) {
	return /iphone|ipad|ipod/i.test(e) || /macintosh/i.test(e) && /mobile/i.test(e);
}
function xr(e = m()) {
	return br(e) && !!window.navigator?.standalone;
}
function Sr() {
	return ce() && document.documentMode === 10;
}
function Cr(e = m()) {
	return br(e) || _r(e) || yr(e) || vr(e) || /windows phone/i.test(e) || gr(e);
}
function wr(e, t = []) {
	let n;
	switch (e) {
		case "Browser":
			n = fr(m());
			break;
		case "Worker":
			n = `${fr(m())}-${e}`;
			break;
		default: n = e;
	}
	let r = t.length ? t.join(",") : "FirebaseCore-web";
	return `${n}/JsCore/${Kt}/${r}`;
}
var Tr = class {
	constructor(e) {
		this.auth = e, this.queue = [];
	}
	pushCallback(e, t) {
		let n = (t) => new Promise((n, r) => {
			try {
				n(e(t));
			} catch (e) {
				r(e);
			}
		});
		n.onAbort = t, this.queue.push(n);
		let r = this.queue.length - 1;
		return () => {
			this.queue[r] = () => Promise.resolve();
		};
	}
	async runMiddleware(e) {
		if (this.auth.currentUser === e) return;
		let t = [];
		try {
			for (let n of this.queue) await n(e), n.onAbort && t.push(n.onAbort);
		} catch (e) {
			t.reverse();
			for (let e of t) try {
				e();
			} catch {}
			throw this.auth._errorFactory.create("login-blocked", { originalMessage: e?.message });
		}
	}
};
async function Er(e, t = {}) {
	return A(e, "GET", "/v2/passwordPolicy", k(e, t));
}
var Dr = 6, Or = class {
	constructor(e) {
		let t = e.customStrengthOptions;
		this.customStrengthOptions = {}, this.customStrengthOptions.minPasswordLength = t.minPasswordLength ?? Dr, t.maxPasswordLength && (this.customStrengthOptions.maxPasswordLength = t.maxPasswordLength), t.containsLowercaseCharacter !== void 0 && (this.customStrengthOptions.containsLowercaseLetter = t.containsLowercaseCharacter), t.containsUppercaseCharacter !== void 0 && (this.customStrengthOptions.containsUppercaseLetter = t.containsUppercaseCharacter), t.containsNumericCharacter !== void 0 && (this.customStrengthOptions.containsNumericCharacter = t.containsNumericCharacter), t.containsNonAlphanumericCharacter !== void 0 && (this.customStrengthOptions.containsNonAlphanumericCharacter = t.containsNonAlphanumericCharacter), this.enforcementState = e.enforcementState, this.enforcementState === "ENFORCEMENT_STATE_UNSPECIFIED" && (this.enforcementState = "OFF"), this.allowedNonAlphanumericCharacters = e.allowedNonAlphanumericCharacters?.join("") ?? "", this.forceUpgradeOnSignin = e.forceUpgradeOnSignin ?? !1, this.schemaVersion = e.schemaVersion;
	}
	validatePassword(e) {
		let t = {
			isValid: !0,
			passwordPolicy: this
		};
		return this.validatePasswordLengthOptions(e, t), this.validatePasswordCharacterOptions(e, t), t.isValid &&= t.meetsMinPasswordLength ?? !0, t.isValid &&= t.meetsMaxPasswordLength ?? !0, t.isValid &&= t.containsLowercaseLetter ?? !0, t.isValid &&= t.containsUppercaseLetter ?? !0, t.isValid &&= t.containsNumericCharacter ?? !0, t.isValid &&= t.containsNonAlphanumericCharacter ?? !0, t;
	}
	validatePasswordLengthOptions(e, t) {
		let n = this.customStrengthOptions.minPasswordLength, r = this.customStrengthOptions.maxPasswordLength;
		n && (t.meetsMinPasswordLength = e.length >= n), r && (t.meetsMaxPasswordLength = e.length <= r);
	}
	validatePasswordCharacterOptions(e, t) {
		this.updatePasswordCharacterOptionsStatuses(t, !1, !1, !1, !1);
		let n;
		for (let r = 0; r < e.length; r++) n = e.charAt(r), this.updatePasswordCharacterOptionsStatuses(t, n >= "a" && n <= "z", n >= "A" && n <= "Z", n >= "0" && n <= "9", this.allowedNonAlphanumericCharacters.includes(n));
	}
	updatePasswordCharacterOptionsStatuses(e, t, n, r, i) {
		this.customStrengthOptions.containsLowercaseLetter && (e.containsLowercaseLetter ||= t), this.customStrengthOptions.containsUppercaseLetter && (e.containsUppercaseLetter ||= n), this.customStrengthOptions.containsNumericCharacter && (e.containsNumericCharacter ||= r), this.customStrengthOptions.containsNonAlphanumericCharacter && (e.containsNonAlphanumericCharacter ||= i);
	}
}, kr = class {
	constructor(e, t, n, r) {
		this.app = e, this.heartbeatServiceProvider = t, this.appCheckServiceProvider = n, this.config = r, this.currentUser = null, this.emulatorConfig = null, this.operations = Promise.resolve(), this.authStateSubscription = new Ar(this), this.idTokenSubscription = new Ar(this), this.beforeStateQueue = new Tr(this), this.redirectUser = null, this.isProactiveRefreshEnabled = !1, this.EXPECTED_PASSWORD_POLICY_SCHEMA_VERSION = 1, this._canInitEmulator = !0, this._isInitialized = !1, this._deleted = !1, this._initializationPromise = null, this._popupRedirectResolver = null, this._errorFactory = gn, this._agentRecaptchaConfig = null, this._tenantRecaptchaConfigs = {}, this._projectPasswordPolicy = null, this._tenantPasswordPolicies = {}, this._resolvePersistenceManagerAvailable = void 0, this.lastNotifiedUid = void 0, this.languageCode = null, this.tenantId = null, this.settings = { appVerificationDisabledForTesting: !1 }, this.frameworks = [], this.name = e.name, this.clientVersion = r.sdkClientVersion, this._persistenceManagerAvailable = new Promise((e) => this._resolvePersistenceManagerAvailable = e);
	}
	_initializeWithPersistence(e, t) {
		return t && (this._popupRedirectResolver = M(t)), this._initializationPromise = this.queue(async () => {
			if (!this._deleted) {
				try {
					this.persistenceManager = await dr.create(this, e);
				} catch (e) {
					vn(`Failed to initialize persistence: ${e}`), this.persistenceManager = await dr.create(this, []);
				} finally {
					this._resolvePersistenceManagerAvailable?.();
				}
				if (!this._deleted) {
					if (this._popupRedirectResolver?._shouldInitProactively) try {
						await this._popupRedirectResolver._initialize(this);
					} catch {}
					try {
						await this.initializeCurrentUser(t);
					} catch (e) {
						vn(`Failed to initialize current user: ${e}`), await this.directlySetCurrentUser(null).catch(() => {});
					}
					this.lastNotifiedUid = this.currentUser?.uid || null, this._deleted || (this._isInitialized = !0);
				}
			}
		}), this._initializationPromise;
	}
	async _onStorageEvent() {
		if (this._deleted) return;
		let e = await this.assertedPersistence.getCurrentUser();
		(this.currentUser || e) && (this.currentUser && e && this.currentUser.uid === e.uid ? (this._currentUser._assign(e), await this.currentUser.getIdToken()) : await this._updateCurrentUser(e, !0));
	}
	async initializeCurrentUserFromIdToken(e) {
		try {
			let t = await Un(this, { idToken: e }), n = await or._fromGetAccountInfoResponse(this, t, e);
			await this.directlySetCurrentUser(n);
		} catch (e) {
			console.warn("FirebaseServerApp could not login user with provided authIdToken: ", e), await this.directlySetCurrentUser(null);
		}
	}
	async initializeCurrentUser(e) {
		if (x(this.app)) {
			let e = this.app.settings.authIdToken;
			return e ? new Promise((t) => {
				setTimeout(() => this.initializeCurrentUserFromIdToken(e).then(t, t));
			}) : this.directlySetCurrentUser(null);
		}
		let t = await this.assertedPersistence.getCurrentUser(), n = t, r = !1;
		if (e && this.config.authDomain) {
			await this.getOrInitRedirectPersistenceManager();
			let t = this.redirectUser?._redirectEventId, i = n?._redirectEventId, a = await this.tryRedirectSignIn(e);
			(!t || t === i) && a?.user && (n = a.user, r = !0);
		}
		if (!n) return this.directlySetCurrentUser(null);
		if (!n._redirectEventId) {
			if (r) try {
				await this.beforeStateQueue.runMiddleware(n);
			} catch (e) {
				n = t, this._popupRedirectResolver._overrideRedirectResult(this, () => Promise.reject(e));
			}
			return n ? this.reloadAndSetCurrentUserOrClear(n) : this.directlySetCurrentUser(null);
		}
		return E(this._popupRedirectResolver, this, "argument-error"), await this.getOrInitRedirectPersistenceManager(), this.redirectUser && this.redirectUser._redirectEventId === n._redirectEventId ? this.directlySetCurrentUser(n) : this.reloadAndSetCurrentUserOrClear(n);
	}
	async tryRedirectSignIn(e) {
		let t = null;
		try {
			t = await this._popupRedirectResolver._completeRedirectFn(this, e, !0);
		} catch {
			await this._setRedirectUser(null);
		}
		return t;
	}
	async reloadAndSetCurrentUserOrClear(e) {
		try {
			await $n(e);
		} catch (e) {
			if (Xn(e)) return this.directlySetCurrentUser(null);
		}
		return this.directlySetCurrentUser(e);
	}
	useDeviceLanguage() {
		this.languageCode = En();
	}
	async _delete() {
		this._deleted = !0;
	}
	async updateCurrentUser(e) {
		if (x(this.app)) return Promise.reject(T(this));
		let t = e ? g(e) : null;
		return t && E(t.auth.config.apiKey === this.config.apiKey, this, "invalid-user-token"), this._updateCurrentUser(t && t._clone(this));
	}
	async _updateCurrentUser(e, t = !1) {
		if (!this._deleted) return e && E(this.tenantId === e.tenantId, this, "tenant-id-mismatch"), t || await this.beforeStateQueue.runMiddleware(e), this.queue(async () => {
			await this.directlySetCurrentUser(e), this.notifyAuthListeners();
		});
	}
	async signOut() {
		return x(this.app) ? Promise.reject(T(this)) : (await this.beforeStateQueue.runMiddleware(null), (this.redirectPersistenceManager || this._popupRedirectResolver) && await this._setRedirectUser(null), this._updateCurrentUser(null, !0));
	}
	setPersistence(e) {
		return x(this.app) ? Promise.reject(T(this)) : this.queue(async () => {
			await this.assertedPersistence.setPersistence(M(e));
		});
	}
	_getRecaptchaConfig() {
		return this.tenantId == null ? this._agentRecaptchaConfig : this._tenantRecaptchaConfigs[this.tenantId];
	}
	async validatePassword(e) {
		this._getPasswordPolicyInternal() || await this._updatePasswordPolicy();
		let t = this._getPasswordPolicyInternal();
		return t.schemaVersion === this.EXPECTED_PASSWORD_POLICY_SCHEMA_VERSION ? t.validatePassword(e) : Promise.reject(this._errorFactory.create("unsupported-password-policy-schema-version", {}));
	}
	_getPasswordPolicyInternal() {
		return this.tenantId === null ? this._projectPasswordPolicy : this._tenantPasswordPolicies[this.tenantId];
	}
	async _updatePasswordPolicy() {
		let e = new Or(await Er(this));
		this.tenantId === null ? this._projectPasswordPolicy = e : this._tenantPasswordPolicies[this.tenantId] = e;
	}
	_getPersistenceType() {
		return this.assertedPersistence.persistence.type;
	}
	_getPersistence() {
		return this.assertedPersistence.persistence;
	}
	_updateErrorMap(e) {
		this._errorFactory = new pe("auth", "Firebase", e());
	}
	onAuthStateChanged(e, t, n) {
		return this.registerStateListener(this.authStateSubscription, e, t, n);
	}
	beforeAuthStateChanged(e, t) {
		return this.beforeStateQueue.pushCallback(e, t);
	}
	onIdTokenChanged(e, t, n) {
		return this.registerStateListener(this.idTokenSubscription, e, t, n);
	}
	authStateReady() {
		return new Promise((e, t) => {
			if (this.currentUser) e();
			else {
				let n = this.onAuthStateChanged(() => {
					n(), e();
				}, t);
			}
		});
	}
	async revokeAccessToken(e) {
		if (this.currentUser) {
			let t = {
				providerId: "apple.com",
				tokenType: "ACCESS_TOKEN",
				token: e,
				idToken: await this.currentUser.getIdToken()
			};
			this.tenantId != null && (t.tenantId = this.tenantId), await ir(this, t);
		}
	}
	toJSON() {
		return {
			apiKey: this.config.apiKey,
			authDomain: this.config.authDomain,
			appName: this.name,
			currentUser: this._currentUser?.toJSON()
		};
	}
	async _setRedirectUser(e, t) {
		let n = await this.getOrInitRedirectPersistenceManager(t);
		return e === null ? n.removeCurrentUser() : n.setCurrentUser(e);
	}
	async getOrInitRedirectPersistenceManager(e) {
		if (!this.redirectPersistenceManager) {
			let t = e && M(e) || this._popupRedirectResolver;
			E(t, this, "argument-error"), this.redirectPersistenceManager = await dr.create(this, [M(t._redirectPersistence)], "redirectUser"), this.redirectUser = await this.redirectPersistenceManager.getCurrentUser();
		}
		return this.redirectPersistenceManager;
	}
	async _redirectUserForId(e) {
		return this._isInitialized && await this.queue(async () => {}), this._currentUser?._redirectEventId === e ? this._currentUser : this.redirectUser?._redirectEventId === e ? this.redirectUser : null;
	}
	async _persistUserIfCurrent(e) {
		if (e === this.currentUser) return this.queue(async () => this.directlySetCurrentUser(e));
	}
	_notifyListenersIfCurrent(e) {
		e === this.currentUser && this.notifyAuthListeners();
	}
	_key() {
		return `${this.config.authDomain}:${this.config.apiKey}:${this.name}`;
	}
	_startProactiveRefresh() {
		this.isProactiveRefreshEnabled = !0, this.currentUser && this._currentUser._startProactiveRefresh();
	}
	_stopProactiveRefresh() {
		this.isProactiveRefreshEnabled = !1, this.currentUser && this._currentUser._stopProactiveRefresh();
	}
	get _currentUser() {
		return this.currentUser;
	}
	notifyAuthListeners() {
		if (!this._isInitialized) return;
		this.idTokenSubscription.next(this.currentUser);
		let e = this.currentUser?.uid ?? null;
		this.lastNotifiedUid !== e && (this.lastNotifiedUid = e, this.authStateSubscription.next(this.currentUser));
	}
	registerStateListener(e, t, n, r) {
		if (this._deleted) return () => {};
		let i = typeof t == "function" ? t : t.next.bind(t), a = !1, o = this._isInitialized ? Promise.resolve() : this._initializationPromise;
		if (E(o, this, "internal-error"), o.then(() => {
			a || i(this.currentUser);
		}).catch((e) => {
			if (!a) {
				if (typeof t != "function" && t.error) t.error(e);
				else if (n) n(e);
				else throw e;
			}
		}), typeof t == "function") {
			let i = e.addObserver(t, n, r);
			return () => {
				a = !0, i();
			};
		}
		{
			let n = e.addObserver(t);
			return () => {
				a = !0, n();
			};
		}
	}
	async directlySetCurrentUser(e) {
		if (this.currentUser && this.currentUser !== e && this._currentUser._stopProactiveRefresh(), e && this.isProactiveRefreshEnabled && e._startProactiveRefresh(), this.currentUser = e, this.persistenceManager) try {
			e ? await this.persistenceManager.setCurrentUser(e) : await this.persistenceManager.removeCurrentUser();
		} catch (e) {
			let t = e?.message || String(e), n = bn(this, "internal-error", `An internal AuthError has occurred: ${t}`);
			throw n.customData = { originalError: e }, n;
		}
	}
	queue(e) {
		return this.operations = this.operations.then(e, e), this.operations;
	}
	get assertedPersistence() {
		return E(this.persistenceManager, this, "internal-error"), this.persistenceManager;
	}
	_logFramework(e) {
		e && !this.frameworks.includes(e) && (this.frameworks.push(e), this.frameworks.sort(), this.clientVersion = wr(this.config.clientPlatform, this._getFrameworks()));
	}
	_getFrameworks() {
		return this.frameworks;
	}
	async _getAdditionalHeaders() {
		let e = { "X-Client-Version": this.clientVersion };
		this.app.options.appId && (e["X-Firebase-gmpid"] = this.app.options.appId);
		let t = await this.heartbeatServiceProvider.getImmediate({ optional: !0 })?.getHeartbeatsHeader();
		t && (e["X-Firebase-Client"] = t);
		let n = await this._getAppCheckToken();
		return n && (e["X-Firebase-AppCheck"] = n), e;
	}
	async _getAppCheckToken() {
		if (x(this.app) && this.app.settings.appCheckToken) return this.app.settings.appCheckToken;
		let e = await this.appCheckServiceProvider.getImmediate({ optional: !0 })?.getToken();
		return e?.error && vn(`Error while retrieving App Check token: ${e.error}`), e?.token;
	}
};
function N(e) {
	return g(e);
}
var Ar = class {
	constructor(e) {
		this.auth = e, this.observer = null, this.addObserver = be((e) => this.observer = e);
	}
	get next() {
		return E(this.observer, this.auth, "internal-error"), this.observer.next.bind(this.observer);
	}
}, jr = {
	async loadJS() {
		throw Error("Unable to load external scripts");
	},
	recaptchaV2Script: "",
	recaptchaEnterpriseScript: "",
	gapiScript: ""
};
function Mr(e) {
	jr = e;
}
function Nr(e) {
	return jr.loadJS(e);
}
function Pr() {
	return jr.recaptchaEnterpriseScript;
}
function Fr() {
	return jr.gapiScript;
}
function Ir(e) {
	return `__${e}${Math.floor(Math.random() * 1e6)}`;
}
var Lr = class {
	constructor() {
		this.enterprise = new Rr();
	}
	ready(e) {
		e();
	}
	execute(e, t) {
		return Promise.resolve("token");
	}
	render(e, t) {
		return "";
	}
}, Rr = class {
	ready(e) {
		e();
	}
	execute(e, t) {
		return Promise.resolve("token");
	}
	render(e, t) {
		return "";
	}
}, zr = "recaptcha-enterprise", Br = "NO_RECAPTCHA", Vr = "onFirebaseAuthREInstanceReady", Hr = class e {
	constructor(e) {
		this.type = zr, this.auth = N(e);
	}
	async verify(t = "verify", n = !1) {
		async function r(e) {
			if (!n) {
				if (e.tenantId == null && e._agentRecaptchaConfig != null) return e._agentRecaptchaConfig.siteKey;
				if (e.tenantId != null && e._tenantRecaptchaConfigs[e.tenantId] !== void 0) return e._tenantRecaptchaConfigs[e.tenantId].siteKey;
			}
			return new Promise(async (t, n) => {
				Vn(e, {
					clientType: "CLIENT_TYPE_WEB",
					version: "RECAPTCHA_ENTERPRISE"
				}).then((r) => {
					if (r.recaptchaKey === void 0) n(/* @__PURE__ */ Error("recaptcha Enterprise site key undefined"));
					else {
						let n = new Bn(r);
						return e.tenantId == null ? e._agentRecaptchaConfig = n : e._tenantRecaptchaConfigs[e.tenantId] = n, t(n.siteKey);
					}
				}).catch((e) => {
					n(e);
				});
			});
		}
		function i(e, n, r) {
			let i = window.grecaptcha;
			zn(i) ? i.enterprise.ready(() => {
				i.enterprise.execute(e, { action: t }).then((e) => {
					n(e);
				}).catch(() => {
					n(Br);
				});
			}) : r(Error("No reCAPTCHA enterprise script loaded."));
		}
		return this.auth.settings.appVerificationDisabledForTesting ? new Lr().execute("siteKey", { action: "verify" }) : new Promise((t, a) => {
			r(this.auth).then(async (r) => {
				if (!n && zn(window.grecaptcha) && e.scriptInjectionDeferred) await e.scriptInjectionDeferred.promise, i(r, t, a);
				else {
					if (typeof window > "u") {
						a(/* @__PURE__ */ Error("RecaptchaVerifier is only supported in browser"));
						return;
					}
					let n = Pr();
					n.length !== 0 && (n += r + `&onload=${Vr}`), e.scriptInjectionDeferred = new re(), window[Vr] = () => {
						e.scriptInjectionDeferred?.resolve();
					}, Nr(n).then(() => e.scriptInjectionDeferred?.promise).then(() => {
						i(r, t, a);
					}).catch((e) => {
						a(e);
					});
				}
			}).catch((e) => {
				a(e);
			});
		});
	}
};
Hr.scriptInjectionDeferred = null;
async function Ur(e, t, n, r = !1, i = !1) {
	let a = new Hr(e), o;
	if (i) o = Br;
	else try {
		o = await a.verify(n);
	} catch {
		o = await a.verify(n, !0);
	}
	let s = { ...t };
	if (n === "mfaSmsEnrollment" || n === "mfaSmsSignIn") {
		if ("phoneEnrollmentInfo" in s) {
			let e = s.phoneEnrollmentInfo.phoneNumber, t = s.phoneEnrollmentInfo.recaptchaToken;
			Object.assign(s, { phoneEnrollmentInfo: {
				phoneNumber: e,
				recaptchaToken: t,
				captchaResponse: o,
				clientType: "CLIENT_TYPE_WEB",
				recaptchaVersion: "RECAPTCHA_ENTERPRISE"
			} });
		} else if ("phoneSignInInfo" in s) {
			let e = s.phoneSignInInfo.recaptchaToken;
			Object.assign(s, { phoneSignInInfo: {
				recaptchaToken: e,
				captchaResponse: o,
				clientType: "CLIENT_TYPE_WEB",
				recaptchaVersion: "RECAPTCHA_ENTERPRISE"
			} });
		}
		return s;
	}
	return r ? Object.assign(s, { captchaResp: o }) : Object.assign(s, { captchaResponse: o }), Object.assign(s, { clientType: "CLIENT_TYPE_WEB" }), Object.assign(s, { recaptchaVersion: "RECAPTCHA_ENTERPRISE" }), s;
}
async function Wr(e, t, n, r, i) {
	return i === "EMAIL_PASSWORD_PROVIDER" ? e._getRecaptchaConfig()?.isProviderEnabled("EMAIL_PASSWORD_PROVIDER") ? r(e, await Ur(e, t, n, n === "getOobCode")) : r(e, t).catch(async (i) => i.code === "auth/missing-recaptcha-token" ? (console.log(`${n} is protected by reCAPTCHA Enterprise for this project. Automatically triggering the reCAPTCHA flow and restarting the flow.`), r(e, await Ur(e, t, n, n === "getOobCode"))) : Promise.reject(i)) : i === "PHONE_PROVIDER" ? e._getRecaptchaConfig()?.isProviderEnabled("PHONE_PROVIDER") ? r(e, await Ur(e, t, n)).catch(async (i) => e._getRecaptchaConfig()?.getProviderEnforcementState("PHONE_PROVIDER") === "AUDIT" && (i.code === "auth/missing-recaptcha-token" || i.code === "auth/invalid-app-credential") ? (console.log(`Failed to verify with reCAPTCHA Enterprise. Automatically triggering the reCAPTCHA v2 flow to complete the ${n} flow.`), r(e, await Ur(e, t, n, !1, !0))) : Promise.reject(i)) : r(e, await Ur(e, t, n, !1, !0)) : Promise.reject(i + " provider is not supported.");
}
function Gr(e, t) {
	let n = Wt(e, "auth");
	if (n.isInitialized()) {
		let e = n.getImmediate();
		if (h(n.getOptions(), t ?? {})) return e;
		C(e, "already-initialized");
	}
	return n.initialize({ options: t });
}
function Kr(e, t) {
	let n = t?.persistence || [], r = (Array.isArray(n) ? n : [n]).map(M);
	t?.errorMap && e._updateErrorMap(t.errorMap), e._initializeWithPersistence(r, t?.popupRedirectResolver);
}
function qr(e, t, n) {
	let r = N(e);
	E(/^https?:\/\//.test(t), r, "invalid-emulator-scheme");
	let i = !!n?.disableWarnings, a = Jr(t), { host: o, port: s } = Yr(t), c = s === null ? "" : `:${s}`, l = { url: `${a}//${o}${c}/` }, u = Object.freeze({
		host: o,
		port: s,
		protocol: a.replace(":", ""),
		options: Object.freeze({ disableWarnings: i })
	});
	r._canInitEmulator ? (r.config.emulator = l, r.emulatorConfig = u, r.settings.appVerificationDisabledForTesting = !0, we(o) ? Te(`${a}//${o}${c}`) : i || Zr()) : (E(r.config.emulator && r.emulatorConfig, r, "emulator-config-failed"), E(h(l, r.config.emulator) && h(u, r.emulatorConfig), r, "emulator-config-failed"));
}
function Jr(e) {
	let t = e.indexOf(":");
	return t < 0 ? "" : e.substr(0, t + 1);
}
function Yr(e) {
	let t = Jr(e), n = /(\/\/)?([^?#/]+)/.exec(e.substr(t.length));
	if (!n) return {
		host: "",
		port: null
	};
	let r = n[2].split("@").pop() || "", i = /^(\[[^\]]+\])(:|$)/.exec(r);
	if (i) {
		let e = i[1];
		return {
			host: e,
			port: Xr(r.substr(e.length + 1))
		};
	}
	{
		let [e, t] = r.split(":");
		return {
			host: e,
			port: Xr(t)
		};
	}
}
function Xr(e) {
	if (!e) return null;
	let t = Number(e);
	return isNaN(t) ? null : t;
}
function Zr() {
	function e() {
		let e = document.createElement("p"), t = e.style;
		e.innerText = "Running in emulator mode. Do not use with production credentials.", t.position = "fixed", t.width = "100%", t.backgroundColor = "#ffffff", t.border = ".1em solid #000000", t.color = "#b50000", t.bottom = "0px", t.left = "0px", t.margin = "0px", t.zIndex = "10000", t.textAlign = "center", e.classList.add("firebase-emulator-warning"), document.body.appendChild(e);
	}
	typeof console < "u" && typeof console.info == "function" && console.info("WARNING: You are using the Auth Emulator, which is intended for local testing only.  Do not use with production credentials."), typeof window < "u" && typeof document < "u" && (document.readyState === "loading" ? window.addEventListener("DOMContentLoaded", e) : e());
}
var Qr = class {
	constructor(e, t) {
		this.providerId = e, this.signInMethod = t;
	}
	toJSON() {
		return D("not implemented");
	}
	_getIdTokenResponse(e) {
		return D("not implemented");
	}
	_linkToIdToken(e, t) {
		return D("not implemented");
	}
	_getReauthenticationResolver(e) {
		return D("not implemented");
	}
};
async function $r(e, t) {
	return A(e, "POST", "/v1/accounts:signUp", t);
}
async function ei(e, t) {
	return Pn(e, "POST", "/v1/accounts:signInWithPassword", k(e, t));
}
async function ti(e, t) {
	return A(e, "POST", "/v1/accounts:sendOobCode", k(e, t));
}
async function ni(e, t) {
	return ti(e, t);
}
async function ri(e, t) {
	return Pn(e, "POST", "/v1/accounts:signInWithEmailLink", k(e, t));
}
async function ii(e, t) {
	return Pn(e, "POST", "/v1/accounts:signInWithEmailLink", k(e, t));
}
var ai = class e extends Qr {
	constructor(e, t, n, r = null) {
		super("password", n), this._email = e, this._password = t, this._tenantId = r;
	}
	static _fromEmailAndPassword(t, n) {
		return new e(t, n, "password");
	}
	static _fromEmailAndCode(t, n, r = null) {
		return new e(t, n, "emailLink", r);
	}
	toJSON() {
		return {
			email: this._email,
			password: this._password,
			signInMethod: this.signInMethod,
			tenantId: this._tenantId
		};
	}
	static fromJSON(e) {
		let t = typeof e == "string" ? JSON.parse(e) : e;
		if (t?.email && t?.password) {
			if (t.signInMethod === "password") return this._fromEmailAndPassword(t.email, t.password);
			if (t.signInMethod === "emailLink") return this._fromEmailAndCode(t.email, t.password, t.tenantId);
		}
		return null;
	}
	async _getIdTokenResponse(e) {
		switch (this.signInMethod) {
			case "password": return Wr(e, {
				returnSecureToken: !0,
				email: this._email,
				password: this._password,
				clientType: "CLIENT_TYPE_WEB"
			}, "signInWithPassword", ei, "EMAIL_PASSWORD_PROVIDER");
			case "emailLink": return ri(e, {
				email: this._email,
				oobCode: this._password
			});
			default: C(e, "internal-error");
		}
	}
	async _linkToIdToken(e, t) {
		switch (this.signInMethod) {
			case "password": return Wr(e, {
				idToken: t,
				returnSecureToken: !0,
				email: this._email,
				password: this._password,
				clientType: "CLIENT_TYPE_WEB"
			}, "signUpPassword", $r, "EMAIL_PASSWORD_PROVIDER");
			case "emailLink": return ii(e, {
				idToken: t,
				email: this._email,
				oobCode: this._password
			});
			default: C(e, "internal-error");
		}
	}
	_getReauthenticationResolver(e) {
		return this._getIdTokenResponse(e);
	}
};
async function oi(e, t) {
	return Pn(e, "POST", "/v1/accounts:signInWithIdp", k(e, t));
}
var si = "http://localhost", ci = class e extends Qr {
	constructor() {
		super(...arguments), this.pendingToken = null;
	}
	static _fromParams(t) {
		let n = new e(t.providerId, t.signInMethod);
		return t.idToken || t.accessToken ? (t.idToken && (n.idToken = t.idToken), t.accessToken && (n.accessToken = t.accessToken), t.nonce && !t.pendingToken && (n.nonce = t.nonce), t.pendingToken && (n.pendingToken = t.pendingToken)) : t.oauthToken && t.oauthTokenSecret ? (n.accessToken = t.oauthToken, n.secret = t.oauthTokenSecret) : C("argument-error"), n;
	}
	toJSON() {
		return {
			idToken: this.idToken,
			accessToken: this.accessToken,
			secret: this.secret,
			nonce: this.nonce,
			pendingToken: this.pendingToken,
			providerId: this.providerId,
			signInMethod: this.signInMethod
		};
	}
	static fromJSON(t) {
		let { providerId: n, signInMethod: r, ...i } = typeof t == "string" ? JSON.parse(t) : t;
		if (!n || !r) return null;
		let a = new e(n, r);
		return a.idToken = i.idToken || void 0, a.accessToken = i.accessToken || void 0, a.secret = i.secret, a.nonce = i.nonce, a.pendingToken = i.pendingToken || null, a;
	}
	_getIdTokenResponse(e) {
		return oi(e, this.buildRequest());
	}
	_linkToIdToken(e, t) {
		let n = this.buildRequest();
		return n.idToken = t, oi(e, n);
	}
	_getReauthenticationResolver(e) {
		let t = this.buildRequest();
		return t.autoCreate = !1, oi(e, t);
	}
	buildRequest() {
		let e = {
			requestUri: si,
			returnSecureToken: !0
		};
		if (this.pendingToken) e.pendingToken = this.pendingToken;
		else {
			let t = {};
			this.idToken && (t.id_token = this.idToken), this.accessToken && (t.access_token = this.accessToken), this.secret && (t.oauth_token_secret = this.secret), t.providerId = this.providerId, this.nonce && !this.pendingToken && (t.nonce = this.nonce), e.postBody = _e(t);
		}
		return e;
	}
};
function li(e) {
	switch (e) {
		case "recoverEmail": return "RECOVER_EMAIL";
		case "resetPassword": return "PASSWORD_RESET";
		case "signIn": return "EMAIL_SIGNIN";
		case "verifyEmail": return "VERIFY_EMAIL";
		case "verifyAndChangeEmail": return "VERIFY_AND_CHANGE_EMAIL";
		case "revertSecondFactorAddition": return "REVERT_SECOND_FACTOR_ADDITION";
		default: return null;
	}
}
function ui(e) {
	let t = ve(ye(e)).link, n = t ? ve(ye(t)).deep_link_id : null, r = ve(ye(e)).deep_link_id;
	return (r ? ve(ye(r)).link : null) || r || n || t || e;
}
var di = class e {
	constructor(e) {
		let t = ve(ye(e)), n = t.apiKey ?? null, r = t.oobCode ?? null, i = li(t.mode ?? null);
		E(n && r && i, "argument-error"), this.apiKey = n, this.operation = i, this.code = r, this.continueUrl = t.continueUrl ?? null, this.languageCode = t.lang ?? null, this.tenantId = t.tenantId ?? null;
	}
	static parseLink(t) {
		let n = ui(t);
		try {
			return new e(n);
		} catch {
			return null;
		}
	}
}, fi = class e {
	constructor() {
		this.providerId = e.PROVIDER_ID;
	}
	static credential(e, t) {
		return ai._fromEmailAndPassword(e, t);
	}
	static credentialWithLink(e, t) {
		let n = di.parseLink(t);
		return E(n, "argument-error"), ai._fromEmailAndCode(e, n.code, n.tenantId);
	}
};
fi.PROVIDER_ID = "password", fi.EMAIL_PASSWORD_SIGN_IN_METHOD = "password", fi.EMAIL_LINK_SIGN_IN_METHOD = "emailLink";
var pi = class {
	constructor(e) {
		this.providerId = e, this.defaultLanguageCode = null, this.customParameters = {};
	}
	setDefaultLanguage(e) {
		this.defaultLanguageCode = e;
	}
	setCustomParameters(e) {
		return this.customParameters = e, this;
	}
	getCustomParameters() {
		return this.customParameters;
	}
}, mi = class extends pi {
	constructor() {
		super(...arguments), this.scopes = [];
	}
	addScope(e) {
		return this.scopes.includes(e) || this.scopes.push(e), this;
	}
	getScopes() {
		return [...this.scopes];
	}
}, hi = class e extends mi {
	constructor() {
		super("facebook.com");
	}
	static credential(t) {
		return ci._fromParams({
			providerId: e.PROVIDER_ID,
			signInMethod: e.FACEBOOK_SIGN_IN_METHOD,
			accessToken: t
		});
	}
	static credentialFromResult(t) {
		return e.credentialFromTaggedObject(t);
	}
	static credentialFromError(t) {
		return e.credentialFromTaggedObject(t.customData || {});
	}
	static credentialFromTaggedObject({ _tokenResponse: t }) {
		if (!t || !("oauthAccessToken" in t) || !t.oauthAccessToken) return null;
		try {
			return e.credential(t.oauthAccessToken);
		} catch {
			return null;
		}
	}
};
hi.FACEBOOK_SIGN_IN_METHOD = "facebook.com", hi.PROVIDER_ID = "facebook.com";
var gi = class e extends mi {
	constructor() {
		super("google.com"), this.addScope("profile");
	}
	static credential(t, n) {
		return ci._fromParams({
			providerId: e.PROVIDER_ID,
			signInMethod: e.GOOGLE_SIGN_IN_METHOD,
			idToken: t,
			accessToken: n
		});
	}
	static credentialFromResult(t) {
		return e.credentialFromTaggedObject(t);
	}
	static credentialFromError(t) {
		return e.credentialFromTaggedObject(t.customData || {});
	}
	static credentialFromTaggedObject({ _tokenResponse: t }) {
		if (!t) return null;
		let { oauthIdToken: n, oauthAccessToken: r } = t;
		if (!n && !r) return null;
		try {
			return e.credential(n, r);
		} catch {
			return null;
		}
	}
};
gi.GOOGLE_SIGN_IN_METHOD = "google.com", gi.PROVIDER_ID = "google.com";
var _i = class e extends mi {
	constructor() {
		super("github.com");
	}
	static credential(t) {
		return ci._fromParams({
			providerId: e.PROVIDER_ID,
			signInMethod: e.GITHUB_SIGN_IN_METHOD,
			accessToken: t
		});
	}
	static credentialFromResult(t) {
		return e.credentialFromTaggedObject(t);
	}
	static credentialFromError(t) {
		return e.credentialFromTaggedObject(t.customData || {});
	}
	static credentialFromTaggedObject({ _tokenResponse: t }) {
		if (!t || !("oauthAccessToken" in t) || !t.oauthAccessToken) return null;
		try {
			return e.credential(t.oauthAccessToken);
		} catch {
			return null;
		}
	}
};
_i.GITHUB_SIGN_IN_METHOD = "github.com", _i.PROVIDER_ID = "github.com";
var vi = class e extends mi {
	constructor() {
		super("twitter.com");
	}
	static credential(t, n) {
		return ci._fromParams({
			providerId: e.PROVIDER_ID,
			signInMethod: e.TWITTER_SIGN_IN_METHOD,
			oauthToken: t,
			oauthTokenSecret: n
		});
	}
	static credentialFromResult(t) {
		return e.credentialFromTaggedObject(t);
	}
	static credentialFromError(t) {
		return e.credentialFromTaggedObject(t.customData || {});
	}
	static credentialFromTaggedObject({ _tokenResponse: t }) {
		if (!t) return null;
		let { oauthAccessToken: n, oauthTokenSecret: r } = t;
		if (!n || !r) return null;
		try {
			return e.credential(n, r);
		} catch {
			return null;
		}
	}
};
vi.TWITTER_SIGN_IN_METHOD = "twitter.com", vi.PROVIDER_ID = "twitter.com";
var yi = class e {
	constructor(e) {
		this.user = e.user, this.providerId = e.providerId, this._tokenResponse = e._tokenResponse, this.operationType = e.operationType;
	}
	static async _fromIdTokenResponse(t, n, r, i = !1) {
		let a = await or._fromIdTokenResponse(t, r, i), o = bi(r);
		return new e({
			user: a,
			providerId: o,
			_tokenResponse: r,
			operationType: n
		});
	}
	static async _forOperation(t, n, r) {
		await t._updateTokensIfNecessary(r, !0);
		let i = bi(r);
		return new e({
			user: t,
			providerId: i,
			_tokenResponse: r,
			operationType: n
		});
	}
};
function bi(e) {
	return e.providerId ? e.providerId : "phoneNumber" in e ? "phone" : null;
}
var xi = class e extends fe {
	constructor(t, n, r, i) {
		super(n.code, n.message), this.operationType = r, this.user = i, Object.setPrototypeOf(this, e.prototype), this.customData = {
			appName: t.name,
			tenantId: t.tenantId ?? void 0,
			_serverResponse: n.customData._serverResponse,
			operationType: r
		};
	}
	static _fromErrorAndOperation(t, n, r, i) {
		return new e(t, n, r, i);
	}
};
function Si(e, t, n, r) {
	return (t === "reauthenticate" ? n._getReauthenticationResolver(e) : n._getIdTokenResponse(e)).catch((n) => {
		throw n.code === "auth/multi-factor-auth-required" ? xi._fromErrorAndOperation(e, n, t, r) : n;
	});
}
async function Ci(e, t, n = !1) {
	let r = await Yn(e, t._linkToIdToken(e.auth, await e.getIdToken()), n);
	return yi._forOperation(e, "link", r);
}
async function wi(e, t, n = !1) {
	let { auth: r } = e;
	if (x(r.app)) return Promise.reject(T(r));
	let i = "reauthenticate";
	try {
		let a = await Yn(e, Si(r, i, t, e), n);
		E(a.idToken, r, "internal-error");
		let o = qn(a.idToken);
		E(o, r, "internal-error");
		let { sub: s } = o;
		return E(e.uid === s, r, "user-mismatch"), yi._forOperation(e, i, a);
	} catch (e) {
		throw e?.code === "auth/user-not-found" && C(r, "user-mismatch"), e;
	}
}
async function Ti(e, t, n = !1) {
	if (x(e.app)) return Promise.reject(T(e));
	let r = "signIn", i = await Si(e, r, t), a = await yi._fromIdTokenResponse(e, r, i);
	return n || await e._updateCurrentUser(a.user), a;
}
async function Ei(e, t) {
	return Ti(N(e), t);
}
async function Di(e, t) {
	return Pn(e, "POST", "/v1/accounts:signInWithCustomToken", k(e, t));
}
async function Oi(e, t) {
	if (x(e.app)) return Promise.reject(T(e));
	let n = N(e), r = await Di(n, {
		token: t,
		returnSecureToken: !0
	}), i = await yi._fromIdTokenResponse(n, "signIn", r);
	return await n._updateCurrentUser(i.user), i;
}
function ki(e, t, n) {
	E(n.url?.length > 0, e, "invalid-continue-uri"), E(n.dynamicLinkDomain === void 0 || n.dynamicLinkDomain.length > 0, e, "invalid-dynamic-link-domain"), E(n.linkDomain === void 0 || n.linkDomain.length > 0, e, "invalid-hosting-link-domain"), t.continueUrl = n.url, t.dynamicLinkDomain = n.dynamicLinkDomain, t.linkDomain = n.linkDomain, t.canHandleCodeInApp = n.handleCodeInApp, n.iOS && (E(n.iOS.bundleId.length > 0, e, "missing-ios-bundle-id"), t.iOSBundleId = n.iOS.bundleId), n.android && (E(n.android.packageName.length > 0, e, "missing-android-pkg-name"), t.androidInstallApp = n.android.installApp, t.androidMinimumVersionCode = n.android.minimumVersion, t.androidPackageName = n.android.packageName);
}
async function Ai(e) {
	let t = N(e);
	t._getPasswordPolicyInternal() && await t._updatePasswordPolicy();
}
function ji(e, t, n) {
	return x(e.app) ? Promise.reject(T(e)) : Ei(g(e), fi.credential(t, n)).catch(async (t) => {
		throw t.code === "auth/password-does-not-meet-requirements" && Ai(e), t;
	});
}
async function Mi(e, t) {
	let n = g(e), r = {
		requestType: "VERIFY_EMAIL",
		idToken: await e.getIdToken()
	};
	t && ki(n.auth, r, t);
	let { email: i } = await ni(n.auth, r);
	i !== e.email && await e.reload();
}
function Ni(e, t) {
	return g(e).setPersistence(t);
}
function Pi(e, t, n, r) {
	return g(e).onIdTokenChanged(t, n, r);
}
function Fi(e, t, n) {
	return g(e).beforeAuthStateChanged(t, n);
}
function Ii(e, t, n, r) {
	return g(e).onAuthStateChanged(t, n, r);
}
function Li(e) {
	return g(e).signOut();
}
var Ri = "__sak", zi = class {
	constructor(e, t) {
		this.storageRetriever = e, this.type = t;
	}
	_isAvailable() {
		try {
			return this.storage ? (this.storage.setItem(Ri, "1"), this.storage.removeItem(Ri), Promise.resolve(!0)) : Promise.resolve(!1);
		} catch {
			return Promise.resolve(!1);
		}
	}
	_set(e, t) {
		return this.storage.setItem(e, JSON.stringify(t)), Promise.resolve();
	}
	_get(e) {
		let t = this.storage.getItem(e);
		return Promise.resolve(t ? JSON.parse(t) : null);
	}
	_remove(e) {
		return this.storage.removeItem(e), Promise.resolve();
	}
	get storage() {
		return this.storageRetriever();
	}
}, Bi = 1e3, Vi = 10, Hi = class extends zi {
	constructor() {
		super(() => window.localStorage, "LOCAL"), this.boundEventHandler = (e, t) => this.onStorageEvent(e, t), this.listeners = {}, this.localCache = {}, this.pollTimer = null, this.fallbackToPolling = Cr(), this._shouldAllowMigration = !0;
	}
	forAllChangedKeys(e) {
		for (let t of Object.keys(this.listeners)) {
			let n = this.storage.getItem(t), r = this.localCache[t];
			n !== r && e(t, r, n);
		}
	}
	onStorageEvent(e, t = !1) {
		if (!e.key) {
			this.forAllChangedKeys((e, t, n) => {
				this.notifyListeners(e, n);
			});
			return;
		}
		let n = e.key;
		t ? this.detachListener() : this.stopPolling();
		let r = () => {
			let e = this.storage.getItem(n);
			(t || this.localCache[n] !== e) && this.notifyListeners(n, e);
		}, i = this.storage.getItem(n);
		Sr() && i !== e.newValue && e.newValue !== e.oldValue ? setTimeout(r, Vi) : r();
	}
	notifyListeners(e, t) {
		this.localCache[e] = t;
		let n = this.listeners[e];
		if (n) for (let e of Array.from(n)) e(t && JSON.parse(t));
	}
	startPolling() {
		this.stopPolling(), this.pollTimer = setInterval(() => {
			this.forAllChangedKeys((e, t, n) => {
				this.onStorageEvent(new StorageEvent("storage", {
					key: e,
					oldValue: t,
					newValue: n
				}), !0);
			});
		}, Bi);
	}
	stopPolling() {
		this.pollTimer &&= (clearInterval(this.pollTimer), null);
	}
	attachListener() {
		window.addEventListener("storage", this.boundEventHandler);
	}
	detachListener() {
		window.removeEventListener("storage", this.boundEventHandler);
	}
	_addListener(e, t) {
		Object.keys(this.listeners).length === 0 && (this.fallbackToPolling ? this.startPolling() : this.attachListener()), this.listeners[e] || (this.listeners[e] = /* @__PURE__ */ new Set(), this.localCache[e] = this.storage.getItem(e)), this.listeners[e].add(t);
	}
	_removeListener(e, t) {
		this.listeners[e] && (this.listeners[e].delete(t), this.listeners[e].size === 0 && delete this.listeners[e]), Object.keys(this.listeners).length === 0 && (this.detachListener(), this.stopPolling());
	}
	async _set(e, t) {
		await super._set(e, t), this.localCache[e] = JSON.stringify(t);
	}
	async _get(e) {
		let t = await super._get(e);
		return this.localCache[e] = JSON.stringify(t), t;
	}
	async _remove(e) {
		await super._remove(e), delete this.localCache[e];
	}
};
Hi.type = "LOCAL";
var Ui = Hi, Wi = class extends zi {
	constructor() {
		super(() => window.sessionStorage, "SESSION");
	}
	_addListener(e, t) {}
	_removeListener(e, t) {}
};
Wi.type = "SESSION";
var Gi = Wi;
function Ki(e) {
	return Promise.all(e.map(async (e) => {
		try {
			return {
				fulfilled: !0,
				value: await e
			};
		} catch (e) {
			return {
				fulfilled: !1,
				reason: e
			};
		}
	}));
}
var qi = class e {
	constructor(e) {
		this.eventTarget = e, this.handlersMap = {}, this.boundEventHandler = this.handleEvent.bind(this);
	}
	static _getInstance(t) {
		let n = this.receivers.find((e) => e.isListeningto(t));
		if (n) return n;
		let r = new e(t);
		return this.receivers.push(r), r;
	}
	isListeningto(e) {
		return this.eventTarget === e;
	}
	async handleEvent(e) {
		let t = e, { eventId: n, eventType: r, data: i } = t.data, a = this.handlersMap[r];
		if (!a?.size) return;
		t.ports[0].postMessage({
			status: "ack",
			eventId: n,
			eventType: r
		});
		let o = await Ki(Array.from(a).map(async (e) => e(t.origin, i)));
		t.ports[0].postMessage({
			status: "done",
			eventId: n,
			eventType: r,
			response: o
		});
	}
	_subscribe(e, t) {
		Object.keys(this.handlersMap).length === 0 && this.eventTarget.addEventListener("message", this.boundEventHandler), this.handlersMap[e] || (this.handlersMap[e] = /* @__PURE__ */ new Set()), this.handlersMap[e].add(t);
	}
	_unsubscribe(e, t) {
		this.handlersMap[e] && t && this.handlersMap[e].delete(t), t && this.handlersMap[e].size !== 0 || delete this.handlersMap[e], Object.keys(this.handlersMap).length === 0 && this.eventTarget.removeEventListener("message", this.boundEventHandler);
	}
};
qi.receivers = [];
function Ji(e = "", t = 10) {
	let n = "";
	for (let e = 0; e < t; e++) n += Math.floor(Math.random() * 10);
	return e + n;
}
var Yi = class {
	constructor(e) {
		this.target = e, this.handlers = /* @__PURE__ */ new Set();
	}
	removeMessageHandler(e) {
		e.messageChannel && (e.messageChannel.port1.removeEventListener("message", e.onMessage), e.messageChannel.port1.close()), this.handlers.delete(e);
	}
	async _send(e, t, n = 50) {
		let r = typeof MessageChannel < "u" ? new MessageChannel() : null;
		if (!r) throw Error("connection_unavailable");
		let i, a;
		return new Promise((o, s) => {
			let c = Ji("", 20);
			r.port1.start();
			let l = setTimeout(() => {
				s(/* @__PURE__ */ Error("unsupported_event"));
			}, n);
			a = {
				messageChannel: r,
				onMessage(e) {
					let t = e;
					if (t.data.eventId === c) switch (t.data.status) {
						case "ack":
							clearTimeout(l), i = setTimeout(() => {
								s(/* @__PURE__ */ Error("timeout"));
							}, 3e3);
							break;
						case "done":
							clearTimeout(i), o(t.data.response);
							break;
						default: clearTimeout(l), clearTimeout(i), s(/* @__PURE__ */ Error("invalid_response"));
					}
				}
			}, this.handlers.add(a), r.port1.addEventListener("message", a.onMessage), this.target.postMessage({
				eventType: e,
				eventId: c,
				data: t
			}, [r.port2]);
		}).finally(() => {
			a && this.removeMessageHandler(a);
		});
	}
};
function P() {
	return window;
}
function Xi(e) {
	P().location.href = e;
}
function Zi() {
	return P().WorkerGlobalScope !== void 0 && typeof P().importScripts == "function";
}
async function Qi() {
	if (!navigator?.serviceWorker) return null;
	try {
		return (await navigator.serviceWorker.ready).active;
	} catch {
		return null;
	}
}
function $i() {
	return navigator?.serviceWorker?.controller || null;
}
function ea() {
	return Zi() ? self : null;
}
var ta = "firebaseLocalStorageDb", na = 1, ra = "firebaseLocalStorage", ia = "fbase_key", aa = class {
	constructor(e) {
		this.request = e;
	}
	toPromise() {
		return new Promise((e, t) => {
			this.request.addEventListener("success", () => {
				e(this.request.result);
			}), this.request.addEventListener("error", () => {
				t(this.request.error);
			});
		});
	}
};
function oa(e, t) {
	return e.transaction([ra], t ? "readwrite" : "readonly").objectStore(ra);
}
function sa() {
	return new aa(indexedDB.deleteDatabase(ta)).toPromise();
}
function ca() {
	let e = indexedDB.open(ta, na);
	return new Promise((t, n) => {
		e.addEventListener("error", () => {
			n(e.error);
		}), e.addEventListener("upgradeneeded", () => {
			let t = e.result;
			try {
				t.createObjectStore(ra, { keyPath: ia });
			} catch (e) {
				n(e);
			}
		}), e.addEventListener("success", async () => {
			let n = e.result;
			n.objectStoreNames.contains(ra) ? t(n) : (n.close(), await sa(), t(await ca()));
		});
	});
}
async function la(e, t, n) {
	return new aa(oa(e, !0).put({
		[ia]: t,
		value: n
	})).toPromise();
}
async function ua(e, t) {
	let n = await new aa(oa(e, !1).get(t)).toPromise();
	return n === void 0 ? null : n.value;
}
function da(e, t) {
	return new aa(oa(e, !0).delete(t)).toPromise();
}
var fa = 800, pa = 3, ma = class {
	registerLifecycleListeners() {
		typeof window < "u" && typeof window.addEventListener == "function" && (window.addEventListener("pagehide", this.onPageHide), window.addEventListener("pageshow", this.onPageShow));
	}
	unregisterLifecycleListeners() {
		typeof window < "u" && typeof window.removeEventListener == "function" && (window.removeEventListener("pagehide", this.onPageHide), window.removeEventListener("pageshow", this.onPageShow));
	}
	constructor() {
		this.type = "LOCAL", this.dbPromise = null, this._shouldAllowMigration = !0, this.listeners = {}, this.localCache = {}, this.pollTimer = null, this.isClosing = !1, this.pendingWrites = 0, this.receiver = null, this.sender = null, this.serviceWorkerReceiverAvailable = !1, this.activeServiceWorker = null, this.onPageHide = () => {
			this.isClosing = !0, this.stopPolling(), this.dbPromise &&= (this.dbPromise.then((e) => e.close()).catch(() => {}), null);
		}, this.onPageShow = () => {
			this.isClosing && (this.isClosing = !1, Object.keys(this.listeners).length > 0 && this.startPolling());
		}, this._workerInitializationPromise = this.initializeServiceWorkerMessaging().then(() => {}, () => {});
	}
	async _openDb() {
		return this.dbPromise || (this.dbPromise = ca(), this.dbPromise.catch(() => {
			this.dbPromise = null;
		})), this.dbPromise;
	}
	async _withRetries(e) {
		let t = 0;
		for (;;) try {
			return await e(await this._openDb());
		} catch (e) {
			if (t++ > pa) throw e;
			if (this.dbPromise) {
				let e = this.dbPromise;
				this.dbPromise = null;
				try {
					(await e).close();
				} catch {}
			}
		}
	}
	async initializeServiceWorkerMessaging() {
		return Zi() ? this.initializeReceiver() : this.initializeSender();
	}
	async initializeReceiver() {
		this.receiver = qi._getInstance(ea()), this.receiver._subscribe("keyChanged", async (e, t) => ({ keyProcessed: (await this._poll()).includes(t.key) })), this.receiver._subscribe("ping", async (e, t) => ["keyChanged"]);
	}
	async initializeSender() {
		if (this.activeServiceWorker = await Qi(), !this.activeServiceWorker) return;
		this.sender = new Yi(this.activeServiceWorker);
		let e = await this.sender._send("ping", {}, 800);
		e && e[0]?.fulfilled && e[0]?.value.includes("keyChanged") && (this.serviceWorkerReceiverAvailable = !0);
	}
	async notifyServiceWorker(e) {
		if (this.sender && this.activeServiceWorker && $i() === this.activeServiceWorker) try {
			await this.sender._send("keyChanged", { key: e }, this.serviceWorkerReceiverAvailable ? 800 : 50);
		} catch {}
	}
	async _isAvailable() {
		try {
			return indexedDB ? (await this._withRetries(async (e) => {
				await la(e, Ri, "1"), await da(e, Ri);
			}), !0) : !1;
		} catch {}
		return !1;
	}
	async _withPendingWrite(e) {
		this.pendingWrites++;
		try {
			await e();
		} finally {
			this.pendingWrites--;
		}
	}
	async _set(e, t) {
		return this._withPendingWrite(async () => (await this._withRetries((n) => la(n, e, t)), this.localCache[e] = t, this.notifyServiceWorker(e)));
	}
	async _get(e) {
		let t = await this._withRetries((t) => ua(t, e));
		return this.localCache[e] = t, t;
	}
	async _remove(e) {
		return this._withPendingWrite(async () => (await this._withRetries((t) => da(t, e)), delete this.localCache[e], this.notifyServiceWorker(e)));
	}
	async _poll() {
		if (this.isClosing) return [];
		try {
			let e = await this._withRetries((e) => new aa(oa(e, !1).getAll()).toPromise());
			if (this.isClosing || !e || this.pendingWrites !== 0) return [];
			let t = [], n = /* @__PURE__ */ new Set();
			if (e.length !== 0) for (let { fbase_key: r, value: i } of e) n.add(r), JSON.stringify(this.localCache[r]) !== JSON.stringify(i) && (this.notifyListeners(r, i), t.push(r));
			for (let e of Object.keys(this.localCache)) this.localCache[e] && !n.has(e) && (this.notifyListeners(e, null), t.push(e));
			return t;
		} catch (e) {
			return this.isClosing || vn(`Firebase Auth cross-tab polling failed with error: ${e}`), [];
		}
	}
	notifyListeners(e, t) {
		this.localCache[e] = t;
		let n = this.listeners[e];
		if (n) for (let e of Array.from(n)) e(t);
	}
	startPolling() {
		this.stopPolling(), this.pollTimer = setInterval(async () => this._poll(), fa);
	}
	stopPolling() {
		this.pollTimer &&= (clearInterval(this.pollTimer), null);
	}
	_addListener(e, t) {
		Object.keys(this.listeners).length === 0 && (this.startPolling(), this.registerLifecycleListeners()), this.listeners[e] || (this.listeners[e] = /* @__PURE__ */ new Set(), this._get(e).catch(() => {})), this.listeners[e].add(t);
	}
	_removeListener(e, t) {
		this.listeners[e] && (this.listeners[e].delete(t), this.listeners[e].size === 0 && delete this.listeners[e]), Object.keys(this.listeners).length === 0 && (this.stopPolling(), this.unregisterLifecycleListeners());
	}
};
ma.type = "LOCAL";
var ha = ma;
Ir("rcb"), new Dn(3e4, 6e4);
function ga(e, t) {
	return t ? M(t) : (E(e._popupRedirectResolver, e, "argument-error"), e._popupRedirectResolver);
}
var _a = class extends Qr {
	constructor(e) {
		super("custom", "custom"), this.params = e;
	}
	_getIdTokenResponse(e) {
		return oi(e, this._buildIdpRequest());
	}
	_linkToIdToken(e, t) {
		return oi(e, this._buildIdpRequest(t));
	}
	_getReauthenticationResolver(e) {
		return oi(e, this._buildIdpRequest());
	}
	_buildIdpRequest(e) {
		let t = {
			requestUri: this.params.requestUri,
			sessionId: this.params.sessionId,
			postBody: this.params.postBody,
			tenantId: this.params.tenantId,
			pendingToken: this.params.pendingToken,
			returnSecureToken: !0,
			returnIdpCredential: !0
		};
		return e && (t.idToken = e), t;
	}
};
function va(e) {
	return Ti(e.auth, new _a(e), e.bypassAuthState);
}
function ya(e) {
	let { auth: t, user: n } = e;
	return E(n, t, "internal-error"), wi(n, new _a(e), e.bypassAuthState);
}
async function ba(e) {
	let { auth: t, user: n } = e;
	return E(n, t, "internal-error"), Ci(n, new _a(e), e.bypassAuthState);
}
var xa = class {
	constructor(e, t, n, r, i = !1) {
		this.auth = e, this.resolver = n, this.user = r, this.bypassAuthState = i, this.pendingPromise = null, this.eventManager = null, this.filter = Array.isArray(t) ? t : [t];
	}
	execute() {
		return new Promise(async (e, t) => {
			this.pendingPromise = {
				resolve: e,
				reject: t
			};
			try {
				if (this.eventManager = await this.resolver._initialize(this.auth), !this.pendingPromise || (await this.onExecution(), !this.pendingPromise)) return;
				this.eventManager.registerConsumer(this);
			} catch (e) {
				this.pendingPromise && this.reject(e);
			}
		});
	}
	async onAuthEvent(e) {
		if (!this.pendingPromise) return;
		let { urlResponse: t, sessionId: n, postBody: r, tenantId: i, error: a, type: o } = e;
		if (a) {
			this.reject(a);
			return;
		}
		let s = {
			auth: this.auth,
			requestUri: t,
			sessionId: n,
			tenantId: i || void 0,
			postBody: r || void 0,
			user: this.user,
			bypassAuthState: this.bypassAuthState
		};
		try {
			this.resolve(await this.getIdpTask(o)(s));
		} catch (e) {
			this.reject(e);
		}
	}
	onError(e) {
		this.reject(e);
	}
	getIdpTask(e) {
		switch (e) {
			case "signInViaPopup":
			case "signInViaRedirect": return va;
			case "linkViaPopup":
			case "linkViaRedirect": return ba;
			case "reauthViaPopup":
			case "reauthViaRedirect": return ya;
			default: C(this.auth, "internal-error");
		}
	}
	resolve(e) {
		O(this.pendingPromise, "Pending promise was never set"), this.pendingPromise.resolve(e), this.unregisterAndCleanUp();
	}
	reject(e) {
		O(this.pendingPromise, "Pending promise was never set"), this.pendingPromise.reject(e), this.unregisterAndCleanUp();
	}
	unregisterAndCleanUp() {
		this.eventManager && this.eventManager.unregisterConsumer(this), this.pendingPromise = null, this.cleanUp();
	}
}, Sa = new Dn(2e3, 1e4), Ca = class e extends xa {
	constructor(t, n, r, i, a) {
		super(t, n, i, a), this.provider = r, this.authWindow = null, this.pollId = null, e.currentPopupAction && e.currentPopupAction.cancel(), e.currentPopupAction = this;
	}
	async executeNotNull() {
		let e = await this.execute();
		return E(e, this.auth, "internal-error"), e;
	}
	async onExecution() {
		O(this.filter.length === 1, "Popup operations only handle one event");
		let e = Ji();
		this.authWindow = await this.resolver._openPopup(this.auth, this.provider, this.filter[0], e), this.authWindow.associatedEvent = e, this.resolver._originValidation(this.auth).catch((e) => {
			this.reject(e);
		}), this.resolver._isIframeWebStorageSupported(this.auth, (e) => {
			e || this.reject(w(this.auth, "web-storage-unsupported"));
		}), this.pollUserCancellation();
	}
	get eventId() {
		return this.authWindow?.associatedEvent || null;
	}
	cancel() {
		this.reject(w(this.auth, "cancelled-popup-request"));
	}
	cleanUp() {
		this.authWindow && this.authWindow.close(), this.pollId && window.clearTimeout(this.pollId), this.authWindow = null, this.pollId = null, e.currentPopupAction = null;
	}
	pollUserCancellation() {
		let e = () => {
			this.pollId = this.authWindow?.window?.closed ? window.setTimeout(() => {
				this.pollId = null, this.reject(w(this.auth, "popup-closed-by-user"));
			}, 8e3) : window.setTimeout(e, Sa.get());
		};
		e();
	}
};
Ca.currentPopupAction = null;
var wa = "pendingRedirect", Ta = /* @__PURE__ */ new Map(), Ea = class extends xa {
	constructor(e, t, n = !1) {
		super(e, [
			"signInViaRedirect",
			"linkViaRedirect",
			"reauthViaRedirect",
			"unknown"
		], t, void 0, n), this.eventId = null;
	}
	async execute() {
		let e = Ta.get(this.auth._key());
		if (!e) {
			try {
				let t = await Da(this.resolver, this.auth) ? await super.execute() : null;
				e = () => Promise.resolve(t);
			} catch (t) {
				e = () => Promise.reject(t);
			}
			Ta.set(this.auth._key(), e);
		}
		return this.bypassAuthState || Ta.set(this.auth._key(), () => Promise.resolve(null)), e();
	}
	async onAuthEvent(e) {
		if (e.type === "signInViaRedirect") return super.onAuthEvent(e);
		if (e.type === "unknown") this.resolve(null);
		else if (e.eventId) {
			let t = await this.auth._redirectUserForId(e.eventId);
			if (t) return this.user = t, super.onAuthEvent(e);
			this.resolve(null);
		}
	}
	async onExecution() {}
	cleanUp() {}
};
async function Da(e, t) {
	let n = Aa(t), r = ka(e);
	if (!await r._isAvailable()) return !1;
	let i = await r._get(n) === "true";
	return await r._remove(n), i;
}
function Oa(e, t) {
	Ta.set(e._key(), t);
}
function ka(e) {
	return M(e._redirectPersistence);
}
function Aa(e) {
	return ur(wa, e.config.apiKey, e.name);
}
async function ja(e, t, n = !1) {
	if (x(e.app)) return Promise.reject(T(e));
	let r = N(e), i = await new Ea(r, ga(r, t), n).execute();
	return i && !n && (delete i.user._redirectEventId, await r._persistUserIfCurrent(i.user), await r._setRedirectUser(null, t)), i;
}
var Ma = 6e5, Na = class {
	constructor(e) {
		this.auth = e, this.cachedEventUids = /* @__PURE__ */ new Set(), this.consumers = /* @__PURE__ */ new Set(), this.queuedRedirectEvent = null, this.hasHandledPotentialRedirect = !1, this.lastProcessedEventTime = Date.now();
	}
	registerConsumer(e) {
		this.consumers.add(e), this.queuedRedirectEvent && this.isEventForConsumer(this.queuedRedirectEvent, e) && (this.sendToConsumer(this.queuedRedirectEvent, e), this.saveEventToCache(this.queuedRedirectEvent), this.queuedRedirectEvent = null);
	}
	unregisterConsumer(e) {
		this.consumers.delete(e);
	}
	onEvent(e) {
		if (this.hasEventBeenHandled(e)) return !1;
		let t = !1;
		return this.consumers.forEach((n) => {
			this.isEventForConsumer(e, n) && (t = !0, this.sendToConsumer(e, n), this.saveEventToCache(e));
		}), this.hasHandledPotentialRedirect || !Ia(e) || (this.hasHandledPotentialRedirect = !0, t ||= (this.queuedRedirectEvent = e, !0)), t;
	}
	sendToConsumer(e, t) {
		if (e.error && !Fa(e)) {
			let n = e.error.code?.split("auth/")[1] || "internal-error";
			t.onError(w(this.auth, n));
		} else t.onAuthEvent(e);
	}
	isEventForConsumer(e, t) {
		let n = t.eventId === null || !!e.eventId && e.eventId === t.eventId;
		return t.filter.includes(e.type) && n;
	}
	hasEventBeenHandled(e) {
		return Date.now() - this.lastProcessedEventTime >= Ma && this.cachedEventUids.clear(), this.cachedEventUids.has(Pa(e));
	}
	saveEventToCache(e) {
		this.cachedEventUids.add(Pa(e)), this.lastProcessedEventTime = Date.now();
	}
};
function Pa(e) {
	return [
		e.type,
		e.eventId,
		e.sessionId,
		e.tenantId
	].filter((e) => e).join("-");
}
function Fa({ type: e, error: t }) {
	return e === "unknown" && t?.code === "auth/no-auth-event";
}
function Ia(e) {
	switch (e.type) {
		case "signInViaRedirect":
		case "linkViaRedirect":
		case "reauthViaRedirect": return !0;
		case "unknown": return Fa(e);
		default: return !1;
	}
}
async function La(e, t = {}) {
	return A(e, "GET", "/v1/projects", t);
}
var Ra = /^\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3}$/, za = /^https?/;
async function Ba(e) {
	if (e.config.emulator) return;
	let { authorizedDomains: t } = await La(e);
	for (let e of t) try {
		if (Va(e)) return;
	} catch {}
	C(e, "unauthorized-domain");
}
function Va(e) {
	let t = Sn(), { protocol: n, hostname: r } = new URL(t);
	if (e.startsWith("chrome-extension://")) {
		let i = new URL(e);
		return i.hostname === "" && r === "" ? n === "chrome-extension:" && e.replace("chrome-extension://", "") === t.replace("chrome-extension://", "") : n === "chrome-extension:" && i.hostname === r;
	}
	if (!za.test(n)) return !1;
	if (Ra.test(e)) return r === e;
	let i = e.replace(/\./g, "\\.");
	return RegExp("^(.+\\." + i + "|" + i + ")$", "i").test(r);
}
var Ha = new Dn(3e4, 6e4);
function Ua() {
	let e = P().___jsl;
	if (e?.H) {
		for (let t of Object.keys(e.H)) if (e.H[t].r = e.H[t].r || [], e.H[t].L = e.H[t].L || [], e.H[t].r = [...e.H[t].L], e.CP) for (let t = 0; t < e.CP.length; t++) e.CP[t] = null;
	}
}
function Wa(e) {
	return new Promise((t, n) => {
		function r() {
			Ua(), gapi.load("gapi.iframes", {
				callback: () => {
					t(gapi.iframes.getContext());
				},
				ontimeout: () => {
					Ua(), n(w(e, "network-request-failed"));
				},
				timeout: Ha.get()
			});
		}
		if (P().gapi?.iframes?.Iframe) t(gapi.iframes.getContext());
		else if (P().gapi?.load) r();
		else {
			let t = Ir("iframefcb");
			return P()[t] = () => {
				gapi.load ? r() : n(w(e, "network-request-failed"));
			}, Nr(`${Fr()}?onload=${t}`).catch((e) => n(e));
		}
	}).catch((e) => {
		throw Ga = null, e;
	});
}
var Ga = null;
function Ka(e) {
	return Ga ||= Wa(e), Ga;
}
var qa = new Dn(5e3, 15e3), Ja = "__/auth/iframe", Ya = "emulator/auth/iframe", Xa = {
	style: {
		position: "absolute",
		top: "-100px",
		width: "1px",
		height: "1px"
	},
	"aria-hidden": "true",
	tabindex: "-1"
}, Za = /* @__PURE__ */ new Map([
	["identitytoolkit.googleapis.com", "p"],
	["staging-identitytoolkit.sandbox.googleapis.com", "s"],
	["test-identitytoolkit.sandbox.googleapis.com", "t"]
]);
function Qa(e) {
	let t = e.config;
	E(t.authDomain, e, "auth-domain-config-required");
	let n = t.emulator ? On(t, Ya) : `https://${e.config.authDomain}/${Ja}`, r = {
		apiKey: t.apiKey,
		appName: e.name,
		v: Kt
	}, i = Za.get(e.config.apiHost);
	i && (r.eid = i);
	let a = e._getFrameworks();
	return a.length && (r.fw = a.join(",")), `${n}?${_e(r).slice(1)}`;
}
async function $a(e) {
	let t = await Ka(e), n = P().gapi;
	return E(n, e, "internal-error"), t.open({
		where: document.body,
		url: Qa(e),
		messageHandlersFilter: n.iframes.CROSS_ORIGIN_IFRAMES_FILTER,
		attributes: Xa,
		dontclear: !0
	}, (t) => new Promise(async (n, r) => {
		await t.restyle({ setHideOnLeave: !1 });
		let i = w(e, "network-request-failed"), a = P().setTimeout(() => {
			r(i);
		}, qa.get());
		function o() {
			P().clearTimeout(a), n(t);
		}
		t.ping(o).then(o, () => {
			r(i);
		});
	}));
}
var eo = {
	location: "yes",
	resizable: "yes",
	statusbar: "yes",
	toolbar: "no"
}, to = 500, no = 600, ro = "_blank", io = "http://localhost", ao = class {
	constructor(e) {
		this.window = e, this.associatedEvent = null;
	}
	close() {
		if (this.window) try {
			this.window.close();
		} catch {}
	}
};
function oo(e, t, n, r = to, i = no) {
	let a = Math.max((window.screen.availHeight - i) / 2, 0).toString(), o = Math.max((window.screen.availWidth - r) / 2, 0).toString(), s = "", c = {
		...eo,
		width: r.toString(),
		height: i.toString(),
		top: a,
		left: o
	}, l = m().toLowerCase();
	n && (s = hr(l) ? ro : n), pr(l) && (t ||= io, c.scrollbars = "yes");
	let u = Object.entries(c).reduce((e, [t, n]) => `${e}${t}=${n},`, "");
	if (xr(l) && s !== "_self") return so(t || "", s), new ao(null);
	let d = window.open(t || "", s, u);
	E(d, e, "popup-blocked");
	try {
		d.focus();
	} catch {}
	return new ao(d);
}
function so(e, t) {
	let n = document.createElement("a");
	n.href = e, n.target = t;
	let r = document.createEvent("MouseEvent");
	r.initMouseEvent("click", !0, !0, window, 1, 0, 0, 0, 0, !1, !1, !1, !1, 1, null), n.dispatchEvent(r);
}
var co = "__/auth/handler", lo = "emulator/auth/handler", uo = "fac";
async function fo(e, t, n, r, i, a) {
	E(e.config.authDomain, e, "auth-domain-config-required"), E(e.config.apiKey, e, "invalid-api-key");
	let o = {
		apiKey: e.config.apiKey,
		appName: e.name,
		authType: n,
		redirectUrl: r,
		v: Kt,
		eventId: i
	};
	if (t instanceof pi) {
		t.setDefaultLanguage(e.languageCode), o.providerId = t.providerId || "", he(t.getCustomParameters()) || (o.customParameters = JSON.stringify(t.getCustomParameters()));
		for (let [e, t] of Object.entries(a || {})) o[e] = t;
	}
	if (t instanceof mi) {
		let e = t.getScopes().filter((e) => e !== "");
		e.length > 0 && (o.scopes = e.join(","));
	}
	e.tenantId && (o.tid = e.tenantId);
	let s = o;
	for (let e of Object.keys(s)) s[e] === void 0 && delete s[e];
	let c = await e._getAppCheckToken(), l = c ? `#${uo}=${encodeURIComponent(c)}` : "";
	return `${po(e)}?${_e(s).slice(1)}${l}`;
}
function po({ config: e }) {
	return e.emulator ? On(e, lo) : `https://${e.authDomain}/${co}`;
}
var mo = "webStorageSupport", ho = class {
	constructor() {
		this.eventManagers = {}, this.iframes = {}, this.originValidationPromises = {}, this._redirectPersistence = Gi, this._completeRedirectFn = ja, this._overrideRedirectResult = Oa;
	}
	async _openPopup(e, t, n, r) {
		return O(this.eventManagers[e._key()]?.manager, "_initialize() not called before _openPopup()"), oo(e, await fo(e, t, n, Sn(), r), Ji());
	}
	async _openRedirect(e, t, n, r) {
		return await this._originValidation(e), Xi(await fo(e, t, n, Sn(), r)), new Promise(() => {});
	}
	_initialize(e) {
		let t = e._key();
		if (this.eventManagers[t]) {
			let { manager: e, promise: n } = this.eventManagers[t];
			return e ? Promise.resolve(e) : (O(n, "If manager is not set, promise should be"), n);
		}
		let n = this.initAndGetManager(e);
		return this.eventManagers[t] = { promise: n }, n.catch(() => {
			delete this.eventManagers[t];
		}), n;
	}
	async initAndGetManager(e) {
		let t = await $a(e), n = new Na(e);
		return t.register("authEvent", (t) => (E(t?.authEvent, e, "invalid-auth-event"), { status: n.onEvent(t.authEvent) ? "ACK" : "ERROR" }), gapi.iframes.CROSS_ORIGIN_IFRAMES_FILTER), this.eventManagers[e._key()] = { manager: n }, this.iframes[e._key()] = t, n;
	}
	_isIframeWebStorageSupported(e, t) {
		this.iframes[e._key()].send(mo, { type: mo }, (n) => {
			let r = n?.[0]?.[mo];
			r !== void 0 && t(!!r), C(e, "internal-error");
		}, gapi.iframes.CROSS_ORIGIN_IFRAMES_FILTER);
	}
	_originValidation(e) {
		let t = e._key();
		return this.originValidationPromises[t] || (this.originValidationPromises[t] = Ba(e)), this.originValidationPromises[t];
	}
	get _shouldInitProactively() {
		return Cr() || mr() || br();
	}
}, go = "@firebase/auth", _o = "1.13.9", vo = class {
	constructor(e) {
		this.auth = e, this.internalListeners = /* @__PURE__ */ new Map();
	}
	getUid() {
		return this.assertAuthConfigured(), this.auth.currentUser?.uid || null;
	}
	async getToken(e) {
		return this.assertAuthConfigured(), await this.auth._initializationPromise, this.auth.currentUser ? { accessToken: await this.auth.currentUser.getIdToken(e) } : null;
	}
	addAuthTokenListener(e) {
		if (this.assertAuthConfigured(), this.internalListeners.has(e)) return;
		let t = this.auth.onIdTokenChanged((t) => {
			e(t?.stsTokenManager.accessToken || null);
		});
		this.internalListeners.set(e, t), this.updateProactiveRefresh();
	}
	removeAuthTokenListener(e) {
		this.assertAuthConfigured();
		let t = this.internalListeners.get(e);
		t && (this.internalListeners.delete(e), t(), this.updateProactiveRefresh());
	}
	assertAuthConfigured() {
		E(this.auth._initializationPromise, "dependent-sdk-initialized-before-auth");
	}
	updateProactiveRefresh() {
		this.internalListeners.size > 0 ? this.auth._startProactiveRefresh() : this.auth._stopProactiveRefresh();
	}
};
function yo(e) {
	switch (e) {
		case "Node": return "node";
		case "ReactNative": return "rn";
		case "Worker": return "webworker";
		case "Cordova": return "cordova";
		case "WebExtension": return "web-extension";
		default: return;
	}
}
function bo(e) {
	Ut(new Ee("auth", (t, { options: n }) => {
		let r = t.getProvider("app").getImmediate(), i = t.getProvider("heartbeat"), a = t.getProvider("app-check-internal"), { apiKey: o, authDomain: s } = r.options;
		E(o && !o.includes(":"), "invalid-api-key", { appName: r.name });
		let c = new kr(r, i, a, {
			apiKey: o,
			authDomain: s,
			clientPlatform: e,
			apiHost: "identitytoolkit.googleapis.com",
			tokenApiHost: "securetoken.googleapis.com",
			apiScheme: "https",
			sdkClientVersion: wr(e)
		});
		return Kr(c, n), c;
	}, "PUBLIC").setInstantiationMode("EXPLICIT").setInstanceCreatedCallback((e, t, n) => {
		e.getProvider("auth-internal").initialize();
	})), Ut(new Ee("auth-internal", (e) => ((e) => new vo(e))(N(e.getProvider("auth").getImmediate())), "PRIVATE").setInstantiationMode("EXPLICIT")), Yt(go, _o, yo(e)), Yt(go, _o, "esm2020");
}
var xo = ne("authIdTokenMaxAge") || 300, So = null, Co = (e) => async (t) => {
	let n = t && await t.getIdTokenResult(), r = n && ((/* @__PURE__ */ new Date()).getTime() - Date.parse(n.issuedAtTime)) / 1e3;
	if (r && r > xo) return;
	let i = n?.token;
	So !== i && (So = i, await fetch(e, {
		method: i ? "POST" : "DELETE",
		headers: i ? { Authorization: `Bearer ${i}` } : {}
	}));
};
function wo(e = Jt()) {
	let t = Wt(e, "auth");
	if (t.isInitialized()) return t.getImmediate();
	let n = Gr(e, {
		popupRedirectResolver: ho,
		persistence: [
			ha,
			Ui,
			Gi
		]
	}), r = ne("authTokenSyncURL");
	if (r && typeof isSecureContext == "boolean" && isSecureContext) {
		let e = new URL(r, location.origin);
		if (location.origin === e.origin) {
			let t = Co(e.toString());
			Fi(n, t, () => t(n.currentUser)), Pi(n, (e) => t(e));
		}
	}
	let i = ee("auth");
	return i && qr(n, `http://${i}`), n;
}
function To() {
	return document.getElementsByTagName("head")?.[0] ?? document;
}
Mr({
	loadJS(e) {
		return new Promise((t, n) => {
			let r = document.createElement("script");
			r.setAttribute("src", e), r.onload = t, r.onerror = (e) => {
				let t = w("internal-error");
				t.customData = e, n(t);
			}, r.type = "text/javascript", r.charset = "UTF-8", To().appendChild(r);
		});
	},
	gapiScript: "https://apis.google.com/js/api.js",
	recaptchaV2Script: "https://www.google.com/recaptcha/api.js",
	recaptchaEnterpriseScript: "https://www.google.com/recaptcha/enterprise.js?render="
}), bo("Browser");
// node_modules/@simplewebauthn/browser/esm/helpers/bufferToBase64URLString.js
function F(e) {
	let t = new Uint8Array(e), n = "";
	for (let e of t) n += String.fromCharCode(e);
	return btoa(n).replace(/\+/g, "-").replace(/\//g, "_").replace(/=/g, "");
}
// node_modules/@simplewebauthn/browser/esm/helpers/base64URLStringToBuffer.js
function Eo(e) {
	let t = e.replace(/-/g, "+").replace(/_/g, "/"), n = (4 - t.length % 4) % 4, r = t.padEnd(t.length + n, "="), i = atob(r), a = new ArrayBuffer(i.length), o = new Uint8Array(a);
	for (let e = 0; e < i.length; e++) o[e] = i.charCodeAt(e);
	return a;
}
// node_modules/@simplewebauthn/browser/esm/helpers/browserSupportsWebAuthn.js
function Do() {
	return Oo.stubThis(globalThis?.PublicKeyCredential !== void 0 && typeof globalThis.PublicKeyCredential == "function");
}
var Oo = { stubThis: (e) => e };
// node_modules/@simplewebauthn/browser/esm/helpers/toPublicKeyCredentialDescriptor.js
function ko(e) {
	let { id: t } = e;
	return {
		...e,
		id: Eo(t),
		transports: e.transports,
		type: e.type
	};
}
// node_modules/@simplewebauthn/browser/esm/helpers/isValidDomain.js
function Ao(e) {
	return e === "localhost" || /^((xn--[a-z0-9-]+|[a-z0-9]+(-[a-z0-9]+)*)\.)+([a-z]{2,}|xn--[a-z0-9-]+)$/i.test(e);
}
// node_modules/@simplewebauthn/browser/esm/helpers/webAuthnError.js
var I = class extends Error {
	constructor({ message: e, code: t, cause: n, name: r }) {
		super(e, { cause: n }), Object.defineProperty(this, "code", {
			enumerable: !0,
			configurable: !0,
			writable: !0,
			value: void 0
		}), this.name = r ?? n.name, this.code = t;
	}
};
// node_modules/@simplewebauthn/browser/esm/helpers/identifyRegistrationError.js
function jo({ error: e, options: t }) {
	let { publicKey: n } = t;
	if (!n) throw Error("options was missing required publicKey property");
	if (e.name === "AbortError") {
		if (t.signal instanceof AbortSignal) return new I({
			message: "Registration ceremony was sent an abort signal",
			code: "ERROR_CEREMONY_ABORTED",
			cause: e
		});
	} else if (e.name === "ConstraintError") {
		if (n.authenticatorSelection?.requireResidentKey === !0) return new I({
			message: "Discoverable credentials were required but no available authenticator supported it",
			code: "ERROR_AUTHENTICATOR_MISSING_DISCOVERABLE_CREDENTIAL_SUPPORT",
			cause: e
		});
		if (t.mediation === "conditional" && n.authenticatorSelection?.userVerification === "required") return new I({
			message: "User verification was required during automatic registration but it could not be performed",
			code: "ERROR_AUTO_REGISTER_USER_VERIFICATION_FAILURE",
			cause: e
		});
		if (n.authenticatorSelection?.userVerification === "required") return new I({
			message: "User verification was required but no available authenticator supported it",
			code: "ERROR_AUTHENTICATOR_MISSING_USER_VERIFICATION_SUPPORT",
			cause: e
		});
	} else if (e.name === "InvalidStateError") return new I({
		message: "The authenticator was previously registered",
		code: "ERROR_AUTHENTICATOR_PREVIOUSLY_REGISTERED",
		cause: e
	});
	else if (e.name === "NotAllowedError") return new I({
		message: e.message,
		code: "ERROR_PASSTHROUGH_SEE_CAUSE_PROPERTY",
		cause: e
	});
	else if (e.name === "NotSupportedError") return n.pubKeyCredParams.filter((e) => e.type === "public-key").length === 0 ? new I({
		message: "No entry in pubKeyCredParams was of type \"public-key\"",
		code: "ERROR_MALFORMED_PUBKEYCREDPARAMS",
		cause: e
	}) : new I({
		message: "No available authenticator supported any of the specified pubKeyCredParams algorithms",
		code: "ERROR_AUTHENTICATOR_NO_SUPPORTED_PUBKEYCREDPARAMS_ALG",
		cause: e
	});
	else if (e.name === "SecurityError") {
		let t = globalThis.location.hostname;
		if (!Ao(t)) return new I({
			message: `${globalThis.location.hostname} is an invalid domain`,
			code: "ERROR_INVALID_DOMAIN",
			cause: e
		});
		if (n.rp.id !== t) return new I({
			message: `The RP ID "${n.rp.id}" is invalid for this domain`,
			code: "ERROR_INVALID_RP_ID",
			cause: e
		});
	} else if (e.name === "TypeError") {
		if (n.user.id.byteLength < 1 || n.user.id.byteLength > 64) return new I({
			message: "User ID was not between 1 and 64 characters",
			code: "ERROR_INVALID_USER_ID_LENGTH",
			cause: e
		});
	} else if (e.name === "UnknownError") return new I({
		message: "The authenticator was unable to process the specified options, or could not create a new credential",
		code: "ERROR_AUTHENTICATOR_GENERAL_ERROR",
		cause: e
	});
	return e;
}
var Mo = new class {
	constructor() {
		Object.defineProperty(this, "controller", {
			enumerable: !0,
			configurable: !0,
			writable: !0,
			value: void 0
		});
	}
	createNewAbortSignal() {
		if (this.controller) {
			let e = /* @__PURE__ */ Error("Cancelling existing WebAuthn API call for new one");
			e.name = "AbortError", this.controller.abort(e);
		}
		let e = new AbortController();
		return this.controller = e, e.signal;
	}
	cancelCeremony() {
		if (this.controller) {
			let e = /* @__PURE__ */ Error("Manually cancelling existing WebAuthn API call");
			e.name = "AbortError", this.controller.abort(e), this.controller = void 0;
		}
	}
}(), No = ["cross-platform", "platform"];
function Po(e) {
	if (e && !(No.indexOf(e) < 0)) return e;
}
// node_modules/@simplewebauthn/browser/esm/methods/startRegistration.js
async function Fo(e) {
	!e.optionsJSON && e.challenge && (console.warn("startRegistration() was not called correctly. It will try to continue with the provided options, but this call should be refactored to use the expected call structure instead. See https://simplewebauthn.dev/docs/packages/browser#typeerror-cannot-read-properties-of-undefined-reading-challenge for more information."), e = { optionsJSON: e });
	let { optionsJSON: t, useAutoRegister: n = !1 } = e;
	if (!Do()) throw Error("WebAuthn is not supported in this browser");
	let r = {
		...t,
		challenge: Eo(t.challenge),
		user: {
			...t.user,
			id: Eo(t.user.id)
		},
		excludeCredentials: t.excludeCredentials?.map(ko)
	}, i = {};
	n && (i.mediation = "conditional"), i.publicKey = r, i.signal = Mo.createNewAbortSignal();
	let a;
	try {
		a = await navigator.credentials.create(i);
	} catch (e) {
		throw jo({
			error: e,
			options: i
		});
	}
	if (!a) throw Error("Registration was not completed");
	let { id: o, rawId: s, response: c, type: l } = a, u;
	typeof c.getTransports == "function" && (u = c.getTransports());
	let d;
	if (typeof c.getPublicKeyAlgorithm == "function") try {
		d = c.getPublicKeyAlgorithm();
	} catch (e) {
		Io("getPublicKeyAlgorithm()", e);
	}
	let f;
	if (typeof c.getPublicKey == "function") try {
		let e = c.getPublicKey();
		e !== null && (f = F(e));
	} catch (e) {
		Io("getPublicKey()", e);
	}
	let p;
	if (typeof c.getAuthenticatorData == "function") try {
		p = F(c.getAuthenticatorData());
	} catch (e) {
		Io("getAuthenticatorData()", e);
	}
	return {
		id: o,
		rawId: F(s),
		response: {
			attestationObject: F(c.attestationObject),
			clientDataJSON: F(c.clientDataJSON),
			transports: u,
			publicKeyAlgorithm: d,
			publicKey: f,
			authenticatorData: p
		},
		type: l,
		clientExtensionResults: a.getClientExtensionResults(),
		authenticatorAttachment: Po(a.authenticatorAttachment)
	};
}
function Io(e, t) {
	console.warn(`The browser extension that intercepted this WebAuthn API call incorrectly implemented ${e}. You should report this error to them.\n`, t);
}
// node_modules/@simplewebauthn/browser/esm/helpers/browserSupportsWebAuthnAutofill.js
function Lo() {
	if (!Do()) return Ro.stubThis(new Promise((e) => e(!1)));
	let e = globalThis.PublicKeyCredential;
	return e?.isConditionalMediationAvailable === void 0 ? Ro.stubThis(new Promise((e) => e(!1))) : Ro.stubThis(e.isConditionalMediationAvailable());
}
var Ro = { stubThis: (e) => e };
// node_modules/@simplewebauthn/browser/esm/helpers/identifyAuthenticationError.js
function zo({ error: e, options: t }) {
	let { publicKey: n } = t;
	if (!n) throw Error("options was missing required publicKey property");
	if (e.name === "AbortError") {
		if (t.signal instanceof AbortSignal) return new I({
			message: "Authentication ceremony was sent an abort signal",
			code: "ERROR_CEREMONY_ABORTED",
			cause: e
		});
	} else if (e.name === "NotAllowedError") return new I({
		message: e.message,
		code: "ERROR_PASSTHROUGH_SEE_CAUSE_PROPERTY",
		cause: e
	});
	else if (e.name === "SecurityError") {
		let t = globalThis.location.hostname;
		if (!Ao(t)) return new I({
			message: `${globalThis.location.hostname} is an invalid domain`,
			code: "ERROR_INVALID_DOMAIN",
			cause: e
		});
		if (n.rpId !== t) return new I({
			message: `The RP ID "${n.rpId}" is invalid for this domain`,
			code: "ERROR_INVALID_RP_ID",
			cause: e
		});
	} else if (e.name === "UnknownError") return new I({
		message: "The authenticator was unable to process the specified options, or could not create a new assertion signature",
		code: "ERROR_AUTHENTICATOR_GENERAL_ERROR",
		cause: e
	});
	return e;
}
// node_modules/@simplewebauthn/browser/esm/methods/startAuthentication.js
async function Bo(e) {
	!e.optionsJSON && e.challenge && (console.warn("startAuthentication() was not called correctly. It will try to continue with the provided options, but this call should be refactored to use the expected call structure instead. See https://simplewebauthn.dev/docs/packages/browser#typeerror-cannot-read-properties-of-undefined-reading-challenge for more information."), e = { optionsJSON: e });
	let { optionsJSON: t, useBrowserAutofill: n = !1, verifyBrowserAutofillInput: r = !0 } = e;
	if (!Do()) throw Error("WebAuthn is not supported in this browser");
	let i;
	t.allowCredentials?.length !== 0 && (i = t.allowCredentials?.map(ko));
	let a = {
		...t,
		challenge: Eo(t.challenge),
		allowCredentials: i
	}, o = {};
	if (n) {
		if (!await Lo()) throw Error("Browser does not support WebAuthn autofill");
		if (document.querySelectorAll("input[autocomplete$='webauthn']").length < 1 && r) throw Error("No <input> with \"webauthn\" as the only or last value in its `autocomplete` attribute was detected");
		o.mediation = "conditional", a.allowCredentials = [];
	}
	o.publicKey = a, o.signal = Mo.createNewAbortSignal();
	let s;
	try {
		s = await navigator.credentials.get(o);
	} catch (e) {
		throw zo({
			error: e,
			options: o
		});
	}
	if (!s) throw Error("Authentication was not completed");
	let { id: c, rawId: l, response: u, type: d } = s, f;
	return u.userHandle && (f = F(u.userHandle)), {
		id: c,
		rawId: F(l),
		response: {
			authenticatorData: F(u.authenticatorData),
			clientDataJSON: F(u.clientDataJSON),
			signature: F(u.signature),
			userHandle: f
		},
		type: d,
		clientExtensionResults: s.getClientExtensionResults(),
		authenticatorAttachment: Po(s.authenticatorAttachment)
	};
}
// tmp/domain-mail-20261129/portal-login.js
async function Vo(e) {
	let t = await fetch("/auth-api/resolve-login", {
		method: "POST",
		headers: { "Content-Type": "application/json" },
		body: JSON.stringify({ identifier: e })
	}), n = await t.json();
	if (!t.ok) throw Error(n.error || "Unable to sign in. Try again.");
	return n.email;
}
var Ho = document.getElementById("has-login-form"), L = document.getElementById("has-login-email"), Uo = document.getElementById("has-login-password"), Wo = document.getElementById("has-signin"), Go = document.getElementById("has-login-status"), Ko = document.getElementById("toggle-password"), qo = Do(), R = typeof navigator < "u" && /iPhone|iPod|Android.*Mobile/i.test(navigator.userAgent || "") && qo;
qo && Ho.insertAdjacentHTML("afterbegin", `<div class="mobile-passkey-login"><button id="mobile-passkey-signin" type="button" aria-label="Sign in with Face ID / Passkey" title="Sign in with Face ID / Passkey" disabled><svg viewBox="0 0 48 48" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M16 5H10a5 5 0 0 0-5 5v6M32 5h6a5 5 0 0 1 5 5v6M43 32v6a5 5 0 0 1-5 5h-6M16 43h-6a5 5 0 0 1-5-5v-6M16 17v5M32 17v5M25 17v11h-4M16 32c4 5 12 5 16 0"/></svg><span class="faceid-copy"><strong class="mobile-faceid-caption">${R ? "Face ID / fingerprint / device PIN" : "Sign in with passkey"}</strong><small>${R ? "Use your passkey with Face ID, fingerprint, or device PIN." : "Use your device for a fast, secure sign in."}</small></span><span class="faceid-card-arrow" aria-hidden="true">→</span></button><p id="mobile-passkey-help">Use Face ID to sign in.<br>First time? Sign in below to set it up.</p><div id="mobile-passkey-recovery" role="status" aria-live="polite" hidden><strong>Reconnect Face ID</strong><p>This passkey was removed from HAS-Station. The saved copy on your phone is no longer linked. Sign in below and verify your account, then add a new passkey.</p><button id="mobile-passkey-rebind" type="button">Sign in and rebind Face ID</button></div></div><div class="login-or" aria-hidden="true"><span>OR</span></div>`), Ho.insertAdjacentHTML("afterend", "\n<section id=\"factor-chooser\" class=\"factor-chooser\" hidden aria-labelledby=\"factor-title\">\n  <h3 id=\"factor-title\">Choose a way to verify</h3>\n  <div id=\"factor-methods\" role=\"list\"></div>\n  <button id=\"factor-chooser-back\" class=\"login-link\" type=\"button\">Back</button>\n</section>\n<section id=\"passkey-panel\" hidden aria-labelledby=\"passkey-title\">\n  <h3 id=\"passkey-title\">Verify your passkey</h3><p id=\"passkey-description\"></p>\n  <p class=\"passkey-note\">On a shared computer, use your personal phone or security key. Avoid saving a passkey in a shared Windows account.</p>\n  <label id=\"passkey-name-label\" hidden>Passkey name (optional)<input id=\"passkey-name\" maxlength=\"80\" placeholder=\"My phone or security key\" autocomplete=\"off\"></label>\n  <button id=\"passkey-action\" type=\"button\">Continue with passkey</button>\n  <button id=\"use-recovery\" class=\"login-link\" type=\"button\">Use a recovery code</button>\n  <form id=\"recovery-form\" hidden><label>Recovery code<input id=\"recovery-code\" autocomplete=\"off\" spellcheck=\"false\" required maxlength=\"39\" placeholder=\"xxxx-xxxx-xxxx-xxxx-xxxx-xxxx-xxxx-xxxx\"></label><button type=\"submit\">Recover and add a new passkey</button></form>\n  <p id=\"recovery-help\">Lost all passkeys and recovery codes? Contact your account administrator for identity verification and a security reset.</p>\n  <button id=\"factor-back\" class=\"login-link\" type=\"button\">Choose another method</button>\n</section>\n<section id=\"recovery-codes-panel\" hidden><h3>Save your recovery codes</h3><p>Each code works once, after your email and password. Keep them somewhere safe, separate from your passkey device. These codes are shown only now.</p><pre id=\"recovery-codes\"></pre><button id=\"download-codes\" type=\"button\">Download codes</button><label class=\"save-codes\"><input id=\"codes-saved\" type=\"checkbox\">I have saved my recovery codes</label><button id=\"codes-continue\" type=\"button\" disabled>Continue</button></section>\n<section id=\"security-panel\" hidden><h3>Passkeys</h3><p>Each phone, computer, or security key can have its own passkey.</p><ul id=\"passkey-list\"></ul><p id=\"recovery-count\"></p><label>Passkey name (optional)<input id=\"backup-name\" maxlength=\"80\" placeholder=\"This phone or computer\" autocomplete=\"off\"></label><button id=\"add-passkey\" type=\"button\">Add this device</button><button id=\"add-other-passkey\" type=\"button\">Add a phone or another device</button><button id=\"add-security-key\" type=\"button\">Add a backup security key</button><button id=\"rotate-codes\" class=\"login-link\" type=\"button\">Replace recovery codes</button><button id=\"security-continue\" type=\"button\">Continue to HAS-STATION</button></section>\n<section id=\"device-passkey-panel\" hidden><h3>Add a passkey for this device</h3><p>This phone or computer does not have a passkey yet. Add one to sign in with Face ID, Windows Hello, or a fingerprint next time.</p><label>Passkey name (optional)<input id=\"device-passkey-name\" maxlength=\"80\" placeholder=\"This phone or computer\" autocomplete=\"off\"></label><button id=\"save-device-passkey\" type=\"button\">Add a passkey</button><button id=\"skip-device-passkey\" class=\"login-link\" type=\"button\">Not now</button></section>\n<div id=\"login-tools\"><button id=\"verify-email\" class=\"login-link\" type=\"button\" hidden>Send verification email</button><button id=\"reset-password\" class=\"login-link\" type=\"button\">Forgot password?</button><button id=\"switch-account\" class=\"login-link\" type=\"button\" hidden>Sign in with another account</button></div>");
var z = (e) => document.getElementById(e);
z("login-tools").after(Go);
var B, V, H = !1, U = !1, W = !1, Jo = [], G = !1, K = !1, Yo = !1, Xo = !1, q = { enrolled: !1 };
function Zo(e) {
	if (R) {
		try {
			localStorage.setItem("has-mobile-passkey-enabled", e ? "1" : "0");
		} catch {}
		if (e) try {
			sessionStorage.removeItem("has-passkey-auto-signout");
		} catch {}
	}
}
function Qo() {
	try {
		let e = localStorage.getItem("has-mobile-passkey-enabled");
		if (e !== null) return e === "1";
		for (let e = 0; e < (localStorage.length || 0); e++) {
			let t = localStorage.key(e);
			if (t?.startsWith("has-device-passkeys:") && JSON.parse(localStorage.getItem(t) || "[]")?.length) return !0;
		}
	} catch {}
	return !1;
}
async function $o() {
	if (!R || os || Yo || Xo || K || U || !B || Ho.hidden || document.visibilityState === "hidden" || L.value || Uo.value || !Qo()) return !1;
	try {
		if (sessionStorage.getItem("has-passkey-auto-signout")) return sessionStorage.removeItem("has-passkey-auto-signout"), Xo = !0, !1;
	} catch {}
	return Yo = !0, await Cs(!0), !0;
}
function es() {
	K = !0, Zo(!1), Y("has-login-form"), z("mobile-passkey-recovery").hidden = !1, z("mobile-passkey-help").hidden = !0, z("mobile-passkey-signin").setAttribute("aria-label", "Try another Face ID / Passkey"), J("This passkey is no longer linked. Sign in below to reconnect Face ID.", !0), z("mobile-passkey-recovery").scrollIntoView?.({
		block: "center",
		behavior: "smooth"
	});
}
function ts() {
	G = !1, Y("device-passkey-panel"), z("device-passkey-panel").querySelector("h3").textContent = K ? "Reconnect Face ID on this phone" : "Add a passkey for this device", z("device-passkey-panel").querySelector("p").textContent = K ? "Your account is verified. Add a new passkey to restore direct Face ID sign-in on this phone." : "This phone or computer does not have a passkey yet. Add one to sign in with Face ID, Windows Hello, or a fingerprint next time.", z("save-device-passkey").textContent = K ? "Bind Face ID again" : "Add a passkey", J("");
}
qo && (z("mobile-passkey-rebind").onclick = () => {
	U || (es(), z("mobile-passkey-signin").hidden = !0, V?.email && !L.value && (L.value = V.email), L.focus?.());
});
function ns() {
	try {
		return typeof localStorage > "u" || !V?.uid ? null : JSON.parse(localStorage.getItem("has-device-passkeys:" + V.uid) || "[]");
	} catch {
		return null;
	}
}
function rs(e) {
	let t = ns();
	if (e && t && !t.includes(e)) {
		t.push(e);
		try {
			localStorage.setItem("has-device-passkeys:" + V.uid, JSON.stringify(t));
		} catch {}
	}
}
function is(e = []) {
	let t = ns();
	return !t || e.some((e) => t.includes(e));
}
var as = new URLSearchParams(location.search).has("reauth"), os = new URLSearchParams(location.search).get("security") === "passkeys";
function J(e, t = !1) {
	Go.textContent = e, Go.classList.toggle("has-login-error", t);
}
function Y(e) {
	for (let t of [
		"has-login-form",
		"factor-chooser",
		"passkey-panel",
		"recovery-codes-panel",
		"security-panel",
		"device-passkey-panel"
	]) z(t).hidden = t !== e;
	z("switch-account").hidden = e === "has-login-form";
}
var ss = e(navigator);
for (let e of ["passkey-name", "device-passkey-name"]) z(e).value = ss;
z("backup-name").placeholder = ss;
function X(e) {
	z("passkey-action").hidden = !1, q = {
		...q,
		...e
	}, q.deviceEnrollment = e.deviceEnrollment === !0, W = q.deviceEnrollment || !e.enrolled || e.recovery, Y("passkey-panel"), z("passkey-title").textContent = q.deviceEnrollment ? "Create a passkey on this phone" : W ? "Create your passkey" : "Verify your passkey", z("passkey-description").textContent = q.deviceEnrollment ? "Your password is verified. Save a passkey on this phone using Face ID, fingerprint, or your device PIN. Your other passkeys will stay active." : e.recovery ? "Your recovery code was accepted. Create a replacement passkey to complete sign-in." : W ? "After email and password, use Face ID, fingerprint, Windows Hello or a security key to protect your account." : "Confirm using your passkey with Face ID, fingerprint, Windows Hello or a security key.", z("passkey-action").textContent = W ? "Create a passkey" : "Continue with passkey", z("passkey-name-label").hidden = !W, z("passkey-action").disabled = W && !q.deviceEnrollment && !e.recovery && !e.enrollmentApproved, z("use-recovery").hidden = !!e.recovery, z("factor-back").hidden = !!e.recovery, z("recovery-form").hidden = !0, z("passkey-authenticator-fallback")?.remove(), J(W && !q.deviceEnrollment && !e.recovery && !e.enrollmentApproved ? "Contact your administrator to verify your employee identity and authorize first-time setup. No phone number is needed." : ""), Do() || (z("passkey-action").disabled = !0, J("This browser cannot use passkeys. Use an updated browser, or use a recovery code to enroll on a supported device.", !0));
}
var cs = { passkey: "<svg viewBox=\"0 0 24 24\" aria-hidden=\"true\"><circle cx=\"12\" cy=\"8\" r=\"3\"/><path d=\"M6 19c1.2-3 3.2-4.5 6-4.5S16.8 16 18 19\"/><path d=\"M16 8.5 18 7\"/></svg>" };
function ls(e) {
	q = {
		...q,
		...e,
		deviceEnrollment: !1,
		requirePasskey: !0
	};
	let t = [], n = !e.enrolled || is(e.credentialIds || []);
	if (t.push({
		id: "choose-passkey",
		kind: "passkey",
		label: e.enrolled ? "Passkey / Face ID / Windows Hello" : "Create a passkey",
		detail: n ? "Face ID, fingerprint, Windows Hello, or a security key" : "Use your personal phone or backup security key"
	}), z("factor-methods").replaceChildren(...t.map((e) => {
		let t = document.createElement("button");
		return t.type = "button", t.id = e.id, t.className = "factor-option", t.dataset.factor = e.kind, t.setAttribute("role", "listitem"), t.innerHTML = `<span class="factor-icon">${cs[e.kind]}</span><span class="factor-copy"><strong></strong><small></small></span>`, t.querySelector("strong").textContent = e.label, t.querySelector("small").textContent = e.detail, t.onclick = () => {
			if (e.kind === "passkey" && (q = {
				...q,
				requirePasskey: !0
			}, X(q), q.enrolled)) return z("passkey-action").onclick();
		}, t;
	})), Y("factor-chooser"), R && e.enrolled && n && setTimeout(() => {
		!z("factor-chooser").hidden && !U && z("choose-passkey")?.click();
	}, 0), t.length) {
		J("");
		let e = z("factor-methods").querySelector("button");
		typeof e?.focus == "function" && e.focus();
	} else J("No verification method is available for this account. Contact your administrator.", !0);
}
function us(e) {
	Jo = e, z("recovery-codes").textContent = e.join("\n"), z("codes-saved").checked = !1, z("codes-continue").disabled = !0, Y("recovery-codes-panel"), J("Save these codes before continuing.");
}
function Z(e) {
	try {
		V?.uid && (e ? sessionStorage.setItem("has-passkey-recovery-pending:" + V.uid, "1") : sessionStorage.removeItem("has-passkey-recovery-pending:" + V.uid));
	} catch {}
}
function ds() {
	try {
		return !!V?.uid && sessionStorage.getItem("has-passkey-recovery-pending:" + V.uid) === "1";
	} catch {
		return !!q?.recovery;
	}
}
function fs() {
	X({
		enrolled: !0,
		recovery: !1
	}), z("passkey-title").textContent = "Recover your account", z("passkey-description").textContent = "Enter an unused recovery code to create a replacement passkey on this device.", z("passkey-action").hidden = !0, z("use-recovery").hidden = !0, z("recovery-form").hidden = !1, J("Your previous recovery authorization expired. Enter an unused recovery code to continue.", !0);
}
async function ps(e) {
	if (e.code === "PASSKEY_REAUTH_REQUIRED" && (q?.recovery || ds())) Z(!0), fs();
	else if (e.code === "PASSKEY_REAUTH_REQUIRED") X({
		...q,
		enrolled: !0,
		recovery: !1
	}), J("Verify your passkey again to manage account security.");
	else {
		if (e.code === "REAUTH_REQUIRED" || e.code === "PASSKEY_REQUIRED") return K && R ? es() : (Y("has-login-form"), J(ds() ? "Enter your email and password again, then use an unused recovery code to create a replacement passkey." : "Enter your email and password again, then verify your passkey.", !0));
		e.name === "InvalidStateError" || e.code === "ERROR_AUTHENTICATOR_PREVIOUSLY_REGISTERED" || /previously registered|already registered/i.test(e.message || "") ? (G = !1, J(K ? "Your phone still has the old passkey. Remove the outdated HAS-Station entry from your phone’s saved passwords/passkeys, then tap Bind Face ID again." : "A passkey for this account is already saved in the selected authenticator. You can continue, or choose another device to add a different passkey.")) : J(e.name === "NotAllowedError" || e.code === "ERROR_CEREMONY_ABORTED" || e.code === "ERROR_PASSTHROUGH_SEE_CAUSE" && e.cause?.name === "NotAllowedError" ? q?.recovery ? "Recovery code accepted. Passkey creation was cancelled or blocked by this browser. Tap Create a passkey to finish on this device." : "Passkey verification was cancelled or timed out. Try again or use your recovery code." : e.message || "Unable to verify. Please try again.", !0);
	}
}
async function Q(e) {
	if (U) return;
	U = !0;
	let t = [...document.querySelectorAll("#device-passkey-panel button,#factor-chooser button,#passkey-panel button,#security-panel button,#recovery-codes-panel button")], n = t.map((e) => e.disabled);
	t.forEach((e) => e.disabled = !0);
	try {
		await e();
	} catch (e) {
		await ps(e);
	} finally {
		U = !1, t.forEach((e, t) => e.disabled = n[t]), z("codes-continue").disabled = !z("codes-saved").checked;
	}
}
async function ms() {
	let e = await $("/credentials");
	Y("security-panel");
	let t = e.credentials.length <= 1;
	z("passkey-list").replaceChildren(...e.credentials.map((e) => {
		let n = document.createElement("li"), r = document.createElement("span"), i = document.createElement("small"), a = document.createElement("button");
		return r.textContent = e.name, i.textContent = "Added " + new Date(e.created).toLocaleDateString() + (e.lastUsed ? " · Last used " + new Date(e.lastUsed).toLocaleDateString() : " · Not used yet"), a.type = "button", a.textContent = "Remove", a.className = "login-link", a.disabled = t, a.onclick = () => {
			window.confirm("Remove this passkey? Other signed-in devices will need to verify again.") && Q(async () => {
				await $("/credentials/remove", { id: e.id }), await ms(), J("Passkey removed from HAS-Station. Saved copies on your devices will no longer sign in. Use another sign-in method to add a new passkey.");
			});
		}, n.append(r, i, a), n;
	})), z("recovery-count").textContent = e.recoveryCodesRemaining + " recovery codes remaining.";
}
async function hs() {
	if (Jo = [], z("recovery-codes").textContent = "", K) return ts();
	os ? (await ms(), J("")) : G ? (G = !1, Y("device-passkey-panel"), J("")) : vs();
}
async function gs(e, t = !1, n = !1, r = !1) {
	e ||= n ? "Security key" : t ? "Phone or other device" : ss;
	let i = r ? "/device/register" : "/register", a = await $(i + "/options", {});
	R && !t && (a.options.authenticatorSelection = {
		...a.options.authenticatorSelection,
		authenticatorAttachment: "platform"
	}, a.options.hints = ["client-device"]), t && (a.options.authenticatorSelection = {
		...a.options.authenticatorSelection,
		authenticatorAttachment: "cross-platform"
	}, a.options.hints = n ? ["security-key"] : ["hybrid", "security-key"]);
	let o = await Fo({ optionsJSON: a.options }), s = await $(i + "/verify", {
		requestId: a.requestId,
		response: o,
		name: e
	});
	Zo(!0), Z(!1), K = !1, q.deviceEnrollment = !1, qo && (z("mobile-passkey-recovery").hidden = !0, z("mobile-passkey-signin").hidden = !1, z("mobile-passkey-help").hidden = !1), rs(s.credentialId), q = {
		...q,
		enrolled: !0,
		recovery: !1,
		requirePasskey: !1,
		credentialIds: [.../* @__PURE__ */ new Set([...q.credentialIds || [], s.credentialId])]
	}, G = !1, s.recoveryCodes ? us(s.recoveryCodes) : os || z("security-panel") && !z("security-panel").hidden ? (await ms(), J("Passkey added.")) : vs();
}
function _s() {
	let e = new URLSearchParams(location.search).get("next") || "/home";
	return /^\/(?:home|profile|admin|hr|qa|QA|has-(?:pbb(?:-[a-z-]+)?|form|report(?:-dashboard)?|checklist)|attendance-request|approval-workflow)(?:\.html)?(?:\?[^#]*)?$/.test(e) ? e : "/home";
}
function vs() {
	for (let e of ["localStorage", "sessionStorage"]) try {
		window[e].setItem("mufc_login_origin", "has");
		for (let t of [
			"mufc_allow_app_entry",
			"mufc_auth_session_started_at",
			"mufc_auth_last_activity_at"
		]) window[e].setItem(t, String(Date.now()));
	} catch {}
	location.replace(_s());
}
async function $(e, t) {
	let n = await fetch("/auth-api" + e, {
		method: t === void 0 ? "GET" : "POST",
		headers: {
			Authorization: "Bearer " + await V.getIdToken(),
			...t === void 0 ? {} : { "Content-Type": "application/json" }
		},
		...t === void 0 ? {} : { body: JSON.stringify(t) }
	}), r = await n.json();
	if (!n.ok) throw Object.assign(Error(r.error || "Authentication failed. Please try again."), { code: r.code });
	if (r.customToken) {
		let e = H;
		H = !0;
		try {
			V = (await Oi(B, r.customToken)).user;
		} finally {
			H = e;
		}
	}
	return r;
}
var ys = /* @__PURE__ */ new Map(), bs = 6e4;
async function xs(e = V) {
	if (!e) return;
	let t = z("verify-email"), n = "has-email-verification:" + e.uid + ":" + (e.email || ""), r = ys.get(n);
	if (r?.pending) return r.pending;
	let i = r?.sentAt || 0;
	try {
		i = Math.max(i, Number(sessionStorage.getItem(n)) || 0);
	} catch {}
	if (t.hidden = !1, t.textContent = "Resend verification email", Date.now() - i < bs) {
		J("Verification email already sent. Check your inbox and spam folder, then sign in again. Please wait a minute before resending.");
		return;
	}
	t.disabled = !0, J("Sending verification email…");
	let a = {
		sentAt: i,
		pending: null
	};
	return ys.set(n, a), a.pending = (async () => {
		try {
			await Mi(e), a.sentAt = Date.now();
			try {
				sessionStorage.setItem(n, String(a.sentAt));
			} catch {}
			V?.uid === e.uid && J("Verification email sent. Check your inbox and spam folder, then sign in again.");
		} catch (t) {
			if (t.code === "auth/too-many-requests") {
				a.sentAt = Date.now();
				try {
					sessionStorage.setItem(n, String(a.sentAt));
				} catch {}
			}
			V?.uid === e.uid && J(t.code === "auth/too-many-requests" ? "Too many email requests. Please wait before trying again." : "Unable to send verification email. Tap Resend verification email to try again.", !0);
		} finally {
			a.pending = null, t.disabled = !1;
		}
	})(), a.pending;
}
async function Ss(e) {
	V = e;
	try {
		let e = await $("/status");
		if (z("verify-email").hidden = !0, K && !e.needsReauthentication && (q = {
			...q,
			...e
		}, e.verified)) return ts();
		if (q = {
			...q,
			...e
		}, e.verified && Z(!1), e.verified && as && !e.recentPasskey) {
			X({
				...e,
				enrolled: !0
			});
			return;
		}
		if (e.verified && !os) return vs();
		if (e.recovery) {
			Z(!0), X(e);
			return;
		}
		if (e.enrolled || Z(!1), ds() && !e.needsReauthentication) {
			fs();
			return;
		}
		if (R && e.passwordEnrollmentAllowed && !e.verified && !e.recovery && !e.needsReauthentication) {
			X({
				...e,
				deviceEnrollment: !0
			});
			return;
		}
		if (!H && await $o()) return;
		if (e.needsReauthentication) {
			Y("has-login-form"), J("Enter your email and password again to continue.");
			return;
		}
		e.verified && !e.recentPasskey ? X({
			...e,
			enrolled: !0
		}) : e.verified ? (await ms(), J("")) : e.recovery ? X(e) : ls(e);
	} catch (t) {
		if (z("verify-email").hidden = t.code !== "EMAIL_VERIFICATION_REQUIRED", t.code === "EMAIL_VERIFICATION_REQUIRED") {
			Y("has-login-form"), await xs(e);
			return;
		}
		throw t;
	}
}
async function Cs(e = !1) {
	if (!U && B) {
		U = H = !0, z("mobile-passkey-signin").disabled = !0, z("mobile-passkey-signin").setAttribute("aria-busy", "true"), Wo.disabled = !0, J("Confirm with Face ID or your phone’s passkey…");
		try {
			let e = async (e, t) => {
				let n = await fetch("/auth-api/login/" + e, {
					method: "POST",
					headers: { "Content-Type": "application/json" },
					body: JSON.stringify(t)
				}), r = await n.json();
				if (!n.ok) throw Object.assign(Error(r.error || "Unable to sign in with this passkey."), { code: r.code });
				return r;
			}, t = await e("options", {});
			t.options.hints = ["client-device"];
			let n = await Bo({ optionsJSON: t.options }), r = await e("verify", {
				requestId: t.requestId,
				response: n
			}), i = await Oi(B, r.customToken);
			Zo(!0), K = !1, z("mobile-passkey-recovery").hidden = !0, await Ss(i.user);
		} catch (t) {
			if (t.code === "PASSKEY_NOT_REGISTERED") {
				es();
				return;
			}
			let n = t.name === "NotAllowedError" || /CANCEL|ABORT/i.test(t.code || "");
			e && (n || t.name === "SecurityError" || t.name === "InvalidStateError") ? J("Tap the Face ID icon to sign in, or use your password below.") : J(n ? "Passkey sign-in was cancelled. Try again or sign in below." : t.message || "Unable to sign in. Use your password below to add a passkey for this phone.", !0);
		} finally {
			U = H = !1, document.getElementById("mobile-passkey-signin").disabled = !1, document.getElementById("mobile-passkey-signin").removeAttribute("aria-busy"), Wo.disabled = !1;
		}
	}
}
qo && (z("mobile-passkey-signin").onclick = () => Cs(), document.addEventListener("visibilitychange", () => {
	document.visibilityState === "visible" && !V && $o();
})), z("factor-chooser-back").onclick = () => {
	Y("has-login-form"), J("");
}, z("factor-back").onclick = () => ls(q), z("passkey-action").onclick = () => Q(async () => {
	if (J(W ? "Follow your device instructions to create a passkey…" : "Confirm on your device…"), W) return gs(z("passkey-name").value.trim() || (R ? "My phone" : ""), !1, !1, q.deviceEnrollment);
	let e = await $("/authenticate/options", {});
	e.options.hints = ["client-device"];
	let t = await Bo({ optionsJSON: e.options });
	await $("/authenticate/verify", {
		requestId: e.requestId,
		response: t
	}), Z(!1), t?.id && rs(t.id), q = {
		...q,
		recentPasskey: !0
	}, t?.id && ns() && !ns().includes(t.id) && (G = !0), await hs();
}), z("use-recovery").onclick = () => {
	z("recovery-form").hidden = !z("recovery-form").hidden;
}, z("recovery-form").onsubmit = (e) => {
	e.preventDefault(), Q(async () => {
		await $("/recovery", { code: z("recovery-code").value.trim() }), z("recovery-code").value = "", Z(!0), X({
			enrolled: !0,
			recovery: !0
		}), J("Recovery code accepted. Follow your device instructions to create a replacement passkey…"), await gs(z("passkey-name").value.trim());
	});
}, z("codes-saved").onchange = () => {
	z("codes-continue").disabled = !z("codes-saved").checked;
}, z("codes-continue").onclick = () => {
	z("codes-saved").checked && Q(hs);
}, z("download-codes").onclick = () => {
	let e = new Blob(["HAS-STATION recovery codes\nAccount: " + V.email + "\nEach code works once after email/password sign-in.\n\n" + Jo.join("\n")], { type: "text/plain" }), t = URL.createObjectURL(e), n = document.createElement("a");
	n.href = t, n.download = "HAS-STATION-recovery-codes.txt", n.click(), setTimeout(() => URL.revokeObjectURL(t), 1e3);
}, z("add-security-key").onclick = () => Q(() => gs(z("backup-name").value.trim() || "Backup security key", !0, !0)), z("add-other-passkey").onclick = () => Q(async () => {
	J("On this computer, choose another device in the system prompt. Scan the computer QR code with your phone, keep Bluetooth on, and save the passkey on your phone."), await gs(z("backup-name").value.trim() || "Phone or other device", !0);
}), z("add-passkey").onclick = () => Q(() => gs(z("backup-name").value.trim())), z("save-device-passkey").onclick = () => Q(() => gs(z("device-passkey-name").value.trim())), z("skip-device-passkey").onclick = () => {
	G = !1, vs();
}, z("rotate-codes").onclick = () => {
	window.confirm("Replace all previous recovery codes? Save the new codes before leaving this page.") && Q(async () => us((await $("/recovery/rotate", {})).recoveryCodes));
}, z("security-continue").onclick = vs, z("switch-account").onclick = () => Q(async () => {
	Xo = !0, Z(!1), await $("/logout", {}), await Li(B), V = null, Y("has-login-form"), Jo = [], z("recovery-codes").textContent = "", J("");
}), Ko.onclick = () => {
	let e = Uo.type === "password";
	Uo.type = e ? "text" : "password", Ko.textContent = e ? "Hide" : "Show", Ko.setAttribute("aria-pressed", String(e)), Ko.setAttribute("aria-label", e ? "Hide password" : "Show password");
}, Ho.onsubmit = async (e) => {
	if (e.preventDefault(), !U && B) {
		U = H = !0, Wo.disabled = !0, J("Checking sign-in…");
		try {
			await Ss((await ji(B, await Vo(L.value.trim()), Uo.value)).user);
		} catch (e) {
			J(e.code === "auth/too-many-requests" ? "Too many attempts. Please wait and try again." : e.code?.startsWith("auth/") ? "Unable to sign in. Check your email and password." : e.message, !0);
		} finally {
			Uo.value = "", U = H = !1, Wo.disabled = !1;
		}
	}
}, z("verify-email").onclick = () => xs(), z("reset-password").onclick = async () => {
	if (!L.value.trim() || !L.reportValidity()) L.focus();
	else try {
		if (!(await fetch("/auth-api/password-reset", {
			method: "POST",
			headers: { "Content-Type": "application/json" },
			body: JSON.stringify({ email: await Vo(L.value.trim()) })
		})).ok) throw Error("Unable to send");
		J("If this account exists, a password reset email has been sent.");
	} catch {
		J("Unable to send password reset email. Please try again later.", !0);
	}
};
try {
	let e = await fetch("/__/firebase/init.json");
	if (!e.ok) throw Error("Configuration unavailable");
	B = wo(qt(await e.json())), await Ni(B, Gi), Wo.disabled = !1, J(""), qo && (z("mobile-passkey-signin").disabled = !1), Ii(B, (e) => {
		e && !H ? Ss(e).catch(async (e) => {
			await $o() || J(e.message, !0);
		}) : e || (V = null, Y("has-login-form"), z("verify-email").hidden = !0, Wo.disabled = !1, H || $o());
	});
} catch {
	J("Unable to connect. Please reload and try again.", !0);
}
