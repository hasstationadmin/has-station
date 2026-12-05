// source/.maria-qa-build/passkey-ceremony.js
async function e(e, { abort: t, onCancel: n, timeoutMs: r = 6e4 }) {
	let i, a = !1, o, s = (e) => {
		if (!a) {
			a = !0, o(Object.assign(Error(e), { code: e }));
			try {
				t();
			} catch {}
		}
	}, c = new Promise((e, t) => {
		o = t;
	});
	try {
		return n(() => s("PASSKEY_WAIT_CANCELLED")), i = setTimeout(() => s("PASSKEY_WAIT_TIMEOUT"), r), await Promise.race([e(), c]);
	} finally {
		a = !0, clearTimeout(i), n(null);
	}
}
// source/.maria-qa-build/device-passkey-name.js
function t(e = globalThis.navigator || {}) {
	let t = String(e.userAgent || ""), n = /iPad/i.test(t) || /Macintosh/i.test(t) && Number(e.maxTouchPoints) > 1 ? "iPad" : /iPhone/i.test(t) ? "iPhone" : /Android/i.test(t) ? "Android" : /Windows/i.test(t) ? "Windows" : /Mac/i.test(t) ? "Mac" : /CrOS/i.test(t) ? "Chromebook" : /Linux/i.test(t) ? "Linux" : "This device", r = /Edg(?:A|iOS)?\//i.test(t) ? "Edge" : /SamsungBrowser\//i.test(t) ? "Samsung Internet" : /Firefox\/|FxiOS\//i.test(t) ? "Firefox" : /Chrome\/|CriOS\//i.test(t) ? "Chrome" : /Safari\//i.test(t) ? "Safari" : "";
	return r ? `${n} · ${r}` : n;
}
// source/node_modules/@firebase/util/dist/postinstall.mjs
var n = () => void 0, r = function(e) {
	let t = [], n = 0;
	for (let r = 0; r < e.length; r++) {
		let i = e.charCodeAt(r);
		i < 128 ? t[n++] = i : i < 2048 ? (t[n++] = i >> 6 | 192, t[n++] = i & 63 | 128) : (i & 64512) == 55296 && r + 1 < e.length && (e.charCodeAt(r + 1) & 64512) == 56320 ? (i = 65536 + ((i & 1023) << 10) + (e.charCodeAt(++r) & 1023), t[n++] = i >> 18 | 240, t[n++] = i >> 12 & 63 | 128, t[n++] = i >> 6 & 63 | 128, t[n++] = i & 63 | 128) : (t[n++] = i >> 12 | 224, t[n++] = i >> 6 & 63 | 128, t[n++] = i & 63 | 128);
	}
	return t;
}, i = function(e) {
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
}, a = {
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
		return this.HAS_NATIVE_SUPPORT && !t ? btoa(e) : this.encodeByteArray(r(e), t);
	},
	decodeString(e, t) {
		return this.HAS_NATIVE_SUPPORT && !t ? atob(e) : i(this.decodeStringToByteArray(e, t));
	},
	decodeStringToByteArray(e, t) {
		this.init_();
		let n = t ? this.charToByteMapWebSafe_ : this.charToByteMap_, r = [];
		for (let t = 0; t < e.length;) {
			let i = n[e.charAt(t++)], a = t < e.length ? n[e.charAt(t)] : 0;
			++t;
			let s = t < e.length ? n[e.charAt(t)] : 64;
			++t;
			let c = t < e.length ? n[e.charAt(t)] : 64;
			if (++t, i == null || a == null || s == null || c == null) throw new o();
			let l = i << 2 | a >> 4;
			if (r.push(l), s !== 64) {
				let e = a << 4 & 240 | s >> 2;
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
}, o = class extends Error {
	constructor() {
		super(...arguments), this.name = "DecodeBase64StringError";
	}
}, s = function(e) {
	let t = r(e);
	return a.encodeByteArray(t, !0);
}, c = function(e) {
	return s(e).replace(/\./g, "");
}, l = function(e) {
	try {
		return a.decodeString(e, !0);
	} catch (e) {
		console.error("base64Decode failed: ", e);
	}
	return null;
};
function u() {
	if (typeof self < "u") return self;
	if (typeof window < "u") return window;
	if (typeof global < "u") return global;
	throw Error("Unable to locate global object.");
}
var d = () => u().__FIREBASE_DEFAULTS__, f = () => {
	if (typeof process > "u" || process.env === void 0) return;
	let e = process.env.__FIREBASE_DEFAULTS__;
	if (e) return JSON.parse(e);
}, ee = () => {
	if (typeof document > "u") return;
	let e;
	try {
		e = document.cookie.match(/__FIREBASE_DEFAULTS__=([^;]+)/);
	} catch {
		return;
	}
	let t = e && l(e[1]);
	return t && JSON.parse(t);
}, te = () => {
	try {
		return n() || d() || f() || ee();
	} catch (e) {
		console.info(`Unable to get __FIREBASE_DEFAULTS__ due to: ${e}`);
		return;
	}
}, ne = (e) => te()?.emulatorHosts?.[e], re = () => te()?.config, ie = (e) => te()?.[`_${e}`], ae = class {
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
function p() {
	return typeof navigator < "u" && typeof navigator.userAgent == "string" ? navigator.userAgent : "";
}
function oe() {
	return typeof window < "u" && !!(window.cordova || window.phonegap || window.PhoneGap) && /ios|iphone|ipod|ipad|android|blackberry|iemobile/i.test(p());
}
function se() {
	return typeof navigator < "u" && navigator.userAgent === "Cloudflare-Workers";
}
function ce() {
	let e = typeof chrome == "object" ? chrome.runtime : typeof browser == "object" ? browser.runtime : void 0;
	return typeof e == "object" && e.id !== void 0;
}
function le() {
	return typeof navigator == "object" && navigator.product === "ReactNative";
}
function ue() {
	let e = p();
	return e.indexOf("MSIE ") >= 0 || e.indexOf("Trident/") >= 0;
}
function de() {
	try {
		return typeof indexedDB == "object";
	} catch {
		return !1;
	}
}
function fe() {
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
var pe = "FirebaseError", me = class e extends Error {
	constructor(t, n, r) {
		super(n), this.code = t, this.customData = r, this.name = pe, Object.setPrototypeOf(this, e.prototype), Error.captureStackTrace && Error.captureStackTrace(this, he.prototype.create);
	}
}, he = class {
	constructor(e, t, n) {
		this.service = e, this.serviceName = t, this.errors = n;
	}
	create(e, ...t) {
		let n = t[0] || {}, r = `${this.service}/${e}`, i = this.errors[e], a = i ? ge(i, n) : "Error";
		return new me(r, `${this.serviceName}: ${a} (${r}).`, n);
	}
};
function ge(e, t) {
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
function _e(e) {
	for (let t in e) if (Object.prototype.hasOwnProperty.call(e, t)) return !1;
	return !0;
}
function ve(e, t) {
	if (e === t) return !0;
	let n = Object.keys(e), r = Object.keys(t);
	for (let i of n) {
		if (!r.includes(i)) return !1;
		let n = e[i], a = t[i];
		if (ye(n) && ye(a)) {
			if (!ve(n, a)) return !1;
		} else if (n !== a) return !1;
	}
	for (let e of r) if (!n.includes(e)) return !1;
	return !0;
}
function ye(e) {
	return typeof e == "object" && !!e;
}
function be(e) {
	let t = [];
	for (let [n, r] of Object.entries(e)) Array.isArray(r) ? r.forEach((e) => {
		t.push(encodeURIComponent(n) + "=" + encodeURIComponent(e));
	}) : t.push(encodeURIComponent(n) + "=" + encodeURIComponent(r));
	return t.length ? "&" + t.join("&") : "";
}
function xe(e) {
	let t = {};
	return e.replace(/^\?/, "").split("&").forEach((e) => {
		if (e) {
			let [n, r] = e.split("=");
			t[decodeURIComponent(n)] = decodeURIComponent(r);
		}
	}), t;
}
function Se(e) {
	let t = e.indexOf("?");
	if (!t) return "";
	let n = e.indexOf("#", t);
	return e.substring(t, n > 0 ? n : void 0);
}
function Ce(e, t) {
	let n = new we(e, t);
	return n.subscribe.bind(n);
}
var we = class {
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
		r = Te(e, [
			"next",
			"error",
			"complete"
		]) ? e : {
			next: e,
			error: t,
			complete: n
		}, r.next === void 0 && (r.next = Ee), r.error === void 0 && (r.error = Ee), r.complete === void 0 && (r.complete = Ee);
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
function Te(e, t) {
	if (typeof e != "object" || !e) return !1;
	for (let n of t) if (n in e && typeof e[n] == "function") return !0;
	return !1;
}
function Ee() {}
function m(e) {
	return e && e._delegate ? e._delegate : e;
}
function De(e) {
	try {
		return (e.startsWith("http://") || e.startsWith("https://") ? new URL(e).hostname : e).endsWith(".cloudworkstations.dev");
	} catch {
		return !1;
	}
}
async function Oe(e) {
	return (await fetch(e, { credentials: "include" })).ok;
}
// source/node_modules/@firebase/component/dist/esm/index.esm.js
var ke = class {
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
}, h = "[DEFAULT]", Ae = class {
	constructor(e, t) {
		this.name = e, this.container = t, this.component = null, this.instances = /* @__PURE__ */ new Map(), this.instancesDeferred = /* @__PURE__ */ new Map(), this.instancesOptions = /* @__PURE__ */ new Map(), this.onInitCallbacks = /* @__PURE__ */ new Map();
	}
	get(e) {
		let t = this.normalizeInstanceIdentifier(e);
		if (!this.instancesDeferred.has(t)) {
			let e = new ae();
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
			if (Me(e)) try {
				this.getOrInitializeService({ instanceIdentifier: h });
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
	clearInstance(e = h) {
		this.instancesDeferred.delete(e), this.instancesOptions.delete(e), this.instances.delete(e);
	}
	async delete() {
		let e = Array.from(this.instances.values());
		await Promise.all([...e.filter((e) => "INTERNAL" in e).map((e) => e.INTERNAL.delete()), ...e.filter((e) => "_delete" in e).map((e) => e._delete())]);
	}
	isComponentSet() {
		return this.component != null;
	}
	isInitialized(e = h) {
		return this.instances.has(e);
	}
	getOptions(e = h) {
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
			instanceIdentifier: je(e),
			options: t
		}), this.instances.set(e, n), this.instancesOptions.set(e, t), this.invokeOnInitCallbacks(n, e), this.component.onInstanceCreated)) try {
			this.component.onInstanceCreated(this.container, e, n);
		} catch {}
		return n || null;
	}
	normalizeInstanceIdentifier(e = h) {
		return this.component ? this.component.multipleInstances ? e : h : e;
	}
	shouldAutoInitialize() {
		return !!this.component && this.component.instantiationMode !== "EXPLICIT";
	}
};
function je(e) {
	return e === h ? void 0 : e;
}
function Me(e) {
	return e.instantiationMode === "EAGER";
}
var Ne = class {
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
		let t = new Ae(e, this);
		return this.providers.set(e, t), t;
	}
	getProviders() {
		return Array.from(this.providers.values());
	}
}, Pe = [], g;
(function(e) {
	e[e.DEBUG = 0] = "DEBUG", e[e.VERBOSE = 1] = "VERBOSE", e[e.INFO = 2] = "INFO", e[e.WARN = 3] = "WARN", e[e.ERROR = 4] = "ERROR", e[e.SILENT = 5] = "SILENT";
})(g ||= {});
var Fe = {
	debug: g.DEBUG,
	verbose: g.VERBOSE,
	info: g.INFO,
	warn: g.WARN,
	error: g.ERROR,
	silent: g.SILENT
}, Ie = g.INFO, Le = {
	[g.DEBUG]: "log",
	[g.VERBOSE]: "log",
	[g.INFO]: "info",
	[g.WARN]: "warn",
	[g.ERROR]: "error"
}, Re = (e, t, ...n) => {
	if (t < e.logLevel) return;
	let r = (/* @__PURE__ */ new Date()).toISOString(), i = Le[t];
	if (i) console[i](`[${r}]  ${e.name}:`, ...n);
	else throw Error(`Attempted to log a message with an invalid logType (value: ${t})`);
}, ze = class {
	constructor(e) {
		this.name = e, this._logLevel = Ie, this._logHandler = Re, this._userLogHandler = null, Pe.push(this);
	}
	get logLevel() {
		return this._logLevel;
	}
	set logLevel(e) {
		if (!(e in g)) throw TypeError(`Invalid value "${e}" assigned to \`logLevel\``);
		this._logLevel = e;
	}
	setLogLevel(e) {
		this._logLevel = typeof e == "string" ? Fe[e] : e;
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
		this._userLogHandler && this._userLogHandler(this, g.DEBUG, ...e), this._logHandler(this, g.DEBUG, ...e);
	}
	log(...e) {
		this._userLogHandler && this._userLogHandler(this, g.VERBOSE, ...e), this._logHandler(this, g.VERBOSE, ...e);
	}
	info(...e) {
		this._userLogHandler && this._userLogHandler(this, g.INFO, ...e), this._logHandler(this, g.INFO, ...e);
	}
	warn(...e) {
		this._userLogHandler && this._userLogHandler(this, g.WARN, ...e), this._logHandler(this, g.WARN, ...e);
	}
	error(...e) {
		this._userLogHandler && this._userLogHandler(this, g.ERROR, ...e), this._logHandler(this, g.ERROR, ...e);
	}
}, Be = (e, t) => t.some((t) => e instanceof t), Ve, He;
function Ue() {
	return Ve ||= [
		IDBDatabase,
		IDBObjectStore,
		IDBIndex,
		IDBCursor,
		IDBTransaction
	];
}
function We() {
	return He ||= [
		IDBCursor.prototype.advance,
		IDBCursor.prototype.continue,
		IDBCursor.prototype.continuePrimaryKey
	];
}
var Ge = /* @__PURE__ */ new WeakMap(), Ke = /* @__PURE__ */ new WeakMap(), qe = /* @__PURE__ */ new WeakMap(), Je = /* @__PURE__ */ new WeakMap(), Ye = /* @__PURE__ */ new WeakMap();
function Xe(e) {
	let t = new Promise((t, n) => {
		let r = () => {
			e.removeEventListener("success", i), e.removeEventListener("error", a);
		}, i = () => {
			t(_(e.result)), r();
		}, a = () => {
			n(e.error), r();
		};
		e.addEventListener("success", i), e.addEventListener("error", a);
	});
	return t.then((t) => {
		t instanceof IDBCursor && Ge.set(t, e);
	}).catch(() => {}), Ye.set(t, e), t;
}
function Ze(e) {
	if (Ke.has(e)) return;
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
	Ke.set(e, t);
}
var Qe = {
	get(e, t, n) {
		if (e instanceof IDBTransaction) {
			if (t === "done") return Ke.get(e);
			if (t === "objectStoreNames") return e.objectStoreNames || qe.get(e);
			if (t === "store") return n.objectStoreNames[1] ? void 0 : n.objectStore(n.objectStoreNames[0]);
		}
		return _(e[t]);
	},
	set(e, t, n) {
		return e[t] = n, !0;
	},
	has(e, t) {
		return e instanceof IDBTransaction && (t === "done" || t === "store") || t in e;
	}
};
function $e(e) {
	Qe = e(Qe);
}
function et(e) {
	return e === IDBDatabase.prototype.transaction && !("objectStoreNames" in IDBTransaction.prototype) ? function(t, ...n) {
		let r = e.call(nt(this), t, ...n);
		return qe.set(r, t.sort ? t.sort() : [t]), _(r);
	} : We().includes(e) ? function(...t) {
		return e.apply(nt(this), t), _(Ge.get(this));
	} : function(...t) {
		return _(e.apply(nt(this), t));
	};
}
function tt(e) {
	return typeof e == "function" ? et(e) : (e instanceof IDBTransaction && Ze(e), Be(e, Ue()) ? new Proxy(e, Qe) : e);
}
function _(e) {
	if (e instanceof IDBRequest) return Xe(e);
	if (Je.has(e)) return Je.get(e);
	let t = tt(e);
	return t !== e && (Je.set(e, t), Ye.set(t, e)), t;
}
var nt = (e) => Ye.get(e);
// source/node_modules/idb/build/index.js
function rt(e, t, { blocked: n, upgrade: r, blocking: i, terminated: a } = {}) {
	let o = indexedDB.open(e, t), s = _(o);
	return r && o.addEventListener("upgradeneeded", (e) => {
		r(_(o.result), e.oldVersion, e.newVersion, _(o.transaction), e);
	}), n && o.addEventListener("blocked", (e) => n(e.oldVersion, e.newVersion, e)), s.then((e) => {
		a && e.addEventListener("close", () => a()), i && e.addEventListener("versionchange", (e) => i(e.oldVersion, e.newVersion, e));
	}).catch(() => {}), s;
}
var it = [
	"get",
	"getKey",
	"getAll",
	"getAllKeys",
	"count"
], at = [
	"put",
	"add",
	"delete",
	"clear"
], ot = /* @__PURE__ */ new Map();
function st(e, t) {
	if (!(e instanceof IDBDatabase && !(t in e) && typeof t == "string")) return;
	if (ot.get(t)) return ot.get(t);
	let n = t.replace(/FromIndex$/, ""), r = t !== n, i = at.includes(n);
	if (!(n in (r ? IDBIndex : IDBObjectStore).prototype) || !(i || it.includes(n))) return;
	let a = async function(e, ...t) {
		let a = this.transaction(e, i ? "readwrite" : "readonly"), o = a.store;
		return r && (o = o.index(t.shift())), (await Promise.all([o[n](...t), i && a.done]))[0];
	};
	return ot.set(t, a), a;
}
$e((e) => ({
	...e,
	get: (t, n, r) => st(t, n) || e.get(t, n, r),
	has: (t, n) => !!st(t, n) || e.has(t, n)
}));
// source/node_modules/@firebase/app/dist/esm/index.esm.js
var ct = class {
	constructor(e) {
		this.container = e;
	}
	getPlatformInfoString() {
		return this.container.getProviders().map((e) => {
			if (lt(e)) {
				let t = e.getImmediate();
				return `${t.library}/${t.version}`;
			}
			return null;
		}).filter((e) => e).join(" ");
	}
};
function lt(e) {
	return e.getComponent()?.type === "VERSION";
}
var ut = "@firebase/app", dt = "0.16.5", v = new ze("@firebase/app"), ft = "@firebase/app-compat", pt = "@firebase/analytics-compat", mt = "@firebase/analytics", ht = "@firebase/app-check-compat", gt = "@firebase/app-check", _t = "@firebase/auth", vt = "@firebase/auth-compat", yt = "@firebase/crashlytics", bt = "@firebase/database", xt = "@firebase/data-connect", St = "@firebase/database-compat", Ct = "@firebase/functions", wt = "@firebase/functions-compat", Tt = "@firebase/installations", Et = "@firebase/installations-compat", Dt = "@firebase/messaging", Ot = "@firebase/messaging-compat", kt = "@firebase/performance", At = "@firebase/performance-compat", jt = "@firebase/remote-config", Mt = "@firebase/remote-config-compat", Nt = "@firebase/storage", Pt = "@firebase/storage-compat", Ft = "@firebase/firestore", It = "@firebase/ai", Lt = "@firebase/firestore-compat", Rt = "firebase", zt = "13.2.0", Bt = "[DEFAULT]", Vt = {
	[ut]: "fire-core",
	[ft]: "fire-core-compat",
	[mt]: "fire-analytics",
	[pt]: "fire-analytics-compat",
	[gt]: "fire-app-check",
	[ht]: "fire-app-check-compat",
	[_t]: "fire-auth",
	[vt]: "fire-auth-compat",
	[yt]: "fire-cls",
	[bt]: "fire-rtdb",
	[xt]: "fire-data-connect",
	[St]: "fire-rtdb-compat",
	[Ct]: "fire-fn",
	[wt]: "fire-fn-compat",
	[Tt]: "fire-iid",
	[Et]: "fire-iid-compat",
	[Dt]: "fire-fcm",
	[Ot]: "fire-fcm-compat",
	[kt]: "fire-perf",
	[At]: "fire-perf-compat",
	[jt]: "fire-rc",
	[Mt]: "fire-rc-compat",
	[Nt]: "fire-gcs",
	[Pt]: "fire-gcs-compat",
	[Ft]: "fire-fst",
	[Lt]: "fire-fst-compat",
	[It]: "fire-vertex",
	"fire-js": "fire-js",
	[Rt]: "fire-js-all"
}, Ht = /* @__PURE__ */ new Map(), Ut = /* @__PURE__ */ new Map(), Wt = /* @__PURE__ */ new Map();
function Gt(e, t) {
	try {
		e.container.addComponent(t);
	} catch (n) {
		v.debug(`Component ${t.name} failed to register with FirebaseApp ${e.name}`, n);
	}
}
function Kt(e) {
	let t = e.name;
	if (Wt.has(t)) return v.debug(`There were multiple attempts to register component ${t}.`), !1;
	Wt.set(t, e);
	for (let t of Ht.values()) Gt(t, e);
	for (let t of Ut.values()) Gt(t, e);
	return !0;
}
function qt(e, t) {
	let n = e.container.getProvider("heartbeat").getImmediate({ optional: !0 });
	return n && n.triggerHeartbeat(), e.container.getProvider(t);
}
function y(e) {
	return e != null && e.settings !== void 0;
}
var b = new he("app", "Firebase", {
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
}), Jt = class {
	constructor(e, t, n) {
		this._isDeleted = !1, this._options = { ...e }, this._config = { ...t }, this._name = t.name, this._automaticDataCollectionEnabled = t.automaticDataCollectionEnabled, this._container = n, this.container.addComponent(new ke("app", () => this, "PUBLIC"));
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
		if (this.isDeleted) throw b.create("app-deleted", { appName: this._name });
	}
}, Yt = zt;
function Xt(e, t = {}) {
	let n = e;
	typeof t != "object" && (t = { name: t });
	let r = {
		name: Bt,
		automaticDataCollectionEnabled: !0,
		...t
	}, i = r.name;
	if (typeof i != "string" || !i) throw b.create("bad-app-name", { appName: String(i) });
	if (n ||= re(), !n) throw b.create("no-options");
	let a = Ht.get(i);
	if (a) {
		if (!ve(n, a.options)) throw b.create("duplicate-app", {
			appName: i,
			mismatchedParam: "options",
			oldValue: JSON.stringify(a.options),
			newValue: JSON.stringify(n)
		});
		if (ve(r, a.config)) return a;
		throw b.create("duplicate-app", {
			appName: i,
			mismatchedParam: "config",
			oldValue: JSON.stringify(a.config),
			newValue: JSON.stringify(r)
		});
	}
	let o = new Ne(i);
	for (let e of Wt.values()) o.addComponent(e);
	let s = new Jt(n, r, o);
	return Ht.set(i, s), s;
}
function Zt(e = Bt) {
	let t = Ht.get(e);
	if (!t && e === "[DEFAULT]" && re()) return Xt();
	if (!t) throw b.create("no-app", { appName: e });
	return t;
}
function Qt(e, t, n) {
	let r = Vt[e] ?? e;
	n && (r += `-${n}`);
	let i = r.match(/\s|\//), a = t.match(/\s|\//);
	if (i || a) {
		let e = [`Unable to register library "${r}" with version "${t}":`];
		i && e.push(`library name "${r}" contains illegal characters (whitespace or "/")`), i && a && e.push("and"), a && e.push(`version name "${t}" contains illegal characters (whitespace or "/")`), v.warn(e.join(" "));
	} else Kt(new ke(`${r}-version`, () => ({
		library: r,
		version: t
	}), "VERSION"));
}
var $t = "firebase-heartbeat-database", en = 1, tn = "firebase-heartbeat-store", nn = null;
function rn() {
	return nn ||= rt($t, en, { upgrade: (e, t) => {
		if (t === 0) try {
			e.createObjectStore(tn);
		} catch (e) {
			console.warn(e);
		}
	} }).catch((e) => {
		throw b.create("idb-open", { originalErrorMessage: e.message });
	}), nn;
}
async function an(e) {
	try {
		let t = (await rn()).transaction(tn), n = await t.objectStore(tn).get(sn(e));
		return await t.done, n;
	} catch (e) {
		if (e instanceof me) v.warn(e.message);
		else {
			let t = b.create("idb-get", { originalErrorMessage: e?.message });
			v.warn(t.message);
		}
	}
}
async function on(e, t) {
	try {
		let n = (await rn()).transaction(tn, "readwrite");
		await n.objectStore(tn).put(t, sn(e)), await n.done;
	} catch (e) {
		if (e instanceof me) v.warn(e.message);
		else {
			let t = b.create("idb-set", { originalErrorMessage: e?.message });
			v.warn(t.message);
		}
	}
}
function sn(e) {
	return `${e.name}!${e.options.appId}`;
}
var cn = 1024, ln = 30, un = class {
	constructor(e) {
		this.container = e, this._heartbeatsCache = null;
		let t = this.container.getProvider("app").getImmediate();
		this._storage = new pn(t), this._heartbeatsCachePromise = this._storage.read().then((e) => (this._heartbeatsCache = e, e));
	}
	async triggerHeartbeat() {
		try {
			let e = this.container.getProvider("platform-logger").getImmediate().getPlatformInfoString(), t = dn();
			if (this._heartbeatsCache?.heartbeats == null && (this._heartbeatsCache = await this._heartbeatsCachePromise, this._heartbeatsCache?.heartbeats == null) || this._heartbeatsCache.lastSentHeartbeatDate === t || this._heartbeatsCache.heartbeats.some((e) => e.date === t)) return;
			if (this._heartbeatsCache.heartbeats.push({
				date: t,
				agent: e
			}), this._heartbeatsCache.heartbeats.length > ln) {
				let e = hn(this._heartbeatsCache.heartbeats);
				this._heartbeatsCache.heartbeats.splice(e, 1);
			}
			return this._storage.overwrite(this._heartbeatsCache);
		} catch (e) {
			v.warn(e);
		}
	}
	async getHeartbeatsHeader() {
		try {
			if (this._heartbeatsCache === null && await this._heartbeatsCachePromise, this._heartbeatsCache?.heartbeats == null || this._heartbeatsCache.heartbeats.length === 0) return "";
			let e = dn(), { heartbeatsToSend: t, unsentEntries: n } = fn(this._heartbeatsCache.heartbeats), r = c(JSON.stringify({
				version: 2,
				heartbeats: t
			}));
			return this._heartbeatsCache.lastSentHeartbeatDate = e, n.length > 0 ? (this._heartbeatsCache.heartbeats = n, await this._storage.overwrite(this._heartbeatsCache)) : (this._heartbeatsCache.heartbeats = [], this._storage.overwrite(this._heartbeatsCache)), r;
		} catch (e) {
			return v.warn(e), "";
		}
	}
};
function dn() {
	return (/* @__PURE__ */ new Date()).toISOString().substring(0, 10);
}
function fn(e, t = cn) {
	let n = [], r = e.slice();
	for (let i of e) {
		let e = n.find((e) => e.agent === i.agent);
		if (!e) {
			if (n.push({
				agent: i.agent,
				dates: [i.date]
			}), mn(n) > t) {
				n.pop();
				break;
			}
		} else if (e.dates.push(i.date), mn(n) > t) {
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
var pn = class {
	constructor(e) {
		this.app = e, this._canUseIndexedDBPromise = this.runIndexedDBEnvironmentCheck();
	}
	async runIndexedDBEnvironmentCheck() {
		return de() ? fe().then(() => !0).catch(() => !1) : !1;
	}
	async read() {
		if (await this._canUseIndexedDBPromise) {
			let e = await an(this.app);
			return e?.heartbeats ? e : { heartbeats: [] };
		}
		return { heartbeats: [] };
	}
	async overwrite(e) {
		if (await this._canUseIndexedDBPromise) {
			let t = await this.read();
			return on(this.app, {
				lastSentHeartbeatDate: e.lastSentHeartbeatDate ?? t.lastSentHeartbeatDate,
				heartbeats: e.heartbeats
			});
		}
	}
	async add(e) {
		if (await this._canUseIndexedDBPromise) {
			let t = await this.read();
			return on(this.app, {
				lastSentHeartbeatDate: e.lastSentHeartbeatDate ?? t.lastSentHeartbeatDate,
				heartbeats: [...t.heartbeats, ...e.heartbeats]
			});
		}
	}
};
function mn(e) {
	return c(JSON.stringify({
		version: 2,
		heartbeats: e
	})).length;
}
function hn(e) {
	if (e.length === 0) return -1;
	let t = 0, n = e[0].date;
	for (let r = 1; r < e.length; r++) e[r].date < n && (n = e[r].date, t = r);
	return t;
}
function gn(e) {
	Kt(new ke("platform-logger", (e) => new ct(e), "PRIVATE")), Kt(new ke("heartbeat", (e) => new un(e), "PRIVATE")), Qt(ut, dt, e), Qt(ut, dt, "esm2020"), Qt("fire-js", "");
}
// source/node_modules/firebase/app/dist/esm/index.esm.js
gn(""), Qt("firebase", "13.2.0", "app");
// source/node_modules/@firebase/auth/dist/esm/index-Bz2J43nW.js
function _n() {
	return { "dependent-sdk-initialized-before-auth": "Another Firebase SDK was initialized and is trying to use Auth before Auth is initialized. Please be sure to call `initializeAuth` or `getAuth` before starting any other Firebase SDK." };
}
var vn = _n, yn = new he("auth", "Firebase", _n()), bn = new ze("@firebase/auth");
function xn(e, ...t) {
	bn.logLevel <= g.WARN && bn.warn(`Auth (${Yt}): ${e}`, ...t);
}
function Sn(e, ...t) {
	bn.logLevel <= g.ERROR && bn.error(`Auth (${Yt}): ${e}`, ...t);
}
function x(e, ...t) {
	throw wn(e, ...t);
}
function S(e, ...t) {
	return wn(e, ...t);
}
function Cn(e, t, n) {
	return new he("auth", "Firebase", {
		...vn(),
		[t]: n
	}).create(t, { appName: e.name });
}
function C(e) {
	return Cn(e, "operation-not-supported-in-this-environment", "Operations that alter the current user are not supported in conjunction with FirebaseServerApp");
}
function wn(e, ...t) {
	if (typeof e != "string") {
		let n = t[0], r = [...t.slice(1)];
		return r[0] && (r[0].appName = e.name), e._errorFactory.create(n, ...r);
	}
	return yn.create(e, ...t);
}
function w(e, t, ...n) {
	if (!e) throw wn(t, ...n);
}
function T(e) {
	let t = "INTERNAL ASSERTION FAILED: " + e;
	throw Sn(t), Error(t);
}
function E(e, t) {
	e || T(t);
}
function Tn() {
	return typeof self < "u" && self.location?.href || "";
}
function En() {
	return Dn() === "http:" || Dn() === "https:";
}
function Dn() {
	return typeof self < "u" && self.location?.protocol || null;
}
function On() {
	return typeof navigator < "u" && navigator && "onLine" in navigator && typeof navigator.onLine == "boolean" && (En() || ce() || "connection" in navigator) ? navigator.onLine : !0;
}
function kn() {
	if (typeof navigator > "u") return null;
	let e = navigator;
	return e.languages && e.languages[0] || e.language || null;
}
var An = class {
	constructor(e, t) {
		this.shortDelay = e, this.longDelay = t, E(t > e, "Short delay should be less than long delay!"), this.isMobile = oe() || le();
	}
	get() {
		return On() ? this.isMobile ? this.longDelay : this.shortDelay : Math.min(5e3, this.shortDelay);
	}
};
function jn(e, t) {
	E(e.emulator, "Emulator should always be set here");
	let { url: n } = e.emulator;
	return t ? `${n}${t.startsWith("/") ? t.slice(1) : t}` : n;
}
var Mn = class {
	static initialize(e, t, n) {
		this.fetchImpl = e, t && (this.headersImpl = t), n && (this.responseImpl = n);
	}
	static fetch() {
		if (this.fetchImpl) return this.fetchImpl;
		if (typeof self < "u" && "fetch" in self) return self.fetch;
		if (typeof globalThis < "u" && globalThis.fetch) return globalThis.fetch;
		if (typeof fetch < "u") return fetch;
		T("Could not find fetch implementation, make sure you call FetchProvider.initialize() with an appropriate polyfill");
	}
	static headers() {
		if (this.headersImpl) return this.headersImpl;
		if (typeof self < "u" && "Headers" in self) return self.Headers;
		if (typeof globalThis < "u" && globalThis.Headers) return globalThis.Headers;
		if (typeof Headers < "u") return Headers;
		T("Could not find Headers implementation, make sure you call FetchProvider.initialize() with an appropriate polyfill");
	}
	static response() {
		if (this.responseImpl) return this.responseImpl;
		if (typeof self < "u" && "Response" in self) return self.Response;
		if (typeof globalThis < "u" && globalThis.Response) return globalThis.Response;
		if (typeof Response < "u") return Response;
		T("Could not find Response implementation, make sure you call FetchProvider.initialize() with an appropriate polyfill");
	}
}, Nn = {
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
}, Pn = [
	"/v1/accounts:signInWithCustomToken",
	"/v1/accounts:signInWithEmailLink",
	"/v1/accounts:signInWithIdp",
	"/v1/accounts:signInWithPassword",
	"/v1/accounts:signInWithPhoneNumber",
	"/v1/token"
], Fn = new An(3e4, 6e4);
function D(e, t) {
	return e.tenantId && !t.tenantId ? {
		...t,
		tenantId: e.tenantId
	} : t;
}
async function O(e, t, n, r, i = {}) {
	return In(e, i, async () => {
		let i = {}, a = {};
		r && (t === "GET" ? a = r : i = { body: JSON.stringify(r) });
		let o = be({
			...a,
			key: e.config.apiKey
		}).slice(1), s = await e._getAdditionalHeaders();
		s["Content-Type"] = "application/json", e.languageCode && (s["X-Firebase-Locale"] = e.languageCode);
		let c = {
			method: t,
			headers: s,
			...i
		};
		return se() || (c.referrerPolicy = "strict-origin-when-cross-origin"), e.emulatorConfig && De(e.emulatorConfig.host) && (c.credentials = "include"), Mn.fetch()(await Rn(e, e.config.apiHost, n, o), c);
	});
}
async function In(e, t, n) {
	e._canInitEmulator = !1;
	let r = {
		...Nn,
		...t
	};
	try {
		let t = new Bn(e), i = await Promise.race([n(), t.promise]);
		t.clearNetworkTimeout();
		let a = await i.json();
		if ("needConfirmation" in a) throw Vn(e, "account-exists-with-different-credential", a);
		if (i.ok && !("errorMessage" in a)) return a;
		{
			let [t, n] = (i.ok ? a.errorMessage : a.error.message).split(" : ");
			if (t === "FEDERATED_USER_ID_ALREADY_LINKED") throw Vn(e, "credential-already-in-use", a);
			if (t === "EMAIL_EXISTS") throw Vn(e, "email-already-in-use", a);
			if (t === "USER_DISABLED") throw Vn(e, "user-disabled", a);
			let o = r[t] || t.toLowerCase().replace(/[_\s]+/g, "-");
			if (n) throw Cn(e, o, n);
			x(e, o);
		}
	} catch (t) {
		if (t instanceof me) throw t;
		x(e, "network-request-failed", { message: String(t) });
	}
}
async function Ln(e, t, n, r, i = {}) {
	let a = await O(e, t, n, r, i);
	return "mfaPendingCredential" in a && x(e, "multi-factor-auth-required", { _serverResponse: a }), a;
}
async function Rn(e, t, n, r) {
	let i = `${t}${n}?${r}`, a = e, o = a.config.emulator ? jn(e.config, i) : `${e.config.apiScheme}://${i}`;
	return Pn.includes(n) && (await a._persistenceManagerAvailable, a._getPersistenceType() === "COOKIE") ? a._getPersistence()._getFinalTarget(o).toString() : o;
}
function zn(e) {
	switch (e) {
		case "ENFORCE": return "ENFORCE";
		case "AUDIT": return "AUDIT";
		case "OFF": return "OFF";
		default: return "ENFORCEMENT_STATE_UNSPECIFIED";
	}
}
var Bn = class {
	clearNetworkTimeout() {
		clearTimeout(this.timer);
	}
	constructor(e) {
		this.auth = e, this.timer = null, this.promise = new Promise((e, t) => {
			this.timer = setTimeout(() => t(S(this.auth, "network-request-failed")), Fn.get());
		});
	}
};
function Vn(e, t, n) {
	let r = { appName: e.name };
	n.email && (r.email = n.email), n.phoneNumber && (r.phoneNumber = n.phoneNumber);
	let i = S(e, t, r);
	return i.customData._tokenResponse = n, i;
}
function Hn(e) {
	return e !== void 0 && e.enterprise !== void 0;
}
var Un = class {
	constructor(e) {
		if (this.siteKey = "", this.recaptchaEnforcementState = [], e.recaptchaKey === void 0) throw Error("recaptchaKey undefined");
		this.siteKey = e.recaptchaKey.split("/")[3], this.recaptchaEnforcementState = e.recaptchaEnforcementState;
	}
	getProviderEnforcementState(e) {
		if (!this.recaptchaEnforcementState || this.recaptchaEnforcementState.length === 0) return null;
		for (let t of this.recaptchaEnforcementState) if (t.provider && t.provider === e) return zn(t.enforcementState);
		return null;
	}
	isProviderEnabled(e) {
		return this.getProviderEnforcementState(e) === "ENFORCE" || this.getProviderEnforcementState(e) === "AUDIT";
	}
	isAnyProviderEnabled() {
		return this.isProviderEnabled("EMAIL_PASSWORD_PROVIDER") || this.isProviderEnabled("PHONE_PROVIDER");
	}
};
async function Wn(e, t) {
	return O(e, "GET", "/v2/recaptchaConfig", D(e, t));
}
async function Gn(e, t) {
	return O(e, "POST", "/v1/accounts:delete", t);
}
async function Kn(e, t) {
	return O(e, "POST", "/v1/accounts:lookup", t);
}
function qn(e) {
	if (e) try {
		let t = new Date(Number(e));
		if (!isNaN(t.getTime())) return t.toUTCString();
	} catch {}
}
async function Jn(e, t = !1) {
	let n = m(e), r = await n.getIdToken(t), i = Xn(r);
	w(i && i.exp && i.auth_time && i.iat, n.auth, "internal-error");
	let a = typeof i.firebase == "object" ? i.firebase : void 0, o = a?.sign_in_provider;
	return {
		claims: i,
		token: r,
		authTime: qn(Yn(i.auth_time)),
		issuedAtTime: qn(Yn(i.iat)),
		expirationTime: qn(Yn(i.exp)),
		signInProvider: o || null,
		signInSecondFactor: a?.sign_in_second_factor || null
	};
}
function Yn(e) {
	return Number(e) * 1e3;
}
function Xn(e) {
	let [t, n, r] = e.split(".");
	if (t === void 0 || n === void 0 || r === void 0) return Sn("JWT malformed, contained fewer than 3 sections"), null;
	try {
		let e = l(n);
		return e ? JSON.parse(e) : (Sn("Failed to decode base64 JWT payload"), null);
	} catch (e) {
		return Sn("Caught error parsing JWT payload as JSON", e?.toString()), null;
	}
}
function Zn(e) {
	let t = Xn(e);
	return w(t, "internal-error"), w(t.exp !== void 0, "internal-error"), w(t.iat !== void 0, "internal-error"), Number(t.exp) - Number(t.iat);
}
async function Qn(e, t, n = !1) {
	if (n) return t;
	try {
		return await t;
	} catch (t) {
		throw $n(t) && e.auth.currentUser === e && await e.auth.signOut(), t;
	}
}
function $n(e) {
	return e instanceof me ? e.code === "auth/user-disabled" || e.code === "auth/user-token-expired" : !1;
}
var er = class {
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
}, tr = class {
	constructor(e, t) {
		this.createdAt = e, this.lastLoginAt = t, this._initializeTime();
	}
	_initializeTime() {
		this.lastSignInTime = qn(this.lastLoginAt), this.creationTime = qn(this.createdAt);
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
async function nr(e) {
	let t = e.auth, n = await Qn(e, Kn(t, { idToken: await e.getIdToken() }));
	w(n?.users.length, t, "internal-error");
	let r = n.users[0];
	e._notifyReloadListener(r);
	let i = r.providerUserInfo?.length ? ar(r.providerUserInfo) : [], a = ir(e.providerData, i), o = e.isAnonymous, s = !(e.email && r.passwordHash) && !a?.length, c = o ? s : !1, l = {
		uid: r.localId,
		displayName: r.displayName || null,
		photoURL: r.photoUrl || null,
		email: r.email || null,
		emailVerified: r.emailVerified || !1,
		phoneNumber: r.phoneNumber || null,
		tenantId: r.tenantId || null,
		providerData: a,
		metadata: new tr(r.createdAt, r.lastLoginAt),
		isAnonymous: c
	};
	Object.assign(e, l);
}
async function rr(e) {
	let t = m(e);
	await nr(t), await t.auth._persistUserIfCurrent(t), t.auth._notifyListenersIfCurrent(t);
}
function ir(e, t) {
	return [...e.filter((e) => !t.some((t) => t.providerId === e.providerId)), ...t];
}
function ar(e) {
	return e.map(({ providerId: e, ...t }) => ({
		providerId: e,
		uid: t.rawId || "",
		displayName: t.displayName || null,
		email: t.email || null,
		phoneNumber: t.phoneNumber || null,
		photoURL: t.photoUrl || null
	}));
}
async function or(e, t) {
	let n = await In(e, {}, async () => {
		let n = be({
			grant_type: "refresh_token",
			refresh_token: t
		}).slice(1), { tokenApiHost: r, apiKey: i } = e.config, a = await Rn(e, r, "/v1/token", `key=${i}`), o = await e._getAdditionalHeaders();
		o["Content-Type"] = "application/x-www-form-urlencoded";
		let s = {
			method: "POST",
			headers: o,
			body: n
		};
		return e.emulatorConfig && De(e.emulatorConfig.host) && (s.credentials = "include"), Mn.fetch()(a, s);
	});
	return {
		accessToken: n.access_token,
		expiresIn: n.expires_in,
		refreshToken: n.refresh_token
	};
}
async function sr(e, t) {
	return O(e, "POST", "/v2/accounts:revokeToken", D(e, t));
}
var cr = class e {
	constructor() {
		this.refreshToken = null, this.accessToken = null, this.expirationTime = null;
	}
	get isExpired() {
		return !this.expirationTime || Date.now() > this.expirationTime - 3e5;
	}
	updateFromServerResponse(e) {
		w(e.idToken, "internal-error"), w(e.idToken !== void 0, "internal-error"), w(e.refreshToken !== void 0, "internal-error");
		let t = "expiresIn" in e && e.expiresIn !== void 0 ? Number(e.expiresIn) : Zn(e.idToken);
		this.updateTokensAndExpiration(e.idToken, e.refreshToken, t);
	}
	updateFromIdToken(e) {
		w(e.length !== 0, "internal-error");
		let t = Zn(e);
		this.updateTokensAndExpiration(e, null, t);
	}
	async getToken(e, t = !1) {
		return !t && this.accessToken && !this.isExpired ? this.accessToken : (w(this.refreshToken, e, "user-token-expired"), this.refreshToken ? (await this.refresh(e, this.refreshToken), this.accessToken) : null);
	}
	clearRefreshToken() {
		this.refreshToken = null;
	}
	async refresh(e, t) {
		let { accessToken: n, refreshToken: r, expiresIn: i } = await or(e, t);
		this.updateTokensAndExpiration(n, r, Number(i));
	}
	updateTokensAndExpiration(e, t, n) {
		this.refreshToken = t || null, this.accessToken = e || null, this.expirationTime = Date.now() + n * 1e3;
	}
	static fromJSON(t, n) {
		let { refreshToken: r, accessToken: i, expirationTime: a } = n, o = new e();
		return r && (w(typeof r == "string", "internal-error", { appName: t }), o.refreshToken = r), i && (w(typeof i == "string", "internal-error", { appName: t }), o.accessToken = i), a && (w(typeof a == "number", "internal-error", { appName: t }), o.expirationTime = a), o;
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
		return T("not implemented");
	}
};
function k(e, t) {
	w(typeof e == "string" || e === void 0, "internal-error", { appName: t });
}
var lr = class e {
	constructor({ uid: e, auth: t, stsTokenManager: n, ...r }) {
		this.providerId = "firebase", this.proactiveRefresh = new er(this), this.reloadUserInfo = null, this.reloadListener = null, this.uid = e, this.auth = t, this.stsTokenManager = n, this.accessToken = n.accessToken, this.displayName = r.displayName || null, this.email = r.email || null, this.emailVerified = r.emailVerified || !1, this.phoneNumber = r.phoneNumber || null, this.photoURL = r.photoURL || null, this.isAnonymous = r.isAnonymous || !1, this.tenantId = r.tenantId || null, this.providerData = r.providerData ? [...r.providerData] : [], this.metadata = new tr(r.createdAt || void 0, r.lastLoginAt || void 0);
	}
	async getIdToken(e) {
		let t = await Qn(this, this.stsTokenManager.getToken(this.auth, e));
		return w(t, this.auth, "internal-error"), this.accessToken !== t && (this.accessToken = t, await this.auth._persistUserIfCurrent(this), this.auth._notifyListenersIfCurrent(this)), t;
	}
	getIdTokenResult(e) {
		return Jn(this, e);
	}
	reload() {
		return rr(this);
	}
	_assign(e) {
		this !== e && (w(this.uid === e.uid, this.auth, "internal-error"), this.displayName = e.displayName, this.photoURL = e.photoURL, this.email = e.email, this.emailVerified = e.emailVerified, this.phoneNumber = e.phoneNumber, this.isAnonymous = e.isAnonymous, this.tenantId = e.tenantId, this.providerData = e.providerData.map((e) => ({ ...e })), this.metadata._copy(e.metadata), this.stsTokenManager._assign(e.stsTokenManager));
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
		w(!this.reloadListener, this.auth, "internal-error"), this.reloadListener = e, this.reloadUserInfo &&= (this._notifyReloadListener(this.reloadUserInfo), null);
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
		e.idToken && e.idToken !== this.stsTokenManager.accessToken && (this.stsTokenManager.updateFromServerResponse(e), n = !0), t && await nr(this), await this.auth._persistUserIfCurrent(this), n && this.auth._notifyListenersIfCurrent(this);
	}
	async delete() {
		if (y(this.auth.app)) return Promise.reject(C(this.auth));
		let e = await this.getIdToken();
		return await Qn(this, Gn(this.auth, { idToken: e })), this.stsTokenManager.clearRefreshToken(), this.auth.signOut();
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
		let r = n.displayName ?? void 0, i = n.email ?? void 0, a = n.phoneNumber ?? void 0, o = n.photoURL ?? void 0, s = n.tenantId ?? void 0, c = n._redirectEventId ?? void 0, l = n.createdAt ?? void 0, u = n.lastLoginAt ?? void 0, { uid: d, emailVerified: f, isAnonymous: ee, providerData: te, stsTokenManager: ne } = n;
		w(d && ne, t, "internal-error");
		let re = cr.fromJSON(this.name, ne);
		w(typeof d == "string", t, "internal-error"), k(r, t.name), k(i, t.name), w(typeof f == "boolean", t, "internal-error"), w(typeof ee == "boolean", t, "internal-error"), k(a, t.name), k(o, t.name), k(s, t.name), k(c, t.name), k(l, t.name), k(u, t.name);
		let ie = new e({
			uid: d,
			auth: t,
			email: i,
			emailVerified: f,
			displayName: r,
			isAnonymous: ee,
			photoURL: o,
			phoneNumber: a,
			tenantId: s,
			stsTokenManager: re,
			createdAt: l,
			lastLoginAt: u
		});
		return te && Array.isArray(te) && (ie.providerData = te.map((e) => ({ ...e }))), c && (ie._redirectEventId = c), ie;
	}
	static async _fromIdTokenResponse(t, n, r = !1) {
		let i = new cr();
		i.updateFromServerResponse(n);
		let a = new e({
			uid: n.localId,
			auth: t,
			stsTokenManager: i,
			isAnonymous: r
		});
		return await nr(a), a;
	}
	static async _fromGetAccountInfoResponse(t, n, r) {
		let i = n.users[0];
		w(i.localId !== void 0, "internal-error");
		let a = i.providerUserInfo === void 0 ? [] : ar(i.providerUserInfo), o = !(i.email && i.passwordHash) && !a?.length, s = new cr();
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
			metadata: new tr(i.createdAt, i.lastLoginAt),
			isAnonymous: !(i.email && i.passwordHash) && !a?.length
		};
		return Object.assign(c, l), c;
	}
}, ur = /* @__PURE__ */ new Map();
function A(e) {
	E(e instanceof Function, "Expected a class definition");
	let t = ur.get(e);
	return t ? (E(t instanceof e, "Instance stored in cache mismatched with class"), t) : (t = new e(), ur.set(e, t), t);
}
var dr = class {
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
dr.type = "NONE";
var fr = dr;
function pr(e, t, n) {
	return `firebase:${e}:${t}:${n}`;
}
var mr = class e {
	constructor(e, t, n) {
		this.persistence = e, this.auth = t, this.userKey = n;
		let { config: r, name: i } = this.auth;
		this.fullUserKey = pr(this.userKey, r.apiKey, i), this.fullPersistenceKey = pr("persistence", r.apiKey, i), this.boundEventHandler = t._onStorageEvent.bind(t);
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
			let t = await Kn(this.auth, { idToken: e }).catch(() => void 0);
			return t ? lr._fromGetAccountInfoResponse(this.auth, t, e) : null;
		}
		return lr._fromJSON(this.auth, e);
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
		if (!n.length) return new e(A(fr), t, r);
		let i = (await Promise.all(n.map(async (e) => {
			try {
				if (await e._isAvailable()) return e;
			} catch {
				return;
			}
		}))).filter((e) => e), a = i[0] || A(fr), o = pr(r, t.config.apiKey, t.name), s = null;
		for (let e of n) try {
			let n = await e._get(o);
			if (n) {
				let r;
				if (typeof n == "string") {
					let e = await Kn(t, { idToken: n }).catch(() => void 0);
					if (!e) break;
					r = await lr._fromGetAccountInfoResponse(t, e, n);
				} else r = lr._fromJSON(t, n);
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
function hr(e) {
	let t = e.toLowerCase();
	if (t.includes("opera/") || t.includes("opr/") || t.includes("opios/")) return "Opera";
	if (yr(t)) return "IEMobile";
	if (t.includes("msie") || t.includes("trident/")) return "IE";
	if (t.includes("edge/")) return "Edge";
	if (gr(t)) return "Firefox";
	if (t.includes("silk/")) return "Silk";
	if (xr(t)) return "Blackberry";
	if (Sr(t)) return "Webos";
	if (_r(t)) return "Safari";
	if ((t.includes("chrome/") || vr(t)) && !t.includes("edge/")) return "Chrome";
	if (br(t)) return "Android";
	{
		let t = e.match(/([a-zA-Z\d\.]+)\/[a-zA-Z\d\.]*$/);
		if (t?.length === 2) return t[1];
	}
	return "Other";
}
function gr(e = p()) {
	return /firefox\//i.test(e);
}
function _r(e = p()) {
	let t = e.toLowerCase();
	return t.includes("safari/") && !t.includes("chrome/") && !t.includes("crios/") && !t.includes("android");
}
function vr(e = p()) {
	return /crios\//i.test(e);
}
function yr(e = p()) {
	return /iemobile/i.test(e);
}
function br(e = p()) {
	return /android/i.test(e);
}
function xr(e = p()) {
	return /blackberry/i.test(e);
}
function Sr(e = p()) {
	return /webos/i.test(e);
}
function Cr(e = p()) {
	return /iphone|ipad|ipod/i.test(e) || /macintosh/i.test(e) && /mobile/i.test(e);
}
function wr(e = p()) {
	return Cr(e) && !!window.navigator?.standalone;
}
function Tr() {
	return ue() && document.documentMode === 10;
}
function Er(e = p()) {
	return Cr(e) || br(e) || Sr(e) || xr(e) || /windows phone/i.test(e) || yr(e);
}
function Dr(e, t = []) {
	let n;
	switch (e) {
		case "Browser":
			n = hr(p());
			break;
		case "Worker":
			n = `${hr(p())}-${e}`;
			break;
		default: n = e;
	}
	let r = t.length ? t.join(",") : "FirebaseCore-web";
	return `${n}/JsCore/${Yt}/${r}`;
}
var Or = class {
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
async function kr(e, t = {}) {
	return O(e, "GET", "/v2/passwordPolicy", D(e, t));
}
var Ar = 6, jr = class {
	constructor(e) {
		let t = e.customStrengthOptions;
		this.customStrengthOptions = {}, this.customStrengthOptions.minPasswordLength = t.minPasswordLength ?? Ar, t.maxPasswordLength && (this.customStrengthOptions.maxPasswordLength = t.maxPasswordLength), t.containsLowercaseCharacter !== void 0 && (this.customStrengthOptions.containsLowercaseLetter = t.containsLowercaseCharacter), t.containsUppercaseCharacter !== void 0 && (this.customStrengthOptions.containsUppercaseLetter = t.containsUppercaseCharacter), t.containsNumericCharacter !== void 0 && (this.customStrengthOptions.containsNumericCharacter = t.containsNumericCharacter), t.containsNonAlphanumericCharacter !== void 0 && (this.customStrengthOptions.containsNonAlphanumericCharacter = t.containsNonAlphanumericCharacter), this.enforcementState = e.enforcementState, this.enforcementState === "ENFORCEMENT_STATE_UNSPECIFIED" && (this.enforcementState = "OFF"), this.allowedNonAlphanumericCharacters = e.allowedNonAlphanumericCharacters?.join("") ?? "", this.forceUpgradeOnSignin = e.forceUpgradeOnSignin ?? !1, this.schemaVersion = e.schemaVersion;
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
}, Mr = class {
	constructor(e, t, n, r) {
		this.app = e, this.heartbeatServiceProvider = t, this.appCheckServiceProvider = n, this.config = r, this.currentUser = null, this.emulatorConfig = null, this.operations = Promise.resolve(), this.authStateSubscription = new Nr(this), this.idTokenSubscription = new Nr(this), this.beforeStateQueue = new Or(this), this.redirectUser = null, this.isProactiveRefreshEnabled = !1, this.EXPECTED_PASSWORD_POLICY_SCHEMA_VERSION = 1, this._canInitEmulator = !0, this._isInitialized = !1, this._deleted = !1, this._initializationPromise = null, this._popupRedirectResolver = null, this._errorFactory = yn, this._agentRecaptchaConfig = null, this._tenantRecaptchaConfigs = {}, this._projectPasswordPolicy = null, this._tenantPasswordPolicies = {}, this._resolvePersistenceManagerAvailable = void 0, this.lastNotifiedUid = void 0, this.languageCode = null, this.tenantId = null, this.settings = { appVerificationDisabledForTesting: !1 }, this.frameworks = [], this.name = e.name, this.clientVersion = r.sdkClientVersion, this._persistenceManagerAvailable = new Promise((e) => this._resolvePersistenceManagerAvailable = e);
	}
	_initializeWithPersistence(e, t) {
		return t && (this._popupRedirectResolver = A(t)), this._initializationPromise = this.queue(async () => {
			if (!this._deleted) {
				try {
					this.persistenceManager = await mr.create(this, e);
				} catch (e) {
					xn(`Failed to initialize persistence: ${e}`), this.persistenceManager = await mr.create(this, []);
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
						xn(`Failed to initialize current user: ${e}`), await this.directlySetCurrentUser(null).catch(() => {});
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
			let t = await Kn(this, { idToken: e }), n = await lr._fromGetAccountInfoResponse(this, t, e);
			await this.directlySetCurrentUser(n);
		} catch (e) {
			console.warn("FirebaseServerApp could not login user with provided authIdToken: ", e), await this.directlySetCurrentUser(null);
		}
	}
	async initializeCurrentUser(e) {
		if (y(this.app)) {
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
		return w(this._popupRedirectResolver, this, "argument-error"), await this.getOrInitRedirectPersistenceManager(), this.redirectUser && this.redirectUser._redirectEventId === n._redirectEventId ? this.directlySetCurrentUser(n) : this.reloadAndSetCurrentUserOrClear(n);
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
			await nr(e);
		} catch (e) {
			if ($n(e)) return this.directlySetCurrentUser(null);
		}
		return this.directlySetCurrentUser(e);
	}
	useDeviceLanguage() {
		this.languageCode = kn();
	}
	async _delete() {
		this._deleted = !0;
	}
	async updateCurrentUser(e) {
		if (y(this.app)) return Promise.reject(C(this));
		let t = e ? m(e) : null;
		return t && w(t.auth.config.apiKey === this.config.apiKey, this, "invalid-user-token"), this._updateCurrentUser(t && t._clone(this));
	}
	async _updateCurrentUser(e, t = !1) {
		if (!this._deleted) return e && w(this.tenantId === e.tenantId, this, "tenant-id-mismatch"), t || await this.beforeStateQueue.runMiddleware(e), this.queue(async () => {
			await this.directlySetCurrentUser(e), this.notifyAuthListeners();
		});
	}
	async signOut() {
		return y(this.app) ? Promise.reject(C(this)) : (await this.beforeStateQueue.runMiddleware(null), (this.redirectPersistenceManager || this._popupRedirectResolver) && await this._setRedirectUser(null), this._updateCurrentUser(null, !0));
	}
	setPersistence(e) {
		return y(this.app) ? Promise.reject(C(this)) : this.queue(async () => {
			await this.assertedPersistence.setPersistence(A(e));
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
		let e = new jr(await kr(this));
		this.tenantId === null ? this._projectPasswordPolicy = e : this._tenantPasswordPolicies[this.tenantId] = e;
	}
	_getPersistenceType() {
		return this.assertedPersistence.persistence.type;
	}
	_getPersistence() {
		return this.assertedPersistence.persistence;
	}
	_updateErrorMap(e) {
		this._errorFactory = new he("auth", "Firebase", e());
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
			this.tenantId != null && (t.tenantId = this.tenantId), await sr(this, t);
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
			let t = e && A(e) || this._popupRedirectResolver;
			w(t, this, "argument-error"), this.redirectPersistenceManager = await mr.create(this, [A(t._redirectPersistence)], "redirectUser"), this.redirectUser = await this.redirectPersistenceManager.getCurrentUser();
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
		if (w(o, this, "internal-error"), o.then(() => {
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
			let t = e?.message || String(e), n = Cn(this, "internal-error", `An internal AuthError has occurred: ${t}`);
			throw n.customData = { originalError: e }, n;
		}
	}
	queue(e) {
		return this.operations = this.operations.then(e, e), this.operations;
	}
	get assertedPersistence() {
		return w(this.persistenceManager, this, "internal-error"), this.persistenceManager;
	}
	_logFramework(e) {
		e && !this.frameworks.includes(e) && (this.frameworks.push(e), this.frameworks.sort(), this.clientVersion = Dr(this.config.clientPlatform, this._getFrameworks()));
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
		if (y(this.app) && this.app.settings.appCheckToken) return this.app.settings.appCheckToken;
		let e = await this.appCheckServiceProvider.getImmediate({ optional: !0 })?.getToken();
		return e?.error && xn(`Error while retrieving App Check token: ${e.error}`), e?.token;
	}
};
function j(e) {
	return m(e);
}
var Nr = class {
	constructor(e) {
		this.auth = e, this.observer = null, this.addObserver = Ce((e) => this.observer = e);
	}
	get next() {
		return w(this.observer, this.auth, "internal-error"), this.observer.next.bind(this.observer);
	}
}, Pr = {
	async loadJS() {
		throw Error("Unable to load external scripts");
	},
	recaptchaV2Script: "",
	recaptchaEnterpriseScript: "",
	gapiScript: ""
};
function Fr(e) {
	Pr = e;
}
function Ir(e) {
	return Pr.loadJS(e);
}
function Lr() {
	return Pr.recaptchaEnterpriseScript;
}
function Rr() {
	return Pr.gapiScript;
}
function zr(e) {
	return `__${e}${Math.floor(Math.random() * 1e6)}`;
}
var Br = class {
	constructor() {
		this.enterprise = new Vr();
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
}, Vr = class {
	ready(e) {
		e();
	}
	execute(e, t) {
		return Promise.resolve("token");
	}
	render(e, t) {
		return "";
	}
}, Hr = "recaptcha-enterprise", Ur = "NO_RECAPTCHA", Wr = "onFirebaseAuthREInstanceReady", Gr = class e {
	constructor(e) {
		this.type = Hr, this.auth = j(e);
	}
	async verify(t = "verify", n = !1) {
		async function r(e) {
			if (!n) {
				if (e.tenantId == null && e._agentRecaptchaConfig != null) return e._agentRecaptchaConfig.siteKey;
				if (e.tenantId != null && e._tenantRecaptchaConfigs[e.tenantId] !== void 0) return e._tenantRecaptchaConfigs[e.tenantId].siteKey;
			}
			return new Promise(async (t, n) => {
				Wn(e, {
					clientType: "CLIENT_TYPE_WEB",
					version: "RECAPTCHA_ENTERPRISE"
				}).then((r) => {
					if (r.recaptchaKey === void 0) n(/* @__PURE__ */ Error("recaptcha Enterprise site key undefined"));
					else {
						let n = new Un(r);
						return e.tenantId == null ? e._agentRecaptchaConfig = n : e._tenantRecaptchaConfigs[e.tenantId] = n, t(n.siteKey);
					}
				}).catch((e) => {
					n(e);
				});
			});
		}
		function i(e, n, r) {
			let i = window.grecaptcha;
			Hn(i) ? i.enterprise.ready(() => {
				i.enterprise.execute(e, { action: t }).then((e) => {
					n(e);
				}).catch(() => {
					n(Ur);
				});
			}) : r(Error("No reCAPTCHA enterprise script loaded."));
		}
		return this.auth.settings.appVerificationDisabledForTesting ? new Br().execute("siteKey", { action: "verify" }) : new Promise((t, a) => {
			r(this.auth).then(async (r) => {
				if (!n && Hn(window.grecaptcha) && e.scriptInjectionDeferred) await e.scriptInjectionDeferred.promise, i(r, t, a);
				else {
					if (typeof window > "u") {
						a(/* @__PURE__ */ Error("RecaptchaVerifier is only supported in browser"));
						return;
					}
					let n = Lr();
					n.length !== 0 && (n += r + `&onload=${Wr}`), e.scriptInjectionDeferred = new ae(), window[Wr] = () => {
						e.scriptInjectionDeferred?.resolve();
					}, Ir(n).then(() => e.scriptInjectionDeferred?.promise).then(() => {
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
Gr.scriptInjectionDeferred = null;
async function Kr(e, t, n, r = !1, i = !1) {
	let a = new Gr(e), o;
	if (i) o = Ur;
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
async function qr(e, t, n, r, i) {
	return i === "EMAIL_PASSWORD_PROVIDER" ? e._getRecaptchaConfig()?.isProviderEnabled("EMAIL_PASSWORD_PROVIDER") ? r(e, await Kr(e, t, n, n === "getOobCode")) : r(e, t).catch(async (i) => i.code === "auth/missing-recaptcha-token" ? (console.log(`${n} is protected by reCAPTCHA Enterprise for this project. Automatically triggering the reCAPTCHA flow and restarting the flow.`), r(e, await Kr(e, t, n, n === "getOobCode"))) : Promise.reject(i)) : i === "PHONE_PROVIDER" ? e._getRecaptchaConfig()?.isProviderEnabled("PHONE_PROVIDER") ? r(e, await Kr(e, t, n)).catch(async (i) => e._getRecaptchaConfig()?.getProviderEnforcementState("PHONE_PROVIDER") === "AUDIT" && (i.code === "auth/missing-recaptcha-token" || i.code === "auth/invalid-app-credential") ? (console.log(`Failed to verify with reCAPTCHA Enterprise. Automatically triggering the reCAPTCHA v2 flow to complete the ${n} flow.`), r(e, await Kr(e, t, n, !1, !0))) : Promise.reject(i)) : r(e, await Kr(e, t, n, !1, !0)) : Promise.reject(i + " provider is not supported.");
}
function Jr(e, t) {
	let n = qt(e, "auth");
	if (n.isInitialized()) {
		let e = n.getImmediate();
		if (ve(n.getOptions(), t ?? {})) return e;
		x(e, "already-initialized");
	}
	return n.initialize({ options: t });
}
function Yr(e, t) {
	let n = t?.persistence || [], r = (Array.isArray(n) ? n : [n]).map(A);
	t?.errorMap && e._updateErrorMap(t.errorMap), e._initializeWithPersistence(r, t?.popupRedirectResolver);
}
function Xr(e, t, n) {
	let r = j(e);
	w(/^https?:\/\//.test(t), r, "invalid-emulator-scheme");
	let i = !!n?.disableWarnings, a = Zr(t), { host: o, port: s } = Qr(t), c = s === null ? "" : `:${s}`, l = { url: `${a}//${o}${c}/` }, u = Object.freeze({
		host: o,
		port: s,
		protocol: a.replace(":", ""),
		options: Object.freeze({ disableWarnings: i })
	});
	r._canInitEmulator ? (r.config.emulator = l, r.emulatorConfig = u, r.settings.appVerificationDisabledForTesting = !0, De(o) ? Oe(`${a}//${o}${c}`) : i || ei()) : (w(r.config.emulator && r.emulatorConfig, r, "emulator-config-failed"), w(ve(l, r.config.emulator) && ve(u, r.emulatorConfig), r, "emulator-config-failed"));
}
function Zr(e) {
	let t = e.indexOf(":");
	return t < 0 ? "" : e.substr(0, t + 1);
}
function Qr(e) {
	let t = Zr(e), n = /(\/\/)?([^?#/]+)/.exec(e.substr(t.length));
	if (!n) return {
		host: "",
		port: null
	};
	let r = n[2].split("@").pop() || "", i = /^(\[[^\]]+\])(:|$)/.exec(r);
	if (i) {
		let e = i[1];
		return {
			host: e,
			port: $r(r.substr(e.length + 1))
		};
	}
	{
		let [e, t] = r.split(":");
		return {
			host: e,
			port: $r(t)
		};
	}
}
function $r(e) {
	if (!e) return null;
	let t = Number(e);
	return isNaN(t) ? null : t;
}
function ei() {
	function e() {
		let e = document.createElement("p"), t = e.style;
		e.innerText = "Running in emulator mode. Do not use with production credentials.", t.position = "fixed", t.width = "100%", t.backgroundColor = "#ffffff", t.border = ".1em solid #000000", t.color = "#b50000", t.bottom = "0px", t.left = "0px", t.margin = "0px", t.zIndex = "10000", t.textAlign = "center", e.classList.add("firebase-emulator-warning"), document.body.appendChild(e);
	}
	typeof console < "u" && typeof console.info == "function" && console.info("WARNING: You are using the Auth Emulator, which is intended for local testing only.  Do not use with production credentials."), typeof window < "u" && typeof document < "u" && (document.readyState === "loading" ? window.addEventListener("DOMContentLoaded", e) : e());
}
var ti = class {
	constructor(e, t) {
		this.providerId = e, this.signInMethod = t;
	}
	toJSON() {
		return T("not implemented");
	}
	_getIdTokenResponse(e) {
		return T("not implemented");
	}
	_linkToIdToken(e, t) {
		return T("not implemented");
	}
	_getReauthenticationResolver(e) {
		return T("not implemented");
	}
};
async function ni(e, t) {
	return O(e, "POST", "/v1/accounts:signUp", t);
}
async function ri(e, t) {
	return Ln(e, "POST", "/v1/accounts:signInWithPassword", D(e, t));
}
async function ii(e, t) {
	return Ln(e, "POST", "/v1/accounts:signInWithEmailLink", D(e, t));
}
async function ai(e, t) {
	return Ln(e, "POST", "/v1/accounts:signInWithEmailLink", D(e, t));
}
var oi = class e extends ti {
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
			case "password": return qr(e, {
				returnSecureToken: !0,
				email: this._email,
				password: this._password,
				clientType: "CLIENT_TYPE_WEB"
			}, "signInWithPassword", ri, "EMAIL_PASSWORD_PROVIDER");
			case "emailLink": return ii(e, {
				email: this._email,
				oobCode: this._password
			});
			default: x(e, "internal-error");
		}
	}
	async _linkToIdToken(e, t) {
		switch (this.signInMethod) {
			case "password": return qr(e, {
				idToken: t,
				returnSecureToken: !0,
				email: this._email,
				password: this._password,
				clientType: "CLIENT_TYPE_WEB"
			}, "signUpPassword", ni, "EMAIL_PASSWORD_PROVIDER");
			case "emailLink": return ai(e, {
				idToken: t,
				email: this._email,
				oobCode: this._password
			});
			default: x(e, "internal-error");
		}
	}
	_getReauthenticationResolver(e) {
		return this._getIdTokenResponse(e);
	}
};
async function si(e, t) {
	return Ln(e, "POST", "/v1/accounts:signInWithIdp", D(e, t));
}
var ci = "http://localhost", li = class e extends ti {
	constructor() {
		super(...arguments), this.pendingToken = null;
	}
	static _fromParams(t) {
		let n = new e(t.providerId, t.signInMethod);
		return t.idToken || t.accessToken ? (t.idToken && (n.idToken = t.idToken), t.accessToken && (n.accessToken = t.accessToken), t.nonce && !t.pendingToken && (n.nonce = t.nonce), t.pendingToken && (n.pendingToken = t.pendingToken)) : t.oauthToken && t.oauthTokenSecret ? (n.accessToken = t.oauthToken, n.secret = t.oauthTokenSecret) : x("argument-error"), n;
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
		return si(e, this.buildRequest());
	}
	_linkToIdToken(e, t) {
		let n = this.buildRequest();
		return n.idToken = t, si(e, n);
	}
	_getReauthenticationResolver(e) {
		let t = this.buildRequest();
		return t.autoCreate = !1, si(e, t);
	}
	buildRequest() {
		let e = {
			requestUri: ci,
			returnSecureToken: !0
		};
		if (this.pendingToken) e.pendingToken = this.pendingToken;
		else {
			let t = {};
			this.idToken && (t.id_token = this.idToken), this.accessToken && (t.access_token = this.accessToken), this.secret && (t.oauth_token_secret = this.secret), t.providerId = this.providerId, this.nonce && !this.pendingToken && (t.nonce = this.nonce), e.postBody = be(t);
		}
		return e;
	}
};
function ui(e) {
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
function di(e) {
	let t = xe(Se(e)).link, n = t ? xe(Se(t)).deep_link_id : null, r = xe(Se(e)).deep_link_id;
	return (r ? xe(Se(r)).link : null) || r || n || t || e;
}
var fi = class e {
	constructor(e) {
		let t = xe(Se(e)), n = t.apiKey ?? null, r = t.oobCode ?? null, i = ui(t.mode ?? null);
		w(n && r && i, "argument-error"), this.apiKey = n, this.operation = i, this.code = r, this.continueUrl = t.continueUrl ?? null, this.languageCode = t.lang ?? null, this.tenantId = t.tenantId ?? null;
	}
	static parseLink(t) {
		let n = di(t);
		try {
			return new e(n);
		} catch {
			return null;
		}
	}
}, pi = class e {
	constructor() {
		this.providerId = e.PROVIDER_ID;
	}
	static credential(e, t) {
		return oi._fromEmailAndPassword(e, t);
	}
	static credentialWithLink(e, t) {
		let n = fi.parseLink(t);
		return w(n, "argument-error"), oi._fromEmailAndCode(e, n.code, n.tenantId);
	}
};
pi.PROVIDER_ID = "password", pi.EMAIL_PASSWORD_SIGN_IN_METHOD = "password", pi.EMAIL_LINK_SIGN_IN_METHOD = "emailLink";
var mi = class {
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
}, hi = class extends mi {
	constructor() {
		super(...arguments), this.scopes = [];
	}
	addScope(e) {
		return this.scopes.includes(e) || this.scopes.push(e), this;
	}
	getScopes() {
		return [...this.scopes];
	}
}, gi = class e extends hi {
	constructor() {
		super("facebook.com");
	}
	static credential(t) {
		return li._fromParams({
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
gi.FACEBOOK_SIGN_IN_METHOD = "facebook.com", gi.PROVIDER_ID = "facebook.com";
var _i = class e extends hi {
	constructor() {
		super("google.com"), this.addScope("profile");
	}
	static credential(t, n) {
		return li._fromParams({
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
_i.GOOGLE_SIGN_IN_METHOD = "google.com", _i.PROVIDER_ID = "google.com";
var vi = class e extends hi {
	constructor() {
		super("github.com");
	}
	static credential(t) {
		return li._fromParams({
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
vi.GITHUB_SIGN_IN_METHOD = "github.com", vi.PROVIDER_ID = "github.com";
var yi = class e extends hi {
	constructor() {
		super("twitter.com");
	}
	static credential(t, n) {
		return li._fromParams({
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
yi.TWITTER_SIGN_IN_METHOD = "twitter.com", yi.PROVIDER_ID = "twitter.com";
var bi = class e {
	constructor(e) {
		this.user = e.user, this.providerId = e.providerId, this._tokenResponse = e._tokenResponse, this.operationType = e.operationType;
	}
	static async _fromIdTokenResponse(t, n, r, i = !1) {
		let a = await lr._fromIdTokenResponse(t, r, i), o = xi(r);
		return new e({
			user: a,
			providerId: o,
			_tokenResponse: r,
			operationType: n
		});
	}
	static async _forOperation(t, n, r) {
		await t._updateTokensIfNecessary(r, !0);
		let i = xi(r);
		return new e({
			user: t,
			providerId: i,
			_tokenResponse: r,
			operationType: n
		});
	}
};
function xi(e) {
	return e.providerId ? e.providerId : "phoneNumber" in e ? "phone" : null;
}
var Si = class e extends me {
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
function Ci(e, t, n, r) {
	return (t === "reauthenticate" ? n._getReauthenticationResolver(e) : n._getIdTokenResponse(e)).catch((n) => {
		throw n.code === "auth/multi-factor-auth-required" ? Si._fromErrorAndOperation(e, n, t, r) : n;
	});
}
async function wi(e, t, n = !1) {
	let r = await Qn(e, t._linkToIdToken(e.auth, await e.getIdToken()), n);
	return bi._forOperation(e, "link", r);
}
async function Ti(e, t, n = !1) {
	let { auth: r } = e;
	if (y(r.app)) return Promise.reject(C(r));
	let i = "reauthenticate";
	try {
		let a = await Qn(e, Ci(r, i, t, e), n);
		w(a.idToken, r, "internal-error");
		let o = Xn(a.idToken);
		w(o, r, "internal-error");
		let { sub: s } = o;
		return w(e.uid === s, r, "user-mismatch"), bi._forOperation(e, i, a);
	} catch (e) {
		throw e?.code === "auth/user-not-found" && x(r, "user-mismatch"), e;
	}
}
async function Ei(e, t, n = !1) {
	if (y(e.app)) return Promise.reject(C(e));
	let r = "signIn", i = await Ci(e, r, t), a = await bi._fromIdTokenResponse(e, r, i);
	return n || await e._updateCurrentUser(a.user), a;
}
async function Di(e, t) {
	return Ei(j(e), t);
}
async function Oi(e, t) {
	return Ln(e, "POST", "/v1/accounts:signInWithCustomToken", D(e, t));
}
async function ki(e, t) {
	if (y(e.app)) return Promise.reject(C(e));
	let n = j(e), r = await Oi(n, {
		token: t,
		returnSecureToken: !0
	}), i = await bi._fromIdTokenResponse(n, "signIn", r);
	return await n._updateCurrentUser(i.user), i;
}
async function Ai(e) {
	let t = j(e);
	t._getPasswordPolicyInternal() && await t._updatePasswordPolicy();
}
function ji(e, t, n) {
	return y(e.app) ? Promise.reject(C(e)) : Di(m(e), pi.credential(t, n)).catch(async (t) => {
		throw t.code === "auth/password-does-not-meet-requirements" && Ai(e), t;
	});
}
function Mi(e, t) {
	return m(e).setPersistence(t);
}
function Ni(e, t, n, r) {
	return m(e).onIdTokenChanged(t, n, r);
}
function Pi(e, t, n) {
	return m(e).beforeAuthStateChanged(t, n);
}
function Fi(e, t, n, r) {
	return m(e).onAuthStateChanged(t, n, r);
}
function Ii(e) {
	return m(e).signOut();
}
var Li = "__sak", Ri = class {
	constructor(e, t) {
		this.storageRetriever = e, this.type = t;
	}
	_isAvailable() {
		try {
			return this.storage ? (this.storage.setItem(Li, "1"), this.storage.removeItem(Li), Promise.resolve(!0)) : Promise.resolve(!1);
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
}, zi = 1e3, Bi = 10, Vi = class extends Ri {
	constructor() {
		super(() => window.localStorage, "LOCAL"), this.boundEventHandler = (e, t) => this.onStorageEvent(e, t), this.listeners = {}, this.localCache = {}, this.pollTimer = null, this.fallbackToPolling = Er(), this._shouldAllowMigration = !0;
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
		Tr() && i !== e.newValue && e.newValue !== e.oldValue ? setTimeout(r, Bi) : r();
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
		}, zi);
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
Vi.type = "LOCAL";
var Hi = Vi, Ui = class extends Ri {
	constructor() {
		super(() => window.sessionStorage, "SESSION");
	}
	_addListener(e, t) {}
	_removeListener(e, t) {}
};
Ui.type = "SESSION";
var Wi = Ui;
function Gi(e) {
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
var Ki = class e {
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
		let o = await Gi(Array.from(a).map(async (e) => e(t.origin, i)));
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
Ki.receivers = [];
function qi(e = "", t = 10) {
	let n = "";
	for (let e = 0; e < t; e++) n += Math.floor(Math.random() * 10);
	return e + n;
}
var Ji = class {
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
			let c = qi("", 20);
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
function M() {
	return window;
}
function Yi(e) {
	M().location.href = e;
}
function Xi() {
	return M().WorkerGlobalScope !== void 0 && typeof M().importScripts == "function";
}
async function Zi() {
	if (!navigator?.serviceWorker) return null;
	try {
		return (await navigator.serviceWorker.ready).active;
	} catch {
		return null;
	}
}
function Qi() {
	return navigator?.serviceWorker?.controller || null;
}
function $i() {
	return Xi() ? self : null;
}
var ea = "firebaseLocalStorageDb", ta = 1, na = "firebaseLocalStorage", ra = "fbase_key", ia = class {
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
function aa(e, t) {
	return e.transaction([na], t ? "readwrite" : "readonly").objectStore(na);
}
function oa() {
	return new ia(indexedDB.deleteDatabase(ea)).toPromise();
}
function sa() {
	let e = indexedDB.open(ea, ta);
	return new Promise((t, n) => {
		e.addEventListener("error", () => {
			n(e.error);
		}), e.addEventListener("upgradeneeded", () => {
			let t = e.result;
			try {
				t.createObjectStore(na, { keyPath: ra });
			} catch (e) {
				n(e);
			}
		}), e.addEventListener("success", async () => {
			let n = e.result;
			n.objectStoreNames.contains(na) ? t(n) : (n.close(), await oa(), t(await sa()));
		});
	});
}
async function ca(e, t, n) {
	return new ia(aa(e, !0).put({
		[ra]: t,
		value: n
	})).toPromise();
}
async function la(e, t) {
	let n = await new ia(aa(e, !1).get(t)).toPromise();
	return n === void 0 ? null : n.value;
}
function ua(e, t) {
	return new ia(aa(e, !0).delete(t)).toPromise();
}
var da = 800, fa = 3, pa = class {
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
		return this.dbPromise || (this.dbPromise = sa(), this.dbPromise.catch(() => {
			this.dbPromise = null;
		})), this.dbPromise;
	}
	async _withRetries(e) {
		let t = 0;
		for (;;) try {
			return await e(await this._openDb());
		} catch (e) {
			if (t++ > fa) throw e;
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
		return Xi() ? this.initializeReceiver() : this.initializeSender();
	}
	async initializeReceiver() {
		this.receiver = Ki._getInstance($i()), this.receiver._subscribe("keyChanged", async (e, t) => ({ keyProcessed: (await this._poll()).includes(t.key) })), this.receiver._subscribe("ping", async (e, t) => ["keyChanged"]);
	}
	async initializeSender() {
		if (this.activeServiceWorker = await Zi(), !this.activeServiceWorker) return;
		this.sender = new Ji(this.activeServiceWorker);
		let e = await this.sender._send("ping", {}, 800);
		e && e[0]?.fulfilled && e[0]?.value.includes("keyChanged") && (this.serviceWorkerReceiverAvailable = !0);
	}
	async notifyServiceWorker(e) {
		if (this.sender && this.activeServiceWorker && Qi() === this.activeServiceWorker) try {
			await this.sender._send("keyChanged", { key: e }, this.serviceWorkerReceiverAvailable ? 800 : 50);
		} catch {}
	}
	async _isAvailable() {
		try {
			return indexedDB ? (await this._withRetries(async (e) => {
				await ca(e, Li, "1"), await ua(e, Li);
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
		return this._withPendingWrite(async () => (await this._withRetries((n) => ca(n, e, t)), this.localCache[e] = t, this.notifyServiceWorker(e)));
	}
	async _get(e) {
		let t = await this._withRetries((t) => la(t, e));
		return this.localCache[e] = t, t;
	}
	async _remove(e) {
		return this._withPendingWrite(async () => (await this._withRetries((t) => ua(t, e)), delete this.localCache[e], this.notifyServiceWorker(e)));
	}
	async _poll() {
		if (this.isClosing) return [];
		try {
			let e = await this._withRetries((e) => new ia(aa(e, !1).getAll()).toPromise());
			if (this.isClosing || !e || this.pendingWrites !== 0) return [];
			let t = [], n = /* @__PURE__ */ new Set();
			if (e.length !== 0) for (let { fbase_key: r, value: i } of e) n.add(r), JSON.stringify(this.localCache[r]) !== JSON.stringify(i) && (this.notifyListeners(r, i), t.push(r));
			for (let e of Object.keys(this.localCache)) this.localCache[e] && !n.has(e) && (this.notifyListeners(e, null), t.push(e));
			return t;
		} catch (e) {
			return this.isClosing || xn(`Firebase Auth cross-tab polling failed with error: ${e}`), [];
		}
	}
	notifyListeners(e, t) {
		this.localCache[e] = t;
		let n = this.listeners[e];
		if (n) for (let e of Array.from(n)) e(t);
	}
	startPolling() {
		this.stopPolling(), this.pollTimer = setInterval(async () => this._poll(), da);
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
pa.type = "LOCAL";
var ma = pa;
zr("rcb"), new An(3e4, 6e4);
function ha(e, t) {
	return t ? A(t) : (w(e._popupRedirectResolver, e, "argument-error"), e._popupRedirectResolver);
}
var ga = class extends ti {
	constructor(e) {
		super("custom", "custom"), this.params = e;
	}
	_getIdTokenResponse(e) {
		return si(e, this._buildIdpRequest());
	}
	_linkToIdToken(e, t) {
		return si(e, this._buildIdpRequest(t));
	}
	_getReauthenticationResolver(e) {
		return si(e, this._buildIdpRequest());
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
function _a(e) {
	return Ei(e.auth, new ga(e), e.bypassAuthState);
}
function va(e) {
	let { auth: t, user: n } = e;
	return w(n, t, "internal-error"), Ti(n, new ga(e), e.bypassAuthState);
}
async function ya(e) {
	let { auth: t, user: n } = e;
	return w(n, t, "internal-error"), wi(n, new ga(e), e.bypassAuthState);
}
var ba = class {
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
			case "signInViaRedirect": return _a;
			case "linkViaPopup":
			case "linkViaRedirect": return ya;
			case "reauthViaPopup":
			case "reauthViaRedirect": return va;
			default: x(this.auth, "internal-error");
		}
	}
	resolve(e) {
		E(this.pendingPromise, "Pending promise was never set"), this.pendingPromise.resolve(e), this.unregisterAndCleanUp();
	}
	reject(e) {
		E(this.pendingPromise, "Pending promise was never set"), this.pendingPromise.reject(e), this.unregisterAndCleanUp();
	}
	unregisterAndCleanUp() {
		this.eventManager && this.eventManager.unregisterConsumer(this), this.pendingPromise = null, this.cleanUp();
	}
}, xa = new An(2e3, 1e4), Sa = class e extends ba {
	constructor(t, n, r, i, a) {
		super(t, n, i, a), this.provider = r, this.authWindow = null, this.pollId = null, e.currentPopupAction && e.currentPopupAction.cancel(), e.currentPopupAction = this;
	}
	async executeNotNull() {
		let e = await this.execute();
		return w(e, this.auth, "internal-error"), e;
	}
	async onExecution() {
		E(this.filter.length === 1, "Popup operations only handle one event");
		let e = qi();
		this.authWindow = await this.resolver._openPopup(this.auth, this.provider, this.filter[0], e), this.authWindow.associatedEvent = e, this.resolver._originValidation(this.auth).catch((e) => {
			this.reject(e);
		}), this.resolver._isIframeWebStorageSupported(this.auth, (e) => {
			e || this.reject(S(this.auth, "web-storage-unsupported"));
		}), this.pollUserCancellation();
	}
	get eventId() {
		return this.authWindow?.associatedEvent || null;
	}
	cancel() {
		this.reject(S(this.auth, "cancelled-popup-request"));
	}
	cleanUp() {
		this.authWindow && this.authWindow.close(), this.pollId && window.clearTimeout(this.pollId), this.authWindow = null, this.pollId = null, e.currentPopupAction = null;
	}
	pollUserCancellation() {
		let e = () => {
			this.pollId = this.authWindow?.window?.closed ? window.setTimeout(() => {
				this.pollId = null, this.reject(S(this.auth, "popup-closed-by-user"));
			}, 8e3) : window.setTimeout(e, xa.get());
		};
		e();
	}
};
Sa.currentPopupAction = null;
var Ca = "pendingRedirect", wa = /* @__PURE__ */ new Map(), Ta = class extends ba {
	constructor(e, t, n = !1) {
		super(e, [
			"signInViaRedirect",
			"linkViaRedirect",
			"reauthViaRedirect",
			"unknown"
		], t, void 0, n), this.eventId = null;
	}
	async execute() {
		let e = wa.get(this.auth._key());
		if (!e) {
			try {
				let t = await Ea(this.resolver, this.auth) ? await super.execute() : null;
				e = () => Promise.resolve(t);
			} catch (t) {
				e = () => Promise.reject(t);
			}
			wa.set(this.auth._key(), e);
		}
		return this.bypassAuthState || wa.set(this.auth._key(), () => Promise.resolve(null)), e();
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
async function Ea(e, t) {
	let n = ka(t), r = Oa(e);
	if (!await r._isAvailable()) return !1;
	let i = await r._get(n) === "true";
	return await r._remove(n), i;
}
function Da(e, t) {
	wa.set(e._key(), t);
}
function Oa(e) {
	return A(e._redirectPersistence);
}
function ka(e) {
	return pr(Ca, e.config.apiKey, e.name);
}
async function Aa(e, t, n = !1) {
	if (y(e.app)) return Promise.reject(C(e));
	let r = j(e), i = await new Ta(r, ha(r, t), n).execute();
	return i && !n && (delete i.user._redirectEventId, await r._persistUserIfCurrent(i.user), await r._setRedirectUser(null, t)), i;
}
var ja = 6e5, Ma = class {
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
		}), this.hasHandledPotentialRedirect || !Fa(e) || (this.hasHandledPotentialRedirect = !0, t ||= (this.queuedRedirectEvent = e, !0)), t;
	}
	sendToConsumer(e, t) {
		if (e.error && !Pa(e)) {
			let n = e.error.code?.split("auth/")[1] || "internal-error";
			t.onError(S(this.auth, n));
		} else t.onAuthEvent(e);
	}
	isEventForConsumer(e, t) {
		let n = t.eventId === null || !!e.eventId && e.eventId === t.eventId;
		return t.filter.includes(e.type) && n;
	}
	hasEventBeenHandled(e) {
		return Date.now() - this.lastProcessedEventTime >= ja && this.cachedEventUids.clear(), this.cachedEventUids.has(Na(e));
	}
	saveEventToCache(e) {
		this.cachedEventUids.add(Na(e)), this.lastProcessedEventTime = Date.now();
	}
};
function Na(e) {
	return [
		e.type,
		e.eventId,
		e.sessionId,
		e.tenantId
	].filter((e) => e).join("-");
}
function Pa({ type: e, error: t }) {
	return e === "unknown" && t?.code === "auth/no-auth-event";
}
function Fa(e) {
	switch (e.type) {
		case "signInViaRedirect":
		case "linkViaRedirect":
		case "reauthViaRedirect": return !0;
		case "unknown": return Pa(e);
		default: return !1;
	}
}
async function Ia(e, t = {}) {
	return O(e, "GET", "/v1/projects", t);
}
var La = /^\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3}$/, Ra = /^https?/;
async function za(e) {
	if (e.config.emulator) return;
	let { authorizedDomains: t } = await Ia(e);
	for (let e of t) try {
		if (Ba(e)) return;
	} catch {}
	x(e, "unauthorized-domain");
}
function Ba(e) {
	let t = Tn(), { protocol: n, hostname: r } = new URL(t);
	if (e.startsWith("chrome-extension://")) {
		let i = new URL(e);
		return i.hostname === "" && r === "" ? n === "chrome-extension:" && e.replace("chrome-extension://", "") === t.replace("chrome-extension://", "") : n === "chrome-extension:" && i.hostname === r;
	}
	if (!Ra.test(n)) return !1;
	if (La.test(e)) return r === e;
	let i = e.replace(/\./g, "\\.");
	return RegExp("^(.+\\." + i + "|" + i + ")$", "i").test(r);
}
var Va = new An(3e4, 6e4);
function Ha() {
	let e = M().___jsl;
	if (e?.H) {
		for (let t of Object.keys(e.H)) if (e.H[t].r = e.H[t].r || [], e.H[t].L = e.H[t].L || [], e.H[t].r = [...e.H[t].L], e.CP) for (let t = 0; t < e.CP.length; t++) e.CP[t] = null;
	}
}
function Ua(e) {
	return new Promise((t, n) => {
		function r() {
			Ha(), gapi.load("gapi.iframes", {
				callback: () => {
					t(gapi.iframes.getContext());
				},
				ontimeout: () => {
					Ha(), n(S(e, "network-request-failed"));
				},
				timeout: Va.get()
			});
		}
		if (M().gapi?.iframes?.Iframe) t(gapi.iframes.getContext());
		else if (M().gapi?.load) r();
		else {
			let t = zr("iframefcb");
			return M()[t] = () => {
				gapi.load ? r() : n(S(e, "network-request-failed"));
			}, Ir(`${Rr()}?onload=${t}`).catch((e) => n(e));
		}
	}).catch((e) => {
		throw Wa = null, e;
	});
}
var Wa = null;
function Ga(e) {
	return Wa ||= Ua(e), Wa;
}
var Ka = new An(5e3, 15e3), qa = "__/auth/iframe", Ja = "emulator/auth/iframe", Ya = {
	style: {
		position: "absolute",
		top: "-100px",
		width: "1px",
		height: "1px"
	},
	"aria-hidden": "true",
	tabindex: "-1"
}, Xa = /* @__PURE__ */ new Map([
	["identitytoolkit.googleapis.com", "p"],
	["staging-identitytoolkit.sandbox.googleapis.com", "s"],
	["test-identitytoolkit.sandbox.googleapis.com", "t"]
]);
function Za(e) {
	let t = e.config;
	w(t.authDomain, e, "auth-domain-config-required");
	let n = t.emulator ? jn(t, Ja) : `https://${e.config.authDomain}/${qa}`, r = {
		apiKey: t.apiKey,
		appName: e.name,
		v: Yt
	}, i = Xa.get(e.config.apiHost);
	i && (r.eid = i);
	let a = e._getFrameworks();
	return a.length && (r.fw = a.join(",")), `${n}?${be(r).slice(1)}`;
}
async function Qa(e) {
	let t = await Ga(e), n = M().gapi;
	return w(n, e, "internal-error"), t.open({
		where: document.body,
		url: Za(e),
		messageHandlersFilter: n.iframes.CROSS_ORIGIN_IFRAMES_FILTER,
		attributes: Ya,
		dontclear: !0
	}, (t) => new Promise(async (n, r) => {
		await t.restyle({ setHideOnLeave: !1 });
		let i = S(e, "network-request-failed"), a = M().setTimeout(() => {
			r(i);
		}, Ka.get());
		function o() {
			M().clearTimeout(a), n(t);
		}
		t.ping(o).then(o, () => {
			r(i);
		});
	}));
}
var $a = {
	location: "yes",
	resizable: "yes",
	statusbar: "yes",
	toolbar: "no"
}, eo = 500, to = 600, no = "_blank", ro = "http://localhost", io = class {
	constructor(e) {
		this.window = e, this.associatedEvent = null;
	}
	close() {
		if (this.window) try {
			this.window.close();
		} catch {}
	}
};
function ao(e, t, n, r = eo, i = to) {
	let a = Math.max((window.screen.availHeight - i) / 2, 0).toString(), o = Math.max((window.screen.availWidth - r) / 2, 0).toString(), s = "", c = {
		...$a,
		width: r.toString(),
		height: i.toString(),
		top: a,
		left: o
	}, l = p().toLowerCase();
	n && (s = vr(l) ? no : n), gr(l) && (t ||= ro, c.scrollbars = "yes");
	let u = Object.entries(c).reduce((e, [t, n]) => `${e}${t}=${n},`, "");
	if (wr(l) && s !== "_self") return oo(t || "", s), new io(null);
	let d = window.open(t || "", s, u);
	w(d, e, "popup-blocked");
	try {
		d.focus();
	} catch {}
	return new io(d);
}
function oo(e, t) {
	let n = document.createElement("a");
	n.href = e, n.target = t;
	let r = document.createEvent("MouseEvent");
	r.initMouseEvent("click", !0, !0, window, 1, 0, 0, 0, 0, !1, !1, !1, !1, 1, null), n.dispatchEvent(r);
}
var so = "__/auth/handler", co = "emulator/auth/handler", lo = "fac";
async function uo(e, t, n, r, i, a) {
	w(e.config.authDomain, e, "auth-domain-config-required"), w(e.config.apiKey, e, "invalid-api-key");
	let o = {
		apiKey: e.config.apiKey,
		appName: e.name,
		authType: n,
		redirectUrl: r,
		v: Yt,
		eventId: i
	};
	if (t instanceof mi) {
		t.setDefaultLanguage(e.languageCode), o.providerId = t.providerId || "", _e(t.getCustomParameters()) || (o.customParameters = JSON.stringify(t.getCustomParameters()));
		for (let [e, t] of Object.entries(a || {})) o[e] = t;
	}
	if (t instanceof hi) {
		let e = t.getScopes().filter((e) => e !== "");
		e.length > 0 && (o.scopes = e.join(","));
	}
	e.tenantId && (o.tid = e.tenantId);
	let s = o;
	for (let e of Object.keys(s)) s[e] === void 0 && delete s[e];
	let c = await e._getAppCheckToken(), l = c ? `#${lo}=${encodeURIComponent(c)}` : "";
	return `${fo(e)}?${be(s).slice(1)}${l}`;
}
function fo({ config: e }) {
	return e.emulator ? jn(e, co) : `https://${e.authDomain}/${so}`;
}
var po = "webStorageSupport", mo = class {
	constructor() {
		this.eventManagers = {}, this.iframes = {}, this.originValidationPromises = {}, this._redirectPersistence = Wi, this._completeRedirectFn = Aa, this._overrideRedirectResult = Da;
	}
	async _openPopup(e, t, n, r) {
		return E(this.eventManagers[e._key()]?.manager, "_initialize() not called before _openPopup()"), ao(e, await uo(e, t, n, Tn(), r), qi());
	}
	async _openRedirect(e, t, n, r) {
		return await this._originValidation(e), Yi(await uo(e, t, n, Tn(), r)), new Promise(() => {});
	}
	_initialize(e) {
		let t = e._key();
		if (this.eventManagers[t]) {
			let { manager: e, promise: n } = this.eventManagers[t];
			return e ? Promise.resolve(e) : (E(n, "If manager is not set, promise should be"), n);
		}
		let n = this.initAndGetManager(e);
		return this.eventManagers[t] = { promise: n }, n.catch(() => {
			delete this.eventManagers[t];
		}), n;
	}
	async initAndGetManager(e) {
		let t = await Qa(e), n = new Ma(e);
		return t.register("authEvent", (t) => (w(t?.authEvent, e, "invalid-auth-event"), { status: n.onEvent(t.authEvent) ? "ACK" : "ERROR" }), gapi.iframes.CROSS_ORIGIN_IFRAMES_FILTER), this.eventManagers[e._key()] = { manager: n }, this.iframes[e._key()] = t, n;
	}
	_isIframeWebStorageSupported(e, t) {
		this.iframes[e._key()].send(po, { type: po }, (n) => {
			let r = n?.[0]?.[po];
			r !== void 0 && t(!!r), x(e, "internal-error");
		}, gapi.iframes.CROSS_ORIGIN_IFRAMES_FILTER);
	}
	_originValidation(e) {
		let t = e._key();
		return this.originValidationPromises[t] || (this.originValidationPromises[t] = za(e)), this.originValidationPromises[t];
	}
	get _shouldInitProactively() {
		return Er() || _r() || Cr();
	}
}, ho = "@firebase/auth", go = "1.13.9", _o = class {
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
		w(this.auth._initializationPromise, "dependent-sdk-initialized-before-auth");
	}
	updateProactiveRefresh() {
		this.internalListeners.size > 0 ? this.auth._startProactiveRefresh() : this.auth._stopProactiveRefresh();
	}
};
function vo(e) {
	switch (e) {
		case "Node": return "node";
		case "ReactNative": return "rn";
		case "Worker": return "webworker";
		case "Cordova": return "cordova";
		case "WebExtension": return "web-extension";
		default: return;
	}
}
function yo(e) {
	Kt(new ke("auth", (t, { options: n }) => {
		let r = t.getProvider("app").getImmediate(), i = t.getProvider("heartbeat"), a = t.getProvider("app-check-internal"), { apiKey: o, authDomain: s } = r.options;
		w(o && !o.includes(":"), "invalid-api-key", { appName: r.name });
		let c = new Mr(r, i, a, {
			apiKey: o,
			authDomain: s,
			clientPlatform: e,
			apiHost: "identitytoolkit.googleapis.com",
			tokenApiHost: "securetoken.googleapis.com",
			apiScheme: "https",
			sdkClientVersion: Dr(e)
		});
		return Yr(c, n), c;
	}, "PUBLIC").setInstantiationMode("EXPLICIT").setInstanceCreatedCallback((e, t, n) => {
		e.getProvider("auth-internal").initialize();
	})), Kt(new ke("auth-internal", (e) => ((e) => new _o(e))(j(e.getProvider("auth").getImmediate())), "PRIVATE").setInstantiationMode("EXPLICIT")), Qt(ho, go, vo(e)), Qt(ho, go, "esm2020");
}
var bo = ie("authIdTokenMaxAge") || 300, xo = null, So = (e) => async (t) => {
	let n = t && await t.getIdTokenResult(), r = n && ((/* @__PURE__ */ new Date()).getTime() - Date.parse(n.issuedAtTime)) / 1e3;
	if (r && r > bo) return;
	let i = n?.token;
	xo !== i && (xo = i, await fetch(e, {
		method: i ? "POST" : "DELETE",
		headers: i ? { Authorization: `Bearer ${i}` } : {}
	}));
};
function Co(e = Zt()) {
	let t = qt(e, "auth");
	if (t.isInitialized()) return t.getImmediate();
	let n = Jr(e, {
		popupRedirectResolver: mo,
		persistence: [
			ma,
			Hi,
			Wi
		]
	}), r = ie("authTokenSyncURL");
	if (r && typeof isSecureContext == "boolean" && isSecureContext) {
		let e = new URL(r, location.origin);
		if (location.origin === e.origin) {
			let t = So(e.toString());
			Pi(n, t, () => t(n.currentUser)), Ni(n, (e) => t(e));
		}
	}
	let i = ne("auth");
	return i && Xr(n, `http://${i}`), n;
}
function wo() {
	return document.getElementsByTagName("head")?.[0] ?? document;
}
Fr({
	loadJS(e) {
		return new Promise((t, n) => {
			let r = document.createElement("script");
			r.setAttribute("src", e), r.onload = t, r.onerror = (e) => {
				let t = S("internal-error");
				t.customData = e, n(t);
			}, r.type = "text/javascript", r.charset = "UTF-8", wo().appendChild(r);
		});
	},
	gapiScript: "https://apis.google.com/js/api.js",
	recaptchaV2Script: "https://www.google.com/recaptcha/api.js",
	recaptchaEnterpriseScript: "https://www.google.com/recaptcha/enterprise.js?render="
}), yo("Browser");
// source/node_modules/@simplewebauthn/browser/esm/helpers/bufferToBase64URLString.js
function N(e) {
	let t = new Uint8Array(e), n = "";
	for (let e of t) n += String.fromCharCode(e);
	return btoa(n).replace(/\+/g, "-").replace(/\//g, "_").replace(/=/g, "");
}
// source/node_modules/@simplewebauthn/browser/esm/helpers/base64URLStringToBuffer.js
function To(e) {
	let t = e.replace(/-/g, "+").replace(/_/g, "/"), n = (4 - t.length % 4) % 4, r = t.padEnd(t.length + n, "="), i = atob(r), a = new ArrayBuffer(i.length), o = new Uint8Array(a);
	for (let e = 0; e < i.length; e++) o[e] = i.charCodeAt(e);
	return a;
}
// source/node_modules/@simplewebauthn/browser/esm/helpers/browserSupportsWebAuthn.js
function Eo() {
	return Do.stubThis(globalThis?.PublicKeyCredential !== void 0 && typeof globalThis.PublicKeyCredential == "function");
}
var Do = { stubThis: (e) => e };
// source/node_modules/@simplewebauthn/browser/esm/helpers/toPublicKeyCredentialDescriptor.js
function Oo(e) {
	let { id: t } = e;
	return {
		...e,
		id: To(t),
		transports: e.transports,
		type: e.type
	};
}
// source/node_modules/@simplewebauthn/browser/esm/helpers/isValidDomain.js
function ko(e) {
	return e === "localhost" || /^((xn--[a-z0-9-]+|[a-z0-9]+(-[a-z0-9]+)*)\.)+([a-z]{2,}|xn--[a-z0-9-]+)$/i.test(e);
}
// source/node_modules/@simplewebauthn/browser/esm/helpers/webAuthnError.js
var P = class extends Error {
	constructor({ message: e, code: t, cause: n, name: r }) {
		super(e, { cause: n }), Object.defineProperty(this, "code", {
			enumerable: !0,
			configurable: !0,
			writable: !0,
			value: void 0
		}), this.name = r ?? n.name, this.code = t;
	}
};
// source/node_modules/@simplewebauthn/browser/esm/helpers/identifyRegistrationError.js
function Ao({ error: e, options: t }) {
	let { publicKey: n } = t;
	if (!n) throw Error("options was missing required publicKey property");
	if (e.name === "AbortError") {
		if (t.signal instanceof AbortSignal) return new P({
			message: "Registration ceremony was sent an abort signal",
			code: "ERROR_CEREMONY_ABORTED",
			cause: e
		});
	} else if (e.name === "ConstraintError") {
		if (n.authenticatorSelection?.requireResidentKey === !0) return new P({
			message: "Discoverable credentials were required but no available authenticator supported it",
			code: "ERROR_AUTHENTICATOR_MISSING_DISCOVERABLE_CREDENTIAL_SUPPORT",
			cause: e
		});
		if (t.mediation === "conditional" && n.authenticatorSelection?.userVerification === "required") return new P({
			message: "User verification was required during automatic registration but it could not be performed",
			code: "ERROR_AUTO_REGISTER_USER_VERIFICATION_FAILURE",
			cause: e
		});
		if (n.authenticatorSelection?.userVerification === "required") return new P({
			message: "User verification was required but no available authenticator supported it",
			code: "ERROR_AUTHENTICATOR_MISSING_USER_VERIFICATION_SUPPORT",
			cause: e
		});
	} else if (e.name === "InvalidStateError") return new P({
		message: "The authenticator was previously registered",
		code: "ERROR_AUTHENTICATOR_PREVIOUSLY_REGISTERED",
		cause: e
	});
	else if (e.name === "NotAllowedError") return new P({
		message: e.message,
		code: "ERROR_PASSTHROUGH_SEE_CAUSE_PROPERTY",
		cause: e
	});
	else if (e.name === "NotSupportedError") return n.pubKeyCredParams.filter((e) => e.type === "public-key").length === 0 ? new P({
		message: "No entry in pubKeyCredParams was of type \"public-key\"",
		code: "ERROR_MALFORMED_PUBKEYCREDPARAMS",
		cause: e
	}) : new P({
		message: "No available authenticator supported any of the specified pubKeyCredParams algorithms",
		code: "ERROR_AUTHENTICATOR_NO_SUPPORTED_PUBKEYCREDPARAMS_ALG",
		cause: e
	});
	else if (e.name === "SecurityError") {
		let t = globalThis.location.hostname;
		if (!ko(t)) return new P({
			message: `${globalThis.location.hostname} is an invalid domain`,
			code: "ERROR_INVALID_DOMAIN",
			cause: e
		});
		if (n.rp.id !== t) return new P({
			message: `The RP ID "${n.rp.id}" is invalid for this domain`,
			code: "ERROR_INVALID_RP_ID",
			cause: e
		});
	} else if (e.name === "TypeError") {
		if (n.user.id.byteLength < 1 || n.user.id.byteLength > 64) return new P({
			message: "User ID was not between 1 and 64 characters",
			code: "ERROR_INVALID_USER_ID_LENGTH",
			cause: e
		});
	} else if (e.name === "UnknownError") return new P({
		message: "The authenticator was unable to process the specified options, or could not create a new credential",
		code: "ERROR_AUTHENTICATOR_GENERAL_ERROR",
		cause: e
	});
	return e;
}
var jo = new class {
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
}(), Mo = ["cross-platform", "platform"];
function No(e) {
	if (e && !(Mo.indexOf(e) < 0)) return e;
}
// source/node_modules/@simplewebauthn/browser/esm/methods/startRegistration.js
async function Po(e) {
	!e.optionsJSON && e.challenge && (console.warn("startRegistration() was not called correctly. It will try to continue with the provided options, but this call should be refactored to use the expected call structure instead. See https://simplewebauthn.dev/docs/packages/browser#typeerror-cannot-read-properties-of-undefined-reading-challenge for more information."), e = { optionsJSON: e });
	let { optionsJSON: t, useAutoRegister: n = !1 } = e;
	if (!Eo()) throw Error("WebAuthn is not supported in this browser");
	let r = {
		...t,
		challenge: To(t.challenge),
		user: {
			...t.user,
			id: To(t.user.id)
		},
		excludeCredentials: t.excludeCredentials?.map(Oo)
	}, i = {};
	n && (i.mediation = "conditional"), i.publicKey = r, i.signal = jo.createNewAbortSignal();
	let a;
	try {
		a = await navigator.credentials.create(i);
	} catch (e) {
		throw Ao({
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
		Fo("getPublicKeyAlgorithm()", e);
	}
	let f;
	if (typeof c.getPublicKey == "function") try {
		let e = c.getPublicKey();
		e !== null && (f = N(e));
	} catch (e) {
		Fo("getPublicKey()", e);
	}
	let ee;
	if (typeof c.getAuthenticatorData == "function") try {
		ee = N(c.getAuthenticatorData());
	} catch (e) {
		Fo("getAuthenticatorData()", e);
	}
	return {
		id: o,
		rawId: N(s),
		response: {
			attestationObject: N(c.attestationObject),
			clientDataJSON: N(c.clientDataJSON),
			transports: u,
			publicKeyAlgorithm: d,
			publicKey: f,
			authenticatorData: ee
		},
		type: l,
		clientExtensionResults: a.getClientExtensionResults(),
		authenticatorAttachment: No(a.authenticatorAttachment)
	};
}
function Fo(e, t) {
	console.warn(`The browser extension that intercepted this WebAuthn API call incorrectly implemented ${e}. You should report this error to them.\n`, t);
}
// source/node_modules/@simplewebauthn/browser/esm/helpers/browserSupportsWebAuthnAutofill.js
function Io() {
	if (!Eo()) return Lo.stubThis(new Promise((e) => e(!1)));
	let e = globalThis.PublicKeyCredential;
	return e?.isConditionalMediationAvailable === void 0 ? Lo.stubThis(new Promise((e) => e(!1))) : Lo.stubThis(e.isConditionalMediationAvailable());
}
var Lo = { stubThis: (e) => e };
// source/node_modules/@simplewebauthn/browser/esm/helpers/identifyAuthenticationError.js
function Ro({ error: e, options: t }) {
	let { publicKey: n } = t;
	if (!n) throw Error("options was missing required publicKey property");
	if (e.name === "AbortError") {
		if (t.signal instanceof AbortSignal) return new P({
			message: "Authentication ceremony was sent an abort signal",
			code: "ERROR_CEREMONY_ABORTED",
			cause: e
		});
	} else if (e.name === "NotAllowedError") return new P({
		message: e.message,
		code: "ERROR_PASSTHROUGH_SEE_CAUSE_PROPERTY",
		cause: e
	});
	else if (e.name === "SecurityError") {
		let t = globalThis.location.hostname;
		if (!ko(t)) return new P({
			message: `${globalThis.location.hostname} is an invalid domain`,
			code: "ERROR_INVALID_DOMAIN",
			cause: e
		});
		if (n.rpId !== t) return new P({
			message: `The RP ID "${n.rpId}" is invalid for this domain`,
			code: "ERROR_INVALID_RP_ID",
			cause: e
		});
	} else if (e.name === "UnknownError") return new P({
		message: "The authenticator was unable to process the specified options, or could not create a new assertion signature",
		code: "ERROR_AUTHENTICATOR_GENERAL_ERROR",
		cause: e
	});
	return e;
}
// source/node_modules/@simplewebauthn/browser/esm/methods/startAuthentication.js
async function zo(e) {
	!e.optionsJSON && e.challenge && (console.warn("startAuthentication() was not called correctly. It will try to continue with the provided options, but this call should be refactored to use the expected call structure instead. See https://simplewebauthn.dev/docs/packages/browser#typeerror-cannot-read-properties-of-undefined-reading-challenge for more information."), e = { optionsJSON: e });
	let { optionsJSON: t, useBrowserAutofill: n = !1, verifyBrowserAutofillInput: r = !0 } = e;
	if (!Eo()) throw Error("WebAuthn is not supported in this browser");
	let i;
	t.allowCredentials?.length !== 0 && (i = t.allowCredentials?.map(Oo));
	let a = {
		...t,
		challenge: To(t.challenge),
		allowCredentials: i
	}, o = {};
	if (n) {
		if (!await Io()) throw Error("Browser does not support WebAuthn autofill");
		if (document.querySelectorAll("input[autocomplete$='webauthn']").length < 1 && r) throw Error("No <input> with \"webauthn\" as the only or last value in its `autocomplete` attribute was detected");
		o.mediation = "conditional", a.allowCredentials = [];
	}
	o.publicKey = a, o.signal = jo.createNewAbortSignal();
	let s;
	try {
		s = await navigator.credentials.get(o);
	} catch (e) {
		throw Ro({
			error: e,
			options: o
		});
	}
	if (!s) throw Error("Authentication was not completed");
	let { id: c, rawId: l, response: u, type: d } = s, f;
	return u.userHandle && (f = N(u.userHandle)), {
		id: c,
		rawId: N(l),
		response: {
			authenticatorData: N(u.authenticatorData),
			clientDataJSON: N(u.clientDataJSON),
			signature: N(u.signature),
			userHandle: f
		},
		type: d,
		clientExtensionResults: s.getClientExtensionResults(),
		authenticatorAttachment: No(s.authenticatorAttachment)
	};
}
// source/.maria-qa-build/portal-login.js
async function Bo(e) {
	let t = await fetch("/auth-api/resolve-login", {
		method: "POST",
		headers: { "Content-Type": "application/json" },
		body: JSON.stringify({ identifier: e })
	}), n = await t.json();
	if (!t.ok) throw Error(n.error || "Unable to sign in. Try again.");
	return n.email;
}
var Vo = document.getElementById("has-login-form"), Ho = document.getElementById("has-login-email"), Uo = document.getElementById("has-login-password"), Wo = document.getElementById("has-signin"), Go = document.getElementById("has-login-status"), Ko = document.getElementById("toggle-password"), qo = Eo(), F = typeof navigator < "u" && /iPhone|iPod|Android.*Mobile/i.test(navigator.userAgent || "") && qo;
qo && Vo.insertAdjacentHTML("afterbegin", `<div class="mobile-passkey-login"><button id="mobile-passkey-signin" type="button" aria-label="Sign in with Face ID / Passkey" title="Sign in with Face ID / Passkey" disabled><svg viewBox="0 0 48 48" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M16 5H10a5 5 0 0 0-5 5v6M32 5h6a5 5 0 0 1 5 5v6M43 32v6a5 5 0 0 1-5 5h-6M16 43h-6a5 5 0 0 1-5-5v-6M16 17v5M32 17v5M25 17v11h-4M16 32c4 5 12 5 16 0"/></svg><span class="faceid-copy"><strong class="mobile-faceid-caption">${F ? "Face ID / fingerprint / device PIN" : "Sign in with passkey"}</strong><small>${F ? "Use your passkey with Face ID, fingerprint, or device PIN." : "Use your device for a fast, secure sign in."}</small></span><span class="faceid-card-arrow" aria-hidden="true">→</span></button><p id="mobile-passkey-help">Use Face ID to sign in.<br>First time? Sign in below to set it up.</p><div id="mobile-passkey-recovery" role="status" aria-live="polite" hidden><strong>Reconnect Face ID</strong><p>This passkey was removed from HAS-Station. The saved copy on your phone is no longer linked. Sign in below and verify your account, then add a new passkey.</p><button id="mobile-passkey-rebind" type="button">Sign in and rebind Face ID</button></div></div><div class="login-or" aria-hidden="true"><span>OR</span></div>`), Vo.insertAdjacentHTML("afterend", "\n<section id=\"passkey-panel\" hidden aria-labelledby=\"passkey-title\">\n  <h3 id=\"passkey-title\">Verify your passkey</h3><p id=\"passkey-description\"></p>\n  <p class=\"passkey-note\">On a shared computer, use your personal phone or security key. Avoid saving a passkey in a shared Windows account.</p>\n  <label id=\"passkey-name-label\" hidden>Passkey name (optional)<input id=\"passkey-name\" maxlength=\"80\" placeholder=\"My phone or security key\" autocomplete=\"off\"></label>\n  <button id=\"passkey-action\" type=\"button\">Continue with passkey</button>\n  <p class=\"passkey-note\">Lost all passkeys? <a href=\"/cant-login?issue=lost-passkey\">Recover your passkey</a>.</p>\n  <button id=\"factor-back\" class=\"login-link\" type=\"button\">Sign in with Verification Code</button>\n</section>\n<section id=\"security-panel\" hidden><h3>Passkeys</h3><p>Each phone, computer, or security key can have its own passkey.</p><ul id=\"passkey-list\"></ul><label>Passkey name (optional)<input id=\"backup-name\" maxlength=\"80\" placeholder=\"This phone or computer\" autocomplete=\"off\"></label><button id=\"add-passkey\" type=\"button\">Add this device</button><button id=\"add-other-passkey\" type=\"button\">Add a phone or another device</button><button id=\"add-security-key\" type=\"button\">Add a backup security key</button><button id=\"security-continue\" type=\"button\">Continue to HAS-STATION</button></section>\n<section id=\"device-passkey-panel\" hidden><h3>Add a passkey for this device</h3><p>This phone or computer does not have a passkey yet. Add one to sign in with Face ID, Windows Hello, or a fingerprint next time.</p><label>Passkey name (optional)<input id=\"device-passkey-name\" maxlength=\"80\" placeholder=\"This phone or computer\" autocomplete=\"off\"></label><button id=\"save-device-passkey\" type=\"button\">Add a passkey</button><button id=\"skip-device-passkey\" class=\"login-link\" type=\"button\">Not now</button></section>\n<div id=\"login-tools\"><button id=\"verify-email\" class=\"login-link\" type=\"button\" hidden>Send verification email</button><button id=\"switch-account\" class=\"login-link\" type=\"button\" hidden>Back to Login</button></div>");
var I = (e) => document.getElementById(e);
I("login-tools").after(Go);
var L = document.createElement("dialog");
L.id = "passkey-confirm-dialog", L.setAttribute("aria-labelledby", "passkey-confirm-title"), L.setAttribute("aria-describedby", "passkey-confirm-description"), L.innerHTML = "<div class=\"passkey-dialog-icon\" aria-hidden=\"true\"><svg viewBox=\"0 0 32 32\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.8\"><rect x=\"7\" y=\"14\" width=\"18\" height=\"14\" rx=\"4\"/><path d=\"M11 14V9a5 5 0 0 1 10 0v5M16 20v3\"/></svg></div><h2 id=\"passkey-confirm-title\">Create your passkey</h2><p id=\"passkey-confirm-description\"></p><div class=\"passkey-dialog-actions\"></div>", document.body.append(L);
var R = document.createElement("button");
R.type = "button", R.className = "passkey-dialog-cancel", R.textContent = "Cancel", R.hidden = !0, L.querySelector(".passkey-dialog-actions").append(R);
function Jo(e = !1) {
	I("passkey-confirm-title").textContent = e ? "Confirm on your device" : "Create your passkey", I("passkey-confirm-description").textContent = e ? "Complete the passkey prompt on your device. You can cancel and try again." : "Use Face ID or your device passcode to securely save a passkey on your iPhone.", L.open || (L.showModal ? L.showModal() : L.setAttribute("open", ""));
}
function Yo() {
	L.close ? L.close() : L.removeAttribute("open");
}
L.addEventListener("cancel", (e) => {
	e.preventDefault(), R.onclick?.();
});
function Xo(t, n = 6e4) {
	return e(t, {
		timeoutMs: n,
		abort: () => jo.cancelCeremony(),
		onCancel: (e) => {
			R.hidden = !e, R.onclick = e, e ? Jo(!0) : Yo();
		}
	});
}
var z, B, V = !1, H = !1, U = !1, W = !1, G = !1, Zo = !1, Qo = !1, K = { enrolled: !1 };
function $o(e) {
	if (F) {
		try {
			localStorage.setItem("has-mobile-passkey-enabled", e ? "1" : "0");
		} catch {}
		if (e) try {
			sessionStorage.removeItem("has-passkey-auto-signout");
		} catch {}
	}
}
function es() {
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
async function ts() {
	if (!F || cs || Zo || Qo || G || H || !z || Vo.hidden || document.visibilityState === "hidden" || Ho.value || Uo.value || !es()) return !1;
	try {
		if (sessionStorage.getItem("has-passkey-auto-signout")) return sessionStorage.removeItem("has-passkey-auto-signout"), Qo = !0, !1;
	} catch {}
	return Zo = !0, await Ss(!0), !0;
}
function ns() {
	G = !0, $o(!1), J("has-login-form"), I("mobile-passkey-recovery").hidden = !1, I("mobile-passkey-help").hidden = !0, I("mobile-passkey-signin").setAttribute("aria-label", "Try another Face ID / Passkey"), q("This passkey is no longer linked. Sign in below to reconnect Face ID.", !0), I("mobile-passkey-recovery").scrollIntoView?.({
		block: "center",
		behavior: "smooth"
	});
}
function rs() {
	W = !1, J("device-passkey-panel"), I("device-passkey-panel").querySelector("h3").textContent = G ? "Reconnect Face ID on this phone" : "Add a passkey for this device", I("device-passkey-panel").querySelector("p").textContent = G ? "Your account is verified. Add a new passkey to restore direct Face ID sign-in on this phone." : "This phone or computer does not have a passkey yet. Add one to sign in with Face ID, Windows Hello, or a fingerprint next time.", I("save-device-passkey").textContent = G ? "Bind Face ID again" : "Add a passkey", q("");
}
qo && (I("mobile-passkey-rebind").onclick = () => {
	H || (ns(), I("mobile-passkey-signin").hidden = !0, B?.email && !Ho.value && (Ho.value = B.email), Ho.focus?.());
});
function is() {
	try {
		return typeof localStorage > "u" || !B?.uid ? null : JSON.parse(localStorage.getItem("has-device-passkeys:" + B.uid) || "[]");
	} catch {
		return null;
	}
}
function as(e) {
	let t = is();
	if (e && t && !t.includes(e)) {
		t.push(e);
		try {
			localStorage.setItem("has-device-passkeys:" + B.uid, JSON.stringify(t));
		} catch {}
	}
}
function os(e = []) {
	let t = is();
	return !t || e.some((e) => t.includes(e));
}
var ss = new URLSearchParams(location.search).has("reauth"), cs = new URLSearchParams(location.search).get("security") === "passkeys";
function q(e, t = !1) {
	Go.textContent = e, Go.classList.toggle("has-login-error", t);
}
function J(e) {
	for (let t of [
		"has-login-form",
		"passkey-panel",
		"security-panel",
		"device-passkey-panel"
	]) I(t).hidden = t !== e;
	I("switch-account").hidden = e === "has-login-form";
}
var ls = t(navigator);
for (let e of ["passkey-name", "device-passkey-name"]) I(e).value = ls;
I("backup-name").placeholder = ls;
function us(e) {
	I("passkey-action").hidden = !1, K = {
		...K,
		...e
	}, K.deviceEnrollment = e.deviceEnrollment === !0, U = K.deviceEnrollment || !e.enrolled, J("passkey-panel"), I("passkey-title").textContent = K.deviceEnrollment ? "Create a passkey on this phone" : U ? "Create your passkey" : "Verify your passkey", I("passkey-description").textContent = K.deviceEnrollment ? "Your password is verified. Save a passkey on this phone using Face ID, fingerprint, or your device PIN. Your other passkeys will stay active." : U ? "After email and password, use Face ID, fingerprint, Windows Hello or a security key to protect your account." : "Confirm using your passkey with Face ID, fingerprint, Windows Hello or a security key.", I("passkey-action").textContent = U ? "Create a passkey" : "Continue with passkey", I("passkey-name-label").hidden = !U, I("passkey-action").disabled = U && !K.deviceEnrollment && !e.enrollmentApproved, I("factor-back").hidden = !K.emailCodeAvailable, I("passkey-authenticator-fallback")?.remove(), q(U && !K.deviceEnrollment && !e.enrollmentApproved ? "Contact your administrator to verify your employee identity and authorize first-time setup. No phone number is needed." : ""), Eo() || (I("passkey-action").disabled = !0, q("This browser cannot use passkeys. Use an updated browser. If you lost all passkeys, contact your administrator for an identity check and security reset.", !0));
}
function ds() {
	I("passkey-action").disabled = !Eo() || !(!U || K.deviceEnrollment || K.enrollmentApproved);
}
async function fs(e) {
	if (e.passkeyOperation === "create" && (e.name === "NotAllowedError" || [
		"PASSKEY_WAIT_TIMEOUT",
		"PASSKEY_WAIT_CANCELLED",
		"ERROR_CEREMONY_ABORTED"
	].includes(e.code) || e.cause?.name === "NotAllowedError")) {
		q("Passkey creation was cancelled or timed out. " + (/GSA\//i.test(navigator.userAgent || "") ? "Open HAS-Station directly in Safari, sign in with your email and password, then create the passkey again." : "Try again and allow your device’s passkey prompt. On iPhone, check your password and passkey provider settings. If you opened this page from an email link in a protected browser (for example Mimecast, with a “Time Remaining” timer), passkeys cannot work there: open Microsoft Edge or Chrome yourself, go to has-station.com and sign in again. You can also choose “Sign in with Verification Code” below."), !0);
		return;
	}
	if (e.code === "PASSKEY_WAIT_TIMEOUT" || e.code === "PASSKEY_WAIT_CANCELLED") {
		q(e.code === "PASSKEY_WAIT_TIMEOUT" ? "Your device did not finish the passkey request. Try again, or choose another sign-in method." : "Passkey request cancelled. Try again, or choose another sign-in method.", !0);
		return;
	}
	if (e.code === "PASSKEY_REAUTH_REQUIRED") {
		us({
			...K,
			enrolled: !0,
			recovery: !1
		}), q("Verify your passkey again to manage account security.");
		return;
	}
	if (e.code === "REAUTH_REQUIRED" || e.code === "PASSKEY_REQUIRED") return G && F ? ns() : (J("has-login-form"), q("Enter your email and password again, then verify your passkey.", !0));
	let t = e.name === "InvalidStateError" || e.code === "ERROR_AUTHENTICATOR_PREVIOUSLY_REGISTERED" || /previously registered|already registered/i.test(e.message || "");
	t && !G && K.enrolled ? (W = !1, us({
		...K,
		deviceEnrollment: !1
	}), q("A passkey is already saved. Tap Continue with passkey to verify it.")) : t ? (W = !1, q(G ? "Your phone still has the old passkey. Remove the outdated HAS-Station entry from your phone’s saved passwords/passkeys, then tap Bind Face ID again." : "A passkey for this account is already saved in the selected authenticator. You can continue, or choose another device to add a different passkey.")) : q(e.name === "NotAllowedError" || e.code === "ERROR_CEREMONY_ABORTED" || e.code === "ERROR_PASSTHROUGH_SEE_CAUSE" && e.cause?.name === "NotAllowedError" ? "Passkey verification was cancelled or timed out. Try again. If you lost all passkeys, contact your administrator for an identity check and security reset." : e.message || "Unable to verify. Please try again.", !0);
}
async function Y(e) {
	if (H) return;
	H = !0;
	let t = [...document.querySelectorAll("#device-passkey-panel button,#passkey-panel button,#security-panel button")], n = t.map((e) => e.disabled);
	t.forEach((e) => e.disabled = !0);
	try {
		await e();
	} catch (e) {
		await fs(e);
	} finally {
		H = !1, t.forEach((e, t) => e.disabled = n[t]), ds();
	}
}
async function ps() {
	let e = await Z("/credentials");
	J("security-panel");
	let t = e.credentials.length <= 1;
	I("passkey-list").replaceChildren(...e.credentials.map((e) => {
		let n = document.createElement("li"), r = document.createElement("span"), i = document.createElement("small"), a = document.createElement("button");
		return r.textContent = e.name, i.textContent = "Added " + new Date(e.created).toLocaleDateString() + (e.lastUsed ? " · Last used " + new Date(e.lastUsed).toLocaleDateString() : " · Not used yet"), a.type = "button", a.textContent = "Remove", a.className = "login-link", a.disabled = t, a.onclick = () => {
			window.confirm("Remove this passkey? Other signed-in devices will need to verify again.") && Y(async () => {
				await Z("/credentials/remove", { id: e.id }), await ps(), q("Passkey removed from HAS-Station. Saved copies on your devices will no longer sign in. Use another sign-in method to add a new passkey.");
			});
		}, n.append(r, i, a), n;
	}));
}
async function ms() {
	if (G) return rs();
	cs ? (await ps(), q("")) : W ? (W = !1, J("device-passkey-panel"), q("")) : X();
}
function hs(e, t) {
	return new Promise((n, r) => {
		let i = document.createElement("button");
		i.type = "button", i.className = "passkey-dialog-continue", i.textContent = "Continue with Face ID", R.before(i), q(""), Jo(), R.hidden = !1, R.onclick = () => {
			i.remove(), R.hidden = !0, R.onclick = null, Yo(), r(Object.assign(/* @__PURE__ */ Error("Cancelled"), { code: "PASSKEY_WAIT_CANCELLED" }));
		}, i.onclick = () => {
			i.remove(), q("Confirm in your iPhone’s passkey prompt…"), Xo(() => Po({ optionsJSON: e }), t).then(n, r);
		};
	});
}
async function gs(e, t = !1, n = !1, r = !1) {
	e ||= n ? "Security key" : t ? "Phone or other device" : ls;
	let i = r ? "/device/register" : "/register", a = await Z(i + "/options", {});
	F && !t && (a.options.authenticatorSelection = {
		...a.options.authenticatorSelection,
		authenticatorAttachment: "platform"
	}, a.options.hints = ["client-device"]), t && (a.options.authenticatorSelection = {
		...a.options.authenticatorSelection,
		authenticatorAttachment: "cross-platform"
	}, a.options.hints = n ? ["security-key"] : ["hybrid", "security-key"]);
	let o = t ? 12e4 : 6e4, s;
	try {
		s = F ? await hs(a.options, o) : await Xo(() => Po({ optionsJSON: a.options }), o);
	} catch (e) {
		throw e.passkeyOperation = "create", e;
	}
	let c = await Z(i + "/verify", {
		requestId: a.requestId,
		response: s,
		name: e
	});
	$o(!0), G = !1, K.deviceEnrollment = !1, qo && (I("mobile-passkey-recovery").hidden = !0, I("mobile-passkey-signin").hidden = !1, I("mobile-passkey-help").hidden = !1), as(c.credentialId), K = {
		...K,
		enrolled: !0,
		recovery: !1,
		requirePasskey: !1,
		credentialIds: [.../* @__PURE__ */ new Set([...K.credentialIds || [], c.credentialId])]
	}, W = !1, cs || I("security-panel") && !I("security-panel").hidden ? (await ps(), q("Passkey added.")) : X();
}
function _s() {
	let e = new URLSearchParams(location.search).get("next") || "/home";
	return /^\/(?:home|profile|admin|hr|qa|QA|has-(?:pbb(?:-[a-z-]+)?|form|report(?:-dashboard)?|checklist)|attendance-request|approval-workflow)(?:\.html)?(?:\?[^#]*)?$/.test(e) ? e : "/home";
}
function X() {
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
async function Z(e, t) {
	let n = await fetch("/auth-api" + e, {
		method: t === void 0 ? "GET" : "POST",
		headers: {
			Authorization: "Bearer " + await B.getIdToken(),
			...t === void 0 ? {} : { "Content-Type": "application/json" }
		},
		...t === void 0 ? {} : { body: JSON.stringify(t) }
	}), r = await n.json();
	if (!n.ok) throw Object.assign(Error(r.error || "Authentication failed. Please try again."), { code: r.code });
	if (r.customToken) {
		let e = V;
		V = !0;
		try {
			B = (await ki(z, r.customToken)).user;
		} finally {
			V = e;
		}
	}
	return r;
}
var vs = /* @__PURE__ */ new Map(), ys = 6e4;
async function bs(e = B) {
	if (!e) return;
	let t = I("verify-email"), n = "has-email-verification:" + e.uid + ":" + (e.email || ""), r = vs.get(n);
	if (r?.pending) return r.pending;
	let i = r?.sentAt || 0;
	try {
		i = Math.max(i, Number(sessionStorage.getItem(n)) || 0);
	} catch {}
	if (t.hidden = !1, t.textContent = "Resend verification email", Date.now() - i < ys) {
		q("Verification email already sent. Check your inbox and spam folder, then sign in again. Please wait a minute before resending.");
		return;
	}
	t.disabled = !0, q("Sending verification email…");
	let a = {
		sentAt: i,
		pending: null
	};
	return vs.set(n, a), a.pending = (async () => {
		try {
			let t = await fetch("/login-support-api/verification", {
				method: "POST",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({ email: e.email })
			}), r = await t.json();
			if (!t.ok) throw Object.assign(Error(r.error || "Unable to send verification email."), { code: t.status === 429 ? "auth/too-many-requests" : "VERIFICATION_SEND_FAILED" });
			a.sentAt = Date.now();
			try {
				sessionStorage.setItem(n, String(a.sentAt));
			} catch {}
			B?.uid === e.uid && q("Verification email sent. Check your inbox and spam folder, then sign in again.");
		} catch (t) {
			if (t.code === "auth/too-many-requests") {
				a.sentAt = Date.now();
				try {
					sessionStorage.setItem(n, String(a.sentAt));
				} catch {}
			}
			B?.uid === e.uid && q(t.code === "auth/too-many-requests" ? "Too many email requests. Please wait before trying again." : "Unable to send verification email. Tap Resend verification email to try again.", !0);
		} finally {
			a.pending = null, t.disabled = !1;
		}
	})(), a.pending;
}
async function xs(e) {
	B = e;
	try {
		let e = await Z("/status");
		if (I("verify-email").hidden = !0, e.passwordOnly && e.verified) return X();
		if (G && !e.needsReauthentication && (K = {
			...K,
			...e
		}, e.verified)) return rs();
		if (K = {
			...K,
			...e
		}, e.verified && ss && !e.recentPasskey) {
			us({
				...e,
				enrolled: !0
			});
			return;
		}
		if (e.verified && !cs) return X();
		if (F && (!e.enrolled || G || !os(e.credentialIds || [])) && e.passwordEnrollmentAllowed && !e.verified && !e.needsReauthentication) {
			us({
				...e,
				deviceEnrollment: !0
			});
			return;
		}
		if (!V && await ts()) return;
		if (e.needsReauthentication) {
			J("has-login-form"), q("Enter your email and password again to continue.");
			return;
		}
		e.verified && !e.recentPasskey ? us({
			...e,
			enrolled: !0
		}) : e.verified ? (await ps(), q("")) : us(e);
	} catch (t) {
		if (I("verify-email").hidden = t.code !== "EMAIL_VERIFICATION_REQUIRED", t.code === "EMAIL_VERIFICATION_REQUIRED") {
			J("has-login-form"), await bs(e);
			return;
		}
		throw t;
	}
}
async function Ss(e = !1) {
	if (!H && z) {
		H = V = !0, I("mobile-passkey-signin").disabled = !0, I("mobile-passkey-signin").setAttribute("aria-busy", "true"), Wo.disabled = !0, q("Confirm with Face ID or your phone’s passkey…");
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
			let n = await Xo(() => zo({ optionsJSON: t.options })), r = await e("verify", {
				requestId: t.requestId,
				response: n
			}), i = await ki(z, r.customToken);
			$o(!0), G = !1, I("mobile-passkey-recovery").hidden = !0, await xs(i.user);
		} catch (t) {
			if (t.code === "PASSKEY_NOT_REGISTERED") {
				ns();
				return;
			}
			let n = t.name === "NotAllowedError" || /CANCEL|ABORT/i.test(t.code || "");
			e && (n || t.name === "SecurityError" || t.name === "InvalidStateError") ? q("Tap the Face ID icon to sign in, or use your password below.") : q(n ? "Passkey sign-in was cancelled. Try again or sign in below." : t.message || "Unable to sign in. Use your password below to add a passkey for this phone.", !0);
		} finally {
			H = V = !1, document.getElementById("mobile-passkey-signin").disabled = !1, document.getElementById("mobile-passkey-signin").removeAttribute("aria-busy"), Wo.disabled = !1;
		}
	}
}
qo && (I("mobile-passkey-signin").onclick = () => Ss(), document.addEventListener("visibilitychange", () => {
	document.visibilityState === "visible" && !B && ts();
}));
var Q = document.createElement("dialog");
Q.id = "email-code-dialog", Q.setAttribute("aria-labelledby", "email-code-title"), Q.innerHTML = "<form method=\"dialog\" id=\"email-code-form\" novalidate><div class=\"passkey-dialog-icon\" aria-hidden=\"true\"><svg viewBox=\"0 0 32 32\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.8\"><rect x=\"5\" y=\"8\" width=\"22\" height=\"16\" rx=\"3\"/><path d=\"m6 10 10 7 10-7\"/></svg></div><h2 id=\"email-code-title\">Enter verification code</h2><p id=\"email-code-description\"></p><input id=\"email-code\" inputmode=\"numeric\" autocomplete=\"one-time-code\" maxlength=\"6\" placeholder=\"000000\" aria-label=\"6-digit verification code\"><p id=\"email-code-status\" role=\"status\" aria-live=\"polite\"></p><div class=\"passkey-dialog-actions\"><button type=\"submit\" class=\"passkey-dialog-continue\" id=\"email-code-verify\">Verify and sign in</button><button type=\"button\" class=\"passkey-dialog-cancel\" id=\"email-code-resend\">Send a new code</button><button type=\"button\" class=\"email-code-close\" id=\"email-code-cancel\">Cancel</button></div></form>", document.body.append(Q);
var Cs = !1, $ = (e, t = !1) => {
	I("email-code-status").textContent = e, I("email-code-status").classList.toggle("has-login-error", t);
};
function ws() {
	I("email-code-description").textContent = "We sent a 6-digit code to " + (B?.email || "your email") + ". It can take a minute to arrive. Check spam too.", I("email-code").value = "", Q.open || (Q.showModal ? Q.showModal() : Q.setAttribute("open", "")), I("email-code").focus();
}
function Ts() {
	Q.close ? Q.close() : Q.removeAttribute("open"), $("");
}
async function Es(e) {
	if (Cs) return;
	Cs = !0;
	let t = [...Q.querySelectorAll("button")];
	t.forEach((e) => e.disabled = !0);
	try {
		await e();
	} catch (e) {
		e.code === "REAUTH_REQUIRED" || e.code === "PASSKEY_REQUIRED" ? (Ts(), J("has-login-form"), q("Enter your email and password again, then request a new code.", !0)) : $(e.message || "Unable to verify. Please try again.", !0);
	} finally {
		Cs = !1, t.forEach((e) => e.disabled = !1);
	}
}
I("factor-back").onclick = () => Y(async () => {
	try {
		await Z("/email-code/send", {}), $("");
	} catch (e) {
		if (e.code !== "EMAIL_CODE_RATE_LIMIT") throw e;
		ws(), $(e.message, !0);
		return;
	}
	q(""), ws();
}), I("email-code").addEventListener("input", () => {
	I("email-code").value = I("email-code").value.replace(/\D/g, "").slice(0, 6);
}), I("email-code-form").addEventListener("submit", (e) => {
	e.preventDefault(), Es(async () => {
		let e = I("email-code").value.replace(/\D/g, "");
		e.length === 6 ? ($("Verifying…"), await Z("/email-code/verify", { code: e }), Ts(), X()) : ($("Enter the 6-digit code from your email.", !0), I("email-code").focus());
	});
}), I("email-code-resend").onclick = () => Es(async () => {
	await Z("/email-code/send", {}), I("email-code").value = "", $("A new code was sent."), I("email-code").focus();
}), I("email-code-cancel").onclick = () => Ts(), I("passkey-action").onclick = () => Y(async () => {
	if (q(U ? "Follow your device instructions to create a passkey…" : "Confirm on your device…"), U) return gs(I("passkey-name").value.trim() || (F ? "My phone" : ""), !1, !1, K.deviceEnrollment);
	let e = await Z("/authenticate/options", {});
	e.options.hints = ["client-device"];
	let t = await Xo(() => zo({ optionsJSON: e.options }));
	await Z("/authenticate/verify", {
		requestId: e.requestId,
		response: t
	}), t?.id && as(t.id), K = {
		...K,
		recentPasskey: !0
	}, t?.id && is() && !is().includes(t.id) && (W = !0), await ms();
}), I("add-security-key").onclick = () => Y(() => gs(I("backup-name").value.trim() || "Backup security key", !0, !0)), I("add-other-passkey").onclick = () => Y(async () => {
	q("On this computer, choose another device in the system prompt. Scan the computer QR code with your phone, keep Bluetooth on, and save the passkey on your phone."), await gs(I("backup-name").value.trim() || "Phone or other device", !0);
}), I("add-passkey").onclick = () => Y(() => gs(I("backup-name").value.trim())), I("save-device-passkey").onclick = () => Y(() => gs(I("device-passkey-name").value.trim())), I("skip-device-passkey").onclick = () => {
	W = !1, X();
}, I("security-continue").onclick = X, I("switch-account").onclick = () => Y(async () => {
	Qo = !0, await Z("/logout", {}), await Ii(z), B = null, J("has-login-form"), q("");
}), Ko.onclick = () => {
	let e = Uo.type === "password";
	Uo.type = e ? "text" : "password", Ko.textContent = e ? "Hide" : "Show", Ko.setAttribute("aria-pressed", String(e)), Ko.setAttribute("aria-label", e ? "Hide password" : "Show password");
}, Vo.onsubmit = async (e) => {
	if (e.preventDefault(), !H && z) {
		H = V = !0, Wo.disabled = !0, q("Checking sign-in…");
		try {
			await xs((await ji(z, await Bo(Ho.value.trim()), Uo.value)).user);
		} catch (e) {
			q(e.code === "auth/too-many-requests" ? "Too many attempts. Please wait and try again." : e.code?.startsWith("auth/") ? "Unable to sign in. Check your email and password." : e.message, !0);
		} finally {
			Uo.value = "", H = V = !1, Wo.disabled = !1;
		}
	}
}, I("verify-email").onclick = () => bs();
try {
	let e = await fetch("/__/firebase/init.json");
	if (!e.ok) throw Error("Configuration unavailable");
	z = Co(Xt(await e.json())), await Mi(z, Wi), Wo.disabled = !1, q(""), qo && (I("mobile-passkey-signin").disabled = !1), Fi(z, (e) => {
		e && !V ? xs(e).catch(async (e) => {
			await ts() || q(e.message, !0);
		}) : e || (B = null, J("has-login-form"), I("verify-email").hidden = !0, Wo.disabled = !1, V || ts());
	});
} catch {
	q("Unable to connect. Please reload and try again.", !0);
}
