// recovery-admin-row/src/passkey-ceremony.js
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
// recovery-admin-row/src/device-passkey-name.js
function t(e = globalThis.navigator || {}) {
	let t = String(e.userAgent || ""), n = /iPad/i.test(t) || /Macintosh/i.test(t) && Number(e.maxTouchPoints) > 1 ? "iPad" : /iPhone/i.test(t) ? "iPhone" : /Android/i.test(t) ? "Android" : /Windows/i.test(t) ? "Windows" : /Mac/i.test(t) ? "Mac" : /CrOS/i.test(t) ? "Chromebook" : /Linux/i.test(t) ? "Linux" : "This device", r = /Edg(?:A|iOS)?\//i.test(t) ? "Edge" : /SamsungBrowser\//i.test(t) ? "Samsung Internet" : /Firefox\/|FxiOS\//i.test(t) ? "Firefox" : /Chrome\/|CriOS\//i.test(t) ? "Chrome" : /Safari\//i.test(t) ? "Safari" : "";
	return r ? `${n} · ${r}` : n;
}
// ../../HAS-STATION/node_modules/@firebase/util/dist/postinstall.mjs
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
}, p = () => {
	try {
		return n() || d() || f() || ee();
	} catch (e) {
		console.info(`Unable to get __FIREBASE_DEFAULTS__ due to: ${e}`);
		return;
	}
}, te = (e) => p()?.emulatorHosts?.[e], ne = () => p()?.config, re = (e) => p()?.[`_${e}`], ie = class {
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
function ae() {
	return typeof window < "u" && !!(window.cordova || window.phonegap || window.PhoneGap) && /ios|iphone|ipod|ipad|android|blackberry|iemobile/i.test(m());
}
function oe() {
	return typeof navigator < "u" && navigator.userAgent === "Cloudflare-Workers";
}
function se() {
	let e = typeof chrome == "object" ? chrome.runtime : typeof browser == "object" ? browser.runtime : void 0;
	return typeof e == "object" && e.id !== void 0;
}
function ce() {
	return typeof navigator == "object" && navigator.product === "ReactNative";
}
function le() {
	let e = m();
	return e.indexOf("MSIE ") >= 0 || e.indexOf("Trident/") >= 0;
}
function ue() {
	try {
		return typeof indexedDB == "object";
	} catch {
		return !1;
	}
}
function de() {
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
var fe = "FirebaseError", h = class e extends Error {
	constructor(t, n, r) {
		super(n), this.code = t, this.customData = r, this.name = fe, Object.setPrototypeOf(this, e.prototype), Error.captureStackTrace && Error.captureStackTrace(this, pe.prototype.create);
	}
}, pe = class {
	constructor(e, t, n) {
		this.service = e, this.serviceName = t, this.errors = n;
	}
	create(e, ...t) {
		let n = t[0] || {}, r = `${this.service}/${e}`, i = this.errors[e], a = i ? me(i, n) : "Error";
		return new h(r, `${this.serviceName}: ${a} (${r}).`, n);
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
function ge(e, t) {
	if (e === t) return !0;
	let n = Object.keys(e), r = Object.keys(t);
	for (let i of n) {
		if (!r.includes(i)) return !1;
		let n = e[i], a = t[i];
		if (_e(n) && _e(a)) {
			if (!ge(n, a)) return !1;
		} else if (n !== a) return !1;
	}
	for (let e of r) if (!n.includes(e)) return !1;
	return !0;
}
function _e(e) {
	return typeof e == "object" && !!e;
}
function ve(e) {
	let t = [];
	for (let [n, r] of Object.entries(e)) Array.isArray(r) ? r.forEach((e) => {
		t.push(encodeURIComponent(n) + "=" + encodeURIComponent(e));
	}) : t.push(encodeURIComponent(n) + "=" + encodeURIComponent(r));
	return t.length ? "&" + t.join("&") : "";
}
function ye(e) {
	let t = {};
	return e.replace(/^\?/, "").split("&").forEach((e) => {
		if (e) {
			let [n, r] = e.split("=");
			t[decodeURIComponent(n)] = decodeURIComponent(r);
		}
	}), t;
}
function be(e) {
	let t = e.indexOf("?");
	if (!t) return "";
	let n = e.indexOf("#", t);
	return e.substring(t, n > 0 ? n : void 0);
}
function xe(e, t) {
	let n = new Se(e, t);
	return n.subscribe.bind(n);
}
var Se = class {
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
		r = Ce(e, [
			"next",
			"error",
			"complete"
		]) ? e : {
			next: e,
			error: t,
			complete: n
		}, r.next === void 0 && (r.next = we), r.error === void 0 && (r.error = we), r.complete === void 0 && (r.complete = we);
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
function Ce(e, t) {
	if (typeof e != "object" || !e) return !1;
	for (let n of t) if (n in e && typeof e[n] == "function") return !0;
	return !1;
}
function we() {}
function g(e) {
	return e && e._delegate ? e._delegate : e;
}
function Te(e) {
	try {
		return (e.startsWith("http://") || e.startsWith("https://") ? new URL(e).hostname : e).endsWith(".cloudworkstations.dev");
	} catch {
		return !1;
	}
}
async function Ee(e) {
	return (await fetch(e, { credentials: "include" })).ok;
}
// ../../HAS-STATION/node_modules/@firebase/component/dist/esm/index.esm.js
var De = class {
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
}, _ = "[DEFAULT]", Oe = class {
	constructor(e, t) {
		this.name = e, this.container = t, this.component = null, this.instances = /* @__PURE__ */ new Map(), this.instancesDeferred = /* @__PURE__ */ new Map(), this.instancesOptions = /* @__PURE__ */ new Map(), this.onInitCallbacks = /* @__PURE__ */ new Map();
	}
	get(e) {
		let t = this.normalizeInstanceIdentifier(e);
		if (!this.instancesDeferred.has(t)) {
			let e = new ie();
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
			if (Ae(e)) try {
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
			instanceIdentifier: ke(e),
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
function ke(e) {
	return e === _ ? void 0 : e;
}
function Ae(e) {
	return e.instantiationMode === "EAGER";
}
var je = class {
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
		let t = new Oe(e, this);
		return this.providers.set(e, t), t;
	}
	getProviders() {
		return Array.from(this.providers.values());
	}
}, Me = [], v;
(function(e) {
	e[e.DEBUG = 0] = "DEBUG", e[e.VERBOSE = 1] = "VERBOSE", e[e.INFO = 2] = "INFO", e[e.WARN = 3] = "WARN", e[e.ERROR = 4] = "ERROR", e[e.SILENT = 5] = "SILENT";
})(v ||= {});
var Ne = {
	debug: v.DEBUG,
	verbose: v.VERBOSE,
	info: v.INFO,
	warn: v.WARN,
	error: v.ERROR,
	silent: v.SILENT
}, Pe = v.INFO, Fe = {
	[v.DEBUG]: "log",
	[v.VERBOSE]: "log",
	[v.INFO]: "info",
	[v.WARN]: "warn",
	[v.ERROR]: "error"
}, Ie = (e, t, ...n) => {
	if (t < e.logLevel) return;
	let r = (/* @__PURE__ */ new Date()).toISOString(), i = Fe[t];
	if (i) console[i](`[${r}]  ${e.name}:`, ...n);
	else throw Error(`Attempted to log a message with an invalid logType (value: ${t})`);
}, Le = class {
	constructor(e) {
		this.name = e, this._logLevel = Pe, this._logHandler = Ie, this._userLogHandler = null, Me.push(this);
	}
	get logLevel() {
		return this._logLevel;
	}
	set logLevel(e) {
		if (!(e in v)) throw TypeError(`Invalid value "${e}" assigned to \`logLevel\``);
		this._logLevel = e;
	}
	setLogLevel(e) {
		this._logLevel = typeof e == "string" ? Ne[e] : e;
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
}, Re = (e, t) => t.some((t) => e instanceof t), ze, Be;
function Ve() {
	return ze ||= [
		IDBDatabase,
		IDBObjectStore,
		IDBIndex,
		IDBCursor,
		IDBTransaction
	];
}
function He() {
	return Be ||= [
		IDBCursor.prototype.advance,
		IDBCursor.prototype.continue,
		IDBCursor.prototype.continuePrimaryKey
	];
}
var Ue = /* @__PURE__ */ new WeakMap(), We = /* @__PURE__ */ new WeakMap(), Ge = /* @__PURE__ */ new WeakMap(), Ke = /* @__PURE__ */ new WeakMap(), qe = /* @__PURE__ */ new WeakMap();
function Je(e) {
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
		t instanceof IDBCursor && Ue.set(t, e);
	}).catch(() => {}), qe.set(t, e), t;
}
function Ye(e) {
	if (We.has(e)) return;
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
	We.set(e, t);
}
var Xe = {
	get(e, t, n) {
		if (e instanceof IDBTransaction) {
			if (t === "done") return We.get(e);
			if (t === "objectStoreNames") return e.objectStoreNames || Ge.get(e);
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
function Ze(e) {
	Xe = e(Xe);
}
function Qe(e) {
	return e === IDBDatabase.prototype.transaction && !("objectStoreNames" in IDBTransaction.prototype) ? function(t, ...n) {
		let r = e.call(et(this), t, ...n);
		return Ge.set(r, t.sort ? t.sort() : [t]), y(r);
	} : He().includes(e) ? function(...t) {
		return e.apply(et(this), t), y(Ue.get(this));
	} : function(...t) {
		return y(e.apply(et(this), t));
	};
}
function $e(e) {
	return typeof e == "function" ? Qe(e) : (e instanceof IDBTransaction && Ye(e), Re(e, Ve()) ? new Proxy(e, Xe) : e);
}
function y(e) {
	if (e instanceof IDBRequest) return Je(e);
	if (Ke.has(e)) return Ke.get(e);
	let t = $e(e);
	return t !== e && (Ke.set(e, t), qe.set(t, e)), t;
}
var et = (e) => qe.get(e);
// ../../HAS-STATION/node_modules/idb/build/index.js
function tt(e, t, { blocked: n, upgrade: r, blocking: i, terminated: a } = {}) {
	let o = indexedDB.open(e, t), s = y(o);
	return r && o.addEventListener("upgradeneeded", (e) => {
		r(y(o.result), e.oldVersion, e.newVersion, y(o.transaction), e);
	}), n && o.addEventListener("blocked", (e) => n(e.oldVersion, e.newVersion, e)), s.then((e) => {
		a && e.addEventListener("close", () => a()), i && e.addEventListener("versionchange", (e) => i(e.oldVersion, e.newVersion, e));
	}).catch(() => {}), s;
}
var nt = [
	"get",
	"getKey",
	"getAll",
	"getAllKeys",
	"count"
], rt = [
	"put",
	"add",
	"delete",
	"clear"
], it = /* @__PURE__ */ new Map();
function at(e, t) {
	if (!(e instanceof IDBDatabase && !(t in e) && typeof t == "string")) return;
	if (it.get(t)) return it.get(t);
	let n = t.replace(/FromIndex$/, ""), r = t !== n, i = rt.includes(n);
	if (!(n in (r ? IDBIndex : IDBObjectStore).prototype) || !(i || nt.includes(n))) return;
	let a = async function(e, ...t) {
		let a = this.transaction(e, i ? "readwrite" : "readonly"), o = a.store;
		return r && (o = o.index(t.shift())), (await Promise.all([o[n](...t), i && a.done]))[0];
	};
	return it.set(t, a), a;
}
Ze((e) => ({
	...e,
	get: (t, n, r) => at(t, n) || e.get(t, n, r),
	has: (t, n) => !!at(t, n) || e.has(t, n)
}));
// ../../HAS-STATION/node_modules/@firebase/app/dist/esm/index.esm.js
var ot = class {
	constructor(e) {
		this.container = e;
	}
	getPlatformInfoString() {
		return this.container.getProviders().map((e) => {
			if (st(e)) {
				let t = e.getImmediate();
				return `${t.library}/${t.version}`;
			}
			return null;
		}).filter((e) => e).join(" ");
	}
};
function st(e) {
	return e.getComponent()?.type === "VERSION";
}
var ct = "@firebase/app", lt = "0.16.5", b = new Le("@firebase/app"), ut = "@firebase/app-compat", dt = "@firebase/analytics-compat", ft = "@firebase/analytics", pt = "@firebase/app-check-compat", mt = "@firebase/app-check", ht = "@firebase/auth", gt = "@firebase/auth-compat", _t = "@firebase/crashlytics", vt = "@firebase/database", yt = "@firebase/data-connect", bt = "@firebase/database-compat", xt = "@firebase/functions", St = "@firebase/functions-compat", Ct = "@firebase/installations", wt = "@firebase/installations-compat", Tt = "@firebase/messaging", Et = "@firebase/messaging-compat", Dt = "@firebase/performance", Ot = "@firebase/performance-compat", kt = "@firebase/remote-config", At = "@firebase/remote-config-compat", jt = "@firebase/storage", Mt = "@firebase/storage-compat", Nt = "@firebase/firestore", Pt = "@firebase/ai", Ft = "@firebase/firestore-compat", It = "firebase", Lt = "13.2.0", Rt = "[DEFAULT]", zt = {
	[ct]: "fire-core",
	[ut]: "fire-core-compat",
	[ft]: "fire-analytics",
	[dt]: "fire-analytics-compat",
	[mt]: "fire-app-check",
	[pt]: "fire-app-check-compat",
	[ht]: "fire-auth",
	[gt]: "fire-auth-compat",
	[_t]: "fire-cls",
	[vt]: "fire-rtdb",
	[yt]: "fire-data-connect",
	[bt]: "fire-rtdb-compat",
	[xt]: "fire-fn",
	[St]: "fire-fn-compat",
	[Ct]: "fire-iid",
	[wt]: "fire-iid-compat",
	[Tt]: "fire-fcm",
	[Et]: "fire-fcm-compat",
	[Dt]: "fire-perf",
	[Ot]: "fire-perf-compat",
	[kt]: "fire-rc",
	[At]: "fire-rc-compat",
	[jt]: "fire-gcs",
	[Mt]: "fire-gcs-compat",
	[Nt]: "fire-fst",
	[Ft]: "fire-fst-compat",
	[Pt]: "fire-vertex",
	"fire-js": "fire-js",
	[It]: "fire-js-all"
}, Bt = /* @__PURE__ */ new Map(), Vt = /* @__PURE__ */ new Map(), Ht = /* @__PURE__ */ new Map();
function Ut(e, t) {
	try {
		e.container.addComponent(t);
	} catch (n) {
		b.debug(`Component ${t.name} failed to register with FirebaseApp ${e.name}`, n);
	}
}
function Wt(e) {
	let t = e.name;
	if (Ht.has(t)) return b.debug(`There were multiple attempts to register component ${t}.`), !1;
	Ht.set(t, e);
	for (let t of Bt.values()) Ut(t, e);
	for (let t of Vt.values()) Ut(t, e);
	return !0;
}
function Gt(e, t) {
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
}), Kt = class {
	constructor(e, t, n) {
		this._isDeleted = !1, this._options = { ...e }, this._config = { ...t }, this._name = t.name, this._automaticDataCollectionEnabled = t.automaticDataCollectionEnabled, this._container = n, this.container.addComponent(new De("app", () => this, "PUBLIC"));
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
}, qt = Lt;
function Jt(e, t = {}) {
	let n = e;
	typeof t != "object" && (t = { name: t });
	let r = {
		name: Rt,
		automaticDataCollectionEnabled: !0,
		...t
	}, i = r.name;
	if (typeof i != "string" || !i) throw S.create("bad-app-name", { appName: String(i) });
	if (n ||= ne(), !n) throw S.create("no-options");
	let a = Bt.get(i);
	if (a) {
		if (!ge(n, a.options)) throw S.create("duplicate-app", {
			appName: i,
			mismatchedParam: "options",
			oldValue: JSON.stringify(a.options),
			newValue: JSON.stringify(n)
		});
		if (ge(r, a.config)) return a;
		throw S.create("duplicate-app", {
			appName: i,
			mismatchedParam: "config",
			oldValue: JSON.stringify(a.config),
			newValue: JSON.stringify(r)
		});
	}
	let o = new je(i);
	for (let e of Ht.values()) o.addComponent(e);
	let s = new Kt(n, r, o);
	return Bt.set(i, s), s;
}
function Yt(e = Rt) {
	let t = Bt.get(e);
	if (!t && e === "[DEFAULT]" && ne()) return Jt();
	if (!t) throw S.create("no-app", { appName: e });
	return t;
}
function Xt(e, t, n) {
	let r = zt[e] ?? e;
	n && (r += `-${n}`);
	let i = r.match(/\s|\//), a = t.match(/\s|\//);
	if (i || a) {
		let e = [`Unable to register library "${r}" with version "${t}":`];
		i && e.push(`library name "${r}" contains illegal characters (whitespace or "/")`), i && a && e.push("and"), a && e.push(`version name "${t}" contains illegal characters (whitespace or "/")`), b.warn(e.join(" "));
	} else Wt(new De(`${r}-version`, () => ({
		library: r,
		version: t
	}), "VERSION"));
}
var Zt = "firebase-heartbeat-database", Qt = 1, $t = "firebase-heartbeat-store", en = null;
function tn() {
	return en ||= tt(Zt, Qt, { upgrade: (e, t) => {
		if (t === 0) try {
			e.createObjectStore($t);
		} catch (e) {
			console.warn(e);
		}
	} }).catch((e) => {
		throw S.create("idb-open", { originalErrorMessage: e.message });
	}), en;
}
async function nn(e) {
	try {
		let t = (await tn()).transaction($t), n = await t.objectStore($t).get(an(e));
		return await t.done, n;
	} catch (e) {
		if (e instanceof h) b.warn(e.message);
		else {
			let t = S.create("idb-get", { originalErrorMessage: e?.message });
			b.warn(t.message);
		}
	}
}
async function rn(e, t) {
	try {
		let n = (await tn()).transaction($t, "readwrite");
		await n.objectStore($t).put(t, an(e)), await n.done;
	} catch (e) {
		if (e instanceof h) b.warn(e.message);
		else {
			let t = S.create("idb-set", { originalErrorMessage: e?.message });
			b.warn(t.message);
		}
	}
}
function an(e) {
	return `${e.name}!${e.options.appId}`;
}
var on = 1024, sn = 30, cn = class {
	constructor(e) {
		this.container = e, this._heartbeatsCache = null;
		let t = this.container.getProvider("app").getImmediate();
		this._storage = new dn(t), this._heartbeatsCachePromise = this._storage.read().then((e) => (this._heartbeatsCache = e, e));
	}
	async triggerHeartbeat() {
		try {
			let e = this.container.getProvider("platform-logger").getImmediate().getPlatformInfoString(), t = ln();
			if (this._heartbeatsCache?.heartbeats == null && (this._heartbeatsCache = await this._heartbeatsCachePromise, this._heartbeatsCache?.heartbeats == null) || this._heartbeatsCache.lastSentHeartbeatDate === t || this._heartbeatsCache.heartbeats.some((e) => e.date === t)) return;
			if (this._heartbeatsCache.heartbeats.push({
				date: t,
				agent: e
			}), this._heartbeatsCache.heartbeats.length > sn) {
				let e = pn(this._heartbeatsCache.heartbeats);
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
			let e = ln(), { heartbeatsToSend: t, unsentEntries: n } = un(this._heartbeatsCache.heartbeats), r = c(JSON.stringify({
				version: 2,
				heartbeats: t
			}));
			return this._heartbeatsCache.lastSentHeartbeatDate = e, n.length > 0 ? (this._heartbeatsCache.heartbeats = n, await this._storage.overwrite(this._heartbeatsCache)) : (this._heartbeatsCache.heartbeats = [], this._storage.overwrite(this._heartbeatsCache)), r;
		} catch (e) {
			return b.warn(e), "";
		}
	}
};
function ln() {
	return (/* @__PURE__ */ new Date()).toISOString().substring(0, 10);
}
function un(e, t = on) {
	let n = [], r = e.slice();
	for (let i of e) {
		let e = n.find((e) => e.agent === i.agent);
		if (!e) {
			if (n.push({
				agent: i.agent,
				dates: [i.date]
			}), fn(n) > t) {
				n.pop();
				break;
			}
		} else if (e.dates.push(i.date), fn(n) > t) {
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
var dn = class {
	constructor(e) {
		this.app = e, this._canUseIndexedDBPromise = this.runIndexedDBEnvironmentCheck();
	}
	async runIndexedDBEnvironmentCheck() {
		return ue() ? de().then(() => !0).catch(() => !1) : !1;
	}
	async read() {
		if (await this._canUseIndexedDBPromise) {
			let e = await nn(this.app);
			return e?.heartbeats ? e : { heartbeats: [] };
		}
		return { heartbeats: [] };
	}
	async overwrite(e) {
		if (await this._canUseIndexedDBPromise) {
			let t = await this.read();
			return rn(this.app, {
				lastSentHeartbeatDate: e.lastSentHeartbeatDate ?? t.lastSentHeartbeatDate,
				heartbeats: e.heartbeats
			});
		}
	}
	async add(e) {
		if (await this._canUseIndexedDBPromise) {
			let t = await this.read();
			return rn(this.app, {
				lastSentHeartbeatDate: e.lastSentHeartbeatDate ?? t.lastSentHeartbeatDate,
				heartbeats: [...t.heartbeats, ...e.heartbeats]
			});
		}
	}
};
function fn(e) {
	return c(JSON.stringify({
		version: 2,
		heartbeats: e
	})).length;
}
function pn(e) {
	if (e.length === 0) return -1;
	let t = 0, n = e[0].date;
	for (let r = 1; r < e.length; r++) e[r].date < n && (n = e[r].date, t = r);
	return t;
}
function mn(e) {
	Wt(new De("platform-logger", (e) => new ot(e), "PRIVATE")), Wt(new De("heartbeat", (e) => new cn(e), "PRIVATE")), Xt(ct, lt, e), Xt(ct, lt, "esm2020"), Xt("fire-js", "");
}
// ../../HAS-STATION/node_modules/firebase/app/dist/esm/index.esm.js
mn(""), Xt("firebase", "13.2.0", "app");
// ../../HAS-STATION/node_modules/@firebase/auth/dist/esm/index-Bz2J43nW.js
function hn() {
	return { "dependent-sdk-initialized-before-auth": "Another Firebase SDK was initialized and is trying to use Auth before Auth is initialized. Please be sure to call `initializeAuth` or `getAuth` before starting any other Firebase SDK." };
}
var gn = hn, _n = new pe("auth", "Firebase", hn()), vn = new Le("@firebase/auth");
function yn(e, ...t) {
	vn.logLevel <= v.WARN && vn.warn(`Auth (${qt}): ${e}`, ...t);
}
function bn(e, ...t) {
	vn.logLevel <= v.ERROR && vn.error(`Auth (${qt}): ${e}`, ...t);
}
function C(e, ...t) {
	throw Sn(e, ...t);
}
function w(e, ...t) {
	return Sn(e, ...t);
}
function xn(e, t, n) {
	return new pe("auth", "Firebase", {
		...gn(),
		[t]: n
	}).create(t, { appName: e.name });
}
function T(e) {
	return xn(e, "operation-not-supported-in-this-environment", "Operations that alter the current user are not supported in conjunction with FirebaseServerApp");
}
function Sn(e, ...t) {
	if (typeof e != "string") {
		let n = t[0], r = [...t.slice(1)];
		return r[0] && (r[0].appName = e.name), e._errorFactory.create(n, ...r);
	}
	return _n.create(e, ...t);
}
function E(e, t, ...n) {
	if (!e) throw Sn(t, ...n);
}
function D(e) {
	let t = "INTERNAL ASSERTION FAILED: " + e;
	throw bn(t), Error(t);
}
function O(e, t) {
	e || D(t);
}
function Cn() {
	return typeof self < "u" && self.location?.href || "";
}
function wn() {
	return Tn() === "http:" || Tn() === "https:";
}
function Tn() {
	return typeof self < "u" && self.location?.protocol || null;
}
function En() {
	return typeof navigator < "u" && navigator && "onLine" in navigator && typeof navigator.onLine == "boolean" && (wn() || se() || "connection" in navigator) ? navigator.onLine : !0;
}
function Dn() {
	if (typeof navigator > "u") return null;
	let e = navigator;
	return e.languages && e.languages[0] || e.language || null;
}
var On = class {
	constructor(e, t) {
		this.shortDelay = e, this.longDelay = t, O(t > e, "Short delay should be less than long delay!"), this.isMobile = ae() || ce();
	}
	get() {
		return En() ? this.isMobile ? this.longDelay : this.shortDelay : Math.min(5e3, this.shortDelay);
	}
};
function kn(e, t) {
	O(e.emulator, "Emulator should always be set here");
	let { url: n } = e.emulator;
	return t ? `${n}${t.startsWith("/") ? t.slice(1) : t}` : n;
}
var An = class {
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
}, jn = {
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
}, Mn = [
	"/v1/accounts:signInWithCustomToken",
	"/v1/accounts:signInWithEmailLink",
	"/v1/accounts:signInWithIdp",
	"/v1/accounts:signInWithPassword",
	"/v1/accounts:signInWithPhoneNumber",
	"/v1/token"
], Nn = new On(3e4, 6e4);
function k(e, t) {
	return e.tenantId && !t.tenantId ? {
		...t,
		tenantId: e.tenantId
	} : t;
}
async function A(e, t, n, r, i = {}) {
	return Pn(e, i, async () => {
		let i = {}, a = {};
		r && (t === "GET" ? a = r : i = { body: JSON.stringify(r) });
		let o = ve({
			...a,
			key: e.config.apiKey
		}).slice(1), s = await e._getAdditionalHeaders();
		s["Content-Type"] = "application/json", e.languageCode && (s["X-Firebase-Locale"] = e.languageCode);
		let c = {
			method: t,
			headers: s,
			...i
		};
		return oe() || (c.referrerPolicy = "strict-origin-when-cross-origin"), e.emulatorConfig && Te(e.emulatorConfig.host) && (c.credentials = "include"), An.fetch()(await In(e, e.config.apiHost, n, o), c);
	});
}
async function Pn(e, t, n) {
	e._canInitEmulator = !1;
	let r = {
		...jn,
		...t
	};
	try {
		let t = new Rn(e), i = await Promise.race([n(), t.promise]);
		t.clearNetworkTimeout();
		let a = await i.json();
		if ("needConfirmation" in a) throw zn(e, "account-exists-with-different-credential", a);
		if (i.ok && !("errorMessage" in a)) return a;
		{
			let [t, n] = (i.ok ? a.errorMessage : a.error.message).split(" : ");
			if (t === "FEDERATED_USER_ID_ALREADY_LINKED") throw zn(e, "credential-already-in-use", a);
			if (t === "EMAIL_EXISTS") throw zn(e, "email-already-in-use", a);
			if (t === "USER_DISABLED") throw zn(e, "user-disabled", a);
			let o = r[t] || t.toLowerCase().replace(/[_\s]+/g, "-");
			if (n) throw xn(e, o, n);
			C(e, o);
		}
	} catch (t) {
		if (t instanceof h) throw t;
		C(e, "network-request-failed", { message: String(t) });
	}
}
async function Fn(e, t, n, r, i = {}) {
	let a = await A(e, t, n, r, i);
	return "mfaPendingCredential" in a && C(e, "multi-factor-auth-required", { _serverResponse: a }), a;
}
async function In(e, t, n, r) {
	let i = `${t}${n}?${r}`, a = e, o = a.config.emulator ? kn(e.config, i) : `${e.config.apiScheme}://${i}`;
	return Mn.includes(n) && (await a._persistenceManagerAvailable, a._getPersistenceType() === "COOKIE") ? a._getPersistence()._getFinalTarget(o).toString() : o;
}
function Ln(e) {
	switch (e) {
		case "ENFORCE": return "ENFORCE";
		case "AUDIT": return "AUDIT";
		case "OFF": return "OFF";
		default: return "ENFORCEMENT_STATE_UNSPECIFIED";
	}
}
var Rn = class {
	clearNetworkTimeout() {
		clearTimeout(this.timer);
	}
	constructor(e) {
		this.auth = e, this.timer = null, this.promise = new Promise((e, t) => {
			this.timer = setTimeout(() => t(w(this.auth, "network-request-failed")), Nn.get());
		});
	}
};
function zn(e, t, n) {
	let r = { appName: e.name };
	n.email && (r.email = n.email), n.phoneNumber && (r.phoneNumber = n.phoneNumber);
	let i = w(e, t, r);
	return i.customData._tokenResponse = n, i;
}
function Bn(e) {
	return e !== void 0 && e.enterprise !== void 0;
}
var Vn = class {
	constructor(e) {
		if (this.siteKey = "", this.recaptchaEnforcementState = [], e.recaptchaKey === void 0) throw Error("recaptchaKey undefined");
		this.siteKey = e.recaptchaKey.split("/")[3], this.recaptchaEnforcementState = e.recaptchaEnforcementState;
	}
	getProviderEnforcementState(e) {
		if (!this.recaptchaEnforcementState || this.recaptchaEnforcementState.length === 0) return null;
		for (let t of this.recaptchaEnforcementState) if (t.provider && t.provider === e) return Ln(t.enforcementState);
		return null;
	}
	isProviderEnabled(e) {
		return this.getProviderEnforcementState(e) === "ENFORCE" || this.getProviderEnforcementState(e) === "AUDIT";
	}
	isAnyProviderEnabled() {
		return this.isProviderEnabled("EMAIL_PASSWORD_PROVIDER") || this.isProviderEnabled("PHONE_PROVIDER");
	}
};
async function Hn(e, t) {
	return A(e, "GET", "/v2/recaptchaConfig", k(e, t));
}
async function Un(e, t) {
	return A(e, "POST", "/v1/accounts:delete", t);
}
async function Wn(e, t) {
	return A(e, "POST", "/v1/accounts:lookup", t);
}
function Gn(e) {
	if (e) try {
		let t = new Date(Number(e));
		if (!isNaN(t.getTime())) return t.toUTCString();
	} catch {}
}
async function Kn(e, t = !1) {
	let n = g(e), r = await n.getIdToken(t), i = Jn(r);
	E(i && i.exp && i.auth_time && i.iat, n.auth, "internal-error");
	let a = typeof i.firebase == "object" ? i.firebase : void 0, o = a?.sign_in_provider;
	return {
		claims: i,
		token: r,
		authTime: Gn(qn(i.auth_time)),
		issuedAtTime: Gn(qn(i.iat)),
		expirationTime: Gn(qn(i.exp)),
		signInProvider: o || null,
		signInSecondFactor: a?.sign_in_second_factor || null
	};
}
function qn(e) {
	return Number(e) * 1e3;
}
function Jn(e) {
	let [t, n, r] = e.split(".");
	if (t === void 0 || n === void 0 || r === void 0) return bn("JWT malformed, contained fewer than 3 sections"), null;
	try {
		let e = l(n);
		return e ? JSON.parse(e) : (bn("Failed to decode base64 JWT payload"), null);
	} catch (e) {
		return bn("Caught error parsing JWT payload as JSON", e?.toString()), null;
	}
}
function Yn(e) {
	let t = Jn(e);
	return E(t, "internal-error"), E(t.exp !== void 0, "internal-error"), E(t.iat !== void 0, "internal-error"), Number(t.exp) - Number(t.iat);
}
async function Xn(e, t, n = !1) {
	if (n) return t;
	try {
		return await t;
	} catch (t) {
		throw Zn(t) && e.auth.currentUser === e && await e.auth.signOut(), t;
	}
}
function Zn(e) {
	return e instanceof h ? e.code === "auth/user-disabled" || e.code === "auth/user-token-expired" : !1;
}
var Qn = class {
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
}, $n = class {
	constructor(e, t) {
		this.createdAt = e, this.lastLoginAt = t, this._initializeTime();
	}
	_initializeTime() {
		this.lastSignInTime = Gn(this.lastLoginAt), this.creationTime = Gn(this.createdAt);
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
async function er(e) {
	let t = e.auth, n = await Xn(e, Wn(t, { idToken: await e.getIdToken() }));
	E(n?.users.length, t, "internal-error");
	let r = n.users[0];
	e._notifyReloadListener(r);
	let i = r.providerUserInfo?.length ? rr(r.providerUserInfo) : [], a = nr(e.providerData, i), o = e.isAnonymous, s = !(e.email && r.passwordHash) && !a?.length, c = o ? s : !1, l = {
		uid: r.localId,
		displayName: r.displayName || null,
		photoURL: r.photoUrl || null,
		email: r.email || null,
		emailVerified: r.emailVerified || !1,
		phoneNumber: r.phoneNumber || null,
		tenantId: r.tenantId || null,
		providerData: a,
		metadata: new $n(r.createdAt, r.lastLoginAt),
		isAnonymous: c
	};
	Object.assign(e, l);
}
async function tr(e) {
	let t = g(e);
	await er(t), await t.auth._persistUserIfCurrent(t), t.auth._notifyListenersIfCurrent(t);
}
function nr(e, t) {
	return [...e.filter((e) => !t.some((t) => t.providerId === e.providerId)), ...t];
}
function rr(e) {
	return e.map(({ providerId: e, ...t }) => ({
		providerId: e,
		uid: t.rawId || "",
		displayName: t.displayName || null,
		email: t.email || null,
		phoneNumber: t.phoneNumber || null,
		photoURL: t.photoUrl || null
	}));
}
async function ir(e, t) {
	let n = await Pn(e, {}, async () => {
		let n = ve({
			grant_type: "refresh_token",
			refresh_token: t
		}).slice(1), { tokenApiHost: r, apiKey: i } = e.config, a = await In(e, r, "/v1/token", `key=${i}`), o = await e._getAdditionalHeaders();
		o["Content-Type"] = "application/x-www-form-urlencoded";
		let s = {
			method: "POST",
			headers: o,
			body: n
		};
		return e.emulatorConfig && Te(e.emulatorConfig.host) && (s.credentials = "include"), An.fetch()(a, s);
	});
	return {
		accessToken: n.access_token,
		expiresIn: n.expires_in,
		refreshToken: n.refresh_token
	};
}
async function ar(e, t) {
	return A(e, "POST", "/v2/accounts:revokeToken", k(e, t));
}
var or = class e {
	constructor() {
		this.refreshToken = null, this.accessToken = null, this.expirationTime = null;
	}
	get isExpired() {
		return !this.expirationTime || Date.now() > this.expirationTime - 3e5;
	}
	updateFromServerResponse(e) {
		E(e.idToken, "internal-error"), E(e.idToken !== void 0, "internal-error"), E(e.refreshToken !== void 0, "internal-error");
		let t = "expiresIn" in e && e.expiresIn !== void 0 ? Number(e.expiresIn) : Yn(e.idToken);
		this.updateTokensAndExpiration(e.idToken, e.refreshToken, t);
	}
	updateFromIdToken(e) {
		E(e.length !== 0, "internal-error");
		let t = Yn(e);
		this.updateTokensAndExpiration(e, null, t);
	}
	async getToken(e, t = !1) {
		return !t && this.accessToken && !this.isExpired ? this.accessToken : (E(this.refreshToken, e, "user-token-expired"), this.refreshToken ? (await this.refresh(e, this.refreshToken), this.accessToken) : null);
	}
	clearRefreshToken() {
		this.refreshToken = null;
	}
	async refresh(e, t) {
		let { accessToken: n, refreshToken: r, expiresIn: i } = await ir(e, t);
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
var sr = class e {
	constructor({ uid: e, auth: t, stsTokenManager: n, ...r }) {
		this.providerId = "firebase", this.proactiveRefresh = new Qn(this), this.reloadUserInfo = null, this.reloadListener = null, this.uid = e, this.auth = t, this.stsTokenManager = n, this.accessToken = n.accessToken, this.displayName = r.displayName || null, this.email = r.email || null, this.emailVerified = r.emailVerified || !1, this.phoneNumber = r.phoneNumber || null, this.photoURL = r.photoURL || null, this.isAnonymous = r.isAnonymous || !1, this.tenantId = r.tenantId || null, this.providerData = r.providerData ? [...r.providerData] : [], this.metadata = new $n(r.createdAt || void 0, r.lastLoginAt || void 0);
	}
	async getIdToken(e) {
		let t = await Xn(this, this.stsTokenManager.getToken(this.auth, e));
		return E(t, this.auth, "internal-error"), this.accessToken !== t && (this.accessToken = t, await this.auth._persistUserIfCurrent(this), this.auth._notifyListenersIfCurrent(this)), t;
	}
	getIdTokenResult(e) {
		return Kn(this, e);
	}
	reload() {
		return tr(this);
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
		e.idToken && e.idToken !== this.stsTokenManager.accessToken && (this.stsTokenManager.updateFromServerResponse(e), n = !0), t && await er(this), await this.auth._persistUserIfCurrent(this), n && this.auth._notifyListenersIfCurrent(this);
	}
	async delete() {
		if (x(this.auth.app)) return Promise.reject(T(this.auth));
		let e = await this.getIdToken();
		return await Xn(this, Un(this.auth, { idToken: e })), this.stsTokenManager.clearRefreshToken(), this.auth.signOut();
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
		let r = n.displayName ?? void 0, i = n.email ?? void 0, a = n.phoneNumber ?? void 0, o = n.photoURL ?? void 0, s = n.tenantId ?? void 0, c = n._redirectEventId ?? void 0, l = n.createdAt ?? void 0, u = n.lastLoginAt ?? void 0, { uid: d, emailVerified: f, isAnonymous: ee, providerData: p, stsTokenManager: te } = n;
		E(d && te, t, "internal-error");
		let ne = or.fromJSON(this.name, te);
		E(typeof d == "string", t, "internal-error"), j(r, t.name), j(i, t.name), E(typeof f == "boolean", t, "internal-error"), E(typeof ee == "boolean", t, "internal-error"), j(a, t.name), j(o, t.name), j(s, t.name), j(c, t.name), j(l, t.name), j(u, t.name);
		let re = new e({
			uid: d,
			auth: t,
			email: i,
			emailVerified: f,
			displayName: r,
			isAnonymous: ee,
			photoURL: o,
			phoneNumber: a,
			tenantId: s,
			stsTokenManager: ne,
			createdAt: l,
			lastLoginAt: u
		});
		return p && Array.isArray(p) && (re.providerData = p.map((e) => ({ ...e }))), c && (re._redirectEventId = c), re;
	}
	static async _fromIdTokenResponse(t, n, r = !1) {
		let i = new or();
		i.updateFromServerResponse(n);
		let a = new e({
			uid: n.localId,
			auth: t,
			stsTokenManager: i,
			isAnonymous: r
		});
		return await er(a), a;
	}
	static async _fromGetAccountInfoResponse(t, n, r) {
		let i = n.users[0];
		E(i.localId !== void 0, "internal-error");
		let a = i.providerUserInfo === void 0 ? [] : rr(i.providerUserInfo), o = !(i.email && i.passwordHash) && !a?.length, s = new or();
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
			metadata: new $n(i.createdAt, i.lastLoginAt),
			isAnonymous: !(i.email && i.passwordHash) && !a?.length
		};
		return Object.assign(c, l), c;
	}
}, cr = /* @__PURE__ */ new Map();
function M(e) {
	O(e instanceof Function, "Expected a class definition");
	let t = cr.get(e);
	return t ? (O(t instanceof e, "Instance stored in cache mismatched with class"), t) : (t = new e(), cr.set(e, t), t);
}
var lr = class {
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
lr.type = "NONE";
var ur = lr;
function dr(e, t, n) {
	return `firebase:${e}:${t}:${n}`;
}
var fr = class e {
	constructor(e, t, n) {
		this.persistence = e, this.auth = t, this.userKey = n;
		let { config: r, name: i } = this.auth;
		this.fullUserKey = dr(this.userKey, r.apiKey, i), this.fullPersistenceKey = dr("persistence", r.apiKey, i), this.boundEventHandler = t._onStorageEvent.bind(t);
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
			let t = await Wn(this.auth, { idToken: e }).catch(() => void 0);
			return t ? sr._fromGetAccountInfoResponse(this.auth, t, e) : null;
		}
		return sr._fromJSON(this.auth, e);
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
		if (!n.length) return new e(M(ur), t, r);
		let i = (await Promise.all(n.map(async (e) => {
			try {
				if (await e._isAvailable()) return e;
			} catch {
				return;
			}
		}))).filter((e) => e), a = i[0] || M(ur), o = dr(r, t.config.apiKey, t.name), s = null;
		for (let e of n) try {
			let n = await e._get(o);
			if (n) {
				let r;
				if (typeof n == "string") {
					let e = await Wn(t, { idToken: n }).catch(() => void 0);
					if (!e) break;
					r = await sr._fromGetAccountInfoResponse(t, e, n);
				} else r = sr._fromJSON(t, n);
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
function pr(e) {
	let t = e.toLowerCase();
	if (t.includes("opera/") || t.includes("opr/") || t.includes("opios/")) return "Opera";
	if (_r(t)) return "IEMobile";
	if (t.includes("msie") || t.includes("trident/")) return "IE";
	if (t.includes("edge/")) return "Edge";
	if (mr(t)) return "Firefox";
	if (t.includes("silk/")) return "Silk";
	if (yr(t)) return "Blackberry";
	if (br(t)) return "Webos";
	if (hr(t)) return "Safari";
	if ((t.includes("chrome/") || gr(t)) && !t.includes("edge/")) return "Chrome";
	if (vr(t)) return "Android";
	{
		let t = e.match(/([a-zA-Z\d\.]+)\/[a-zA-Z\d\.]*$/);
		if (t?.length === 2) return t[1];
	}
	return "Other";
}
function mr(e = m()) {
	return /firefox\//i.test(e);
}
function hr(e = m()) {
	let t = e.toLowerCase();
	return t.includes("safari/") && !t.includes("chrome/") && !t.includes("crios/") && !t.includes("android");
}
function gr(e = m()) {
	return /crios\//i.test(e);
}
function _r(e = m()) {
	return /iemobile/i.test(e);
}
function vr(e = m()) {
	return /android/i.test(e);
}
function yr(e = m()) {
	return /blackberry/i.test(e);
}
function br(e = m()) {
	return /webos/i.test(e);
}
function xr(e = m()) {
	return /iphone|ipad|ipod/i.test(e) || /macintosh/i.test(e) && /mobile/i.test(e);
}
function Sr(e = m()) {
	return xr(e) && !!window.navigator?.standalone;
}
function Cr() {
	return le() && document.documentMode === 10;
}
function wr(e = m()) {
	return xr(e) || vr(e) || br(e) || yr(e) || /windows phone/i.test(e) || _r(e);
}
function Tr(e, t = []) {
	let n;
	switch (e) {
		case "Browser":
			n = pr(m());
			break;
		case "Worker":
			n = `${pr(m())}-${e}`;
			break;
		default: n = e;
	}
	let r = t.length ? t.join(",") : "FirebaseCore-web";
	return `${n}/JsCore/${qt}/${r}`;
}
var Er = class {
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
async function Dr(e, t = {}) {
	return A(e, "GET", "/v2/passwordPolicy", k(e, t));
}
var Or = 6, kr = class {
	constructor(e) {
		let t = e.customStrengthOptions;
		this.customStrengthOptions = {}, this.customStrengthOptions.minPasswordLength = t.minPasswordLength ?? Or, t.maxPasswordLength && (this.customStrengthOptions.maxPasswordLength = t.maxPasswordLength), t.containsLowercaseCharacter !== void 0 && (this.customStrengthOptions.containsLowercaseLetter = t.containsLowercaseCharacter), t.containsUppercaseCharacter !== void 0 && (this.customStrengthOptions.containsUppercaseLetter = t.containsUppercaseCharacter), t.containsNumericCharacter !== void 0 && (this.customStrengthOptions.containsNumericCharacter = t.containsNumericCharacter), t.containsNonAlphanumericCharacter !== void 0 && (this.customStrengthOptions.containsNonAlphanumericCharacter = t.containsNonAlphanumericCharacter), this.enforcementState = e.enforcementState, this.enforcementState === "ENFORCEMENT_STATE_UNSPECIFIED" && (this.enforcementState = "OFF"), this.allowedNonAlphanumericCharacters = e.allowedNonAlphanumericCharacters?.join("") ?? "", this.forceUpgradeOnSignin = e.forceUpgradeOnSignin ?? !1, this.schemaVersion = e.schemaVersion;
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
}, Ar = class {
	constructor(e, t, n, r) {
		this.app = e, this.heartbeatServiceProvider = t, this.appCheckServiceProvider = n, this.config = r, this.currentUser = null, this.emulatorConfig = null, this.operations = Promise.resolve(), this.authStateSubscription = new jr(this), this.idTokenSubscription = new jr(this), this.beforeStateQueue = new Er(this), this.redirectUser = null, this.isProactiveRefreshEnabled = !1, this.EXPECTED_PASSWORD_POLICY_SCHEMA_VERSION = 1, this._canInitEmulator = !0, this._isInitialized = !1, this._deleted = !1, this._initializationPromise = null, this._popupRedirectResolver = null, this._errorFactory = _n, this._agentRecaptchaConfig = null, this._tenantRecaptchaConfigs = {}, this._projectPasswordPolicy = null, this._tenantPasswordPolicies = {}, this._resolvePersistenceManagerAvailable = void 0, this.lastNotifiedUid = void 0, this.languageCode = null, this.tenantId = null, this.settings = { appVerificationDisabledForTesting: !1 }, this.frameworks = [], this.name = e.name, this.clientVersion = r.sdkClientVersion, this._persistenceManagerAvailable = new Promise((e) => this._resolvePersistenceManagerAvailable = e);
	}
	_initializeWithPersistence(e, t) {
		return t && (this._popupRedirectResolver = M(t)), this._initializationPromise = this.queue(async () => {
			if (!this._deleted) {
				try {
					this.persistenceManager = await fr.create(this, e);
				} catch (e) {
					yn(`Failed to initialize persistence: ${e}`), this.persistenceManager = await fr.create(this, []);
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
						yn(`Failed to initialize current user: ${e}`), await this.directlySetCurrentUser(null).catch(() => {});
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
			let t = await Wn(this, { idToken: e }), n = await sr._fromGetAccountInfoResponse(this, t, e);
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
			await er(e);
		} catch (e) {
			if (Zn(e)) return this.directlySetCurrentUser(null);
		}
		return this.directlySetCurrentUser(e);
	}
	useDeviceLanguage() {
		this.languageCode = Dn();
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
		let e = new kr(await Dr(this));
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
			this.tenantId != null && (t.tenantId = this.tenantId), await ar(this, t);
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
			E(t, this, "argument-error"), this.redirectPersistenceManager = await fr.create(this, [M(t._redirectPersistence)], "redirectUser"), this.redirectUser = await this.redirectPersistenceManager.getCurrentUser();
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
			let t = e?.message || String(e), n = xn(this, "internal-error", `An internal AuthError has occurred: ${t}`);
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
		e && !this.frameworks.includes(e) && (this.frameworks.push(e), this.frameworks.sort(), this.clientVersion = Tr(this.config.clientPlatform, this._getFrameworks()));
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
		return e?.error && yn(`Error while retrieving App Check token: ${e.error}`), e?.token;
	}
};
function N(e) {
	return g(e);
}
var jr = class {
	constructor(e) {
		this.auth = e, this.observer = null, this.addObserver = xe((e) => this.observer = e);
	}
	get next() {
		return E(this.observer, this.auth, "internal-error"), this.observer.next.bind(this.observer);
	}
}, Mr = {
	async loadJS() {
		throw Error("Unable to load external scripts");
	},
	recaptchaV2Script: "",
	recaptchaEnterpriseScript: "",
	gapiScript: ""
};
function Nr(e) {
	Mr = e;
}
function Pr(e) {
	return Mr.loadJS(e);
}
function Fr() {
	return Mr.recaptchaEnterpriseScript;
}
function Ir() {
	return Mr.gapiScript;
}
function Lr(e) {
	return `__${e}${Math.floor(Math.random() * 1e6)}`;
}
var Rr = class {
	constructor() {
		this.enterprise = new zr();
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
}, zr = class {
	ready(e) {
		e();
	}
	execute(e, t) {
		return Promise.resolve("token");
	}
	render(e, t) {
		return "";
	}
}, Br = "recaptcha-enterprise", Vr = "NO_RECAPTCHA", Hr = "onFirebaseAuthREInstanceReady", Ur = class e {
	constructor(e) {
		this.type = Br, this.auth = N(e);
	}
	async verify(t = "verify", n = !1) {
		async function r(e) {
			if (!n) {
				if (e.tenantId == null && e._agentRecaptchaConfig != null) return e._agentRecaptchaConfig.siteKey;
				if (e.tenantId != null && e._tenantRecaptchaConfigs[e.tenantId] !== void 0) return e._tenantRecaptchaConfigs[e.tenantId].siteKey;
			}
			return new Promise(async (t, n) => {
				Hn(e, {
					clientType: "CLIENT_TYPE_WEB",
					version: "RECAPTCHA_ENTERPRISE"
				}).then((r) => {
					if (r.recaptchaKey === void 0) n(/* @__PURE__ */ Error("recaptcha Enterprise site key undefined"));
					else {
						let n = new Vn(r);
						return e.tenantId == null ? e._agentRecaptchaConfig = n : e._tenantRecaptchaConfigs[e.tenantId] = n, t(n.siteKey);
					}
				}).catch((e) => {
					n(e);
				});
			});
		}
		function i(e, n, r) {
			let i = window.grecaptcha;
			Bn(i) ? i.enterprise.ready(() => {
				i.enterprise.execute(e, { action: t }).then((e) => {
					n(e);
				}).catch(() => {
					n(Vr);
				});
			}) : r(Error("No reCAPTCHA enterprise script loaded."));
		}
		return this.auth.settings.appVerificationDisabledForTesting ? new Rr().execute("siteKey", { action: "verify" }) : new Promise((t, a) => {
			r(this.auth).then(async (r) => {
				if (!n && Bn(window.grecaptcha) && e.scriptInjectionDeferred) await e.scriptInjectionDeferred.promise, i(r, t, a);
				else {
					if (typeof window > "u") {
						a(/* @__PURE__ */ Error("RecaptchaVerifier is only supported in browser"));
						return;
					}
					let n = Fr();
					n.length !== 0 && (n += r + `&onload=${Hr}`), e.scriptInjectionDeferred = new ie(), window[Hr] = () => {
						e.scriptInjectionDeferred?.resolve();
					}, Pr(n).then(() => e.scriptInjectionDeferred?.promise).then(() => {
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
Ur.scriptInjectionDeferred = null;
async function Wr(e, t, n, r = !1, i = !1) {
	let a = new Ur(e), o;
	if (i) o = Vr;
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
async function Gr(e, t, n, r, i) {
	return i === "EMAIL_PASSWORD_PROVIDER" ? e._getRecaptchaConfig()?.isProviderEnabled("EMAIL_PASSWORD_PROVIDER") ? r(e, await Wr(e, t, n, n === "getOobCode")) : r(e, t).catch(async (i) => i.code === "auth/missing-recaptcha-token" ? (console.log(`${n} is protected by reCAPTCHA Enterprise for this project. Automatically triggering the reCAPTCHA flow and restarting the flow.`), r(e, await Wr(e, t, n, n === "getOobCode"))) : Promise.reject(i)) : i === "PHONE_PROVIDER" ? e._getRecaptchaConfig()?.isProviderEnabled("PHONE_PROVIDER") ? r(e, await Wr(e, t, n)).catch(async (i) => e._getRecaptchaConfig()?.getProviderEnforcementState("PHONE_PROVIDER") === "AUDIT" && (i.code === "auth/missing-recaptcha-token" || i.code === "auth/invalid-app-credential") ? (console.log(`Failed to verify with reCAPTCHA Enterprise. Automatically triggering the reCAPTCHA v2 flow to complete the ${n} flow.`), r(e, await Wr(e, t, n, !1, !0))) : Promise.reject(i)) : r(e, await Wr(e, t, n, !1, !0)) : Promise.reject(i + " provider is not supported.");
}
function Kr(e, t) {
	let n = Gt(e, "auth");
	if (n.isInitialized()) {
		let e = n.getImmediate();
		if (ge(n.getOptions(), t ?? {})) return e;
		C(e, "already-initialized");
	}
	return n.initialize({ options: t });
}
function qr(e, t) {
	let n = t?.persistence || [], r = (Array.isArray(n) ? n : [n]).map(M);
	t?.errorMap && e._updateErrorMap(t.errorMap), e._initializeWithPersistence(r, t?.popupRedirectResolver);
}
function Jr(e, t, n) {
	let r = N(e);
	E(/^https?:\/\//.test(t), r, "invalid-emulator-scheme");
	let i = !!n?.disableWarnings, a = Yr(t), { host: o, port: s } = Xr(t), c = s === null ? "" : `:${s}`, l = { url: `${a}//${o}${c}/` }, u = Object.freeze({
		host: o,
		port: s,
		protocol: a.replace(":", ""),
		options: Object.freeze({ disableWarnings: i })
	});
	r._canInitEmulator ? (r.config.emulator = l, r.emulatorConfig = u, r.settings.appVerificationDisabledForTesting = !0, Te(o) ? Ee(`${a}//${o}${c}`) : i || Qr()) : (E(r.config.emulator && r.emulatorConfig, r, "emulator-config-failed"), E(ge(l, r.config.emulator) && ge(u, r.emulatorConfig), r, "emulator-config-failed"));
}
function Yr(e) {
	let t = e.indexOf(":");
	return t < 0 ? "" : e.substr(0, t + 1);
}
function Xr(e) {
	let t = Yr(e), n = /(\/\/)?([^?#/]+)/.exec(e.substr(t.length));
	if (!n) return {
		host: "",
		port: null
	};
	let r = n[2].split("@").pop() || "", i = /^(\[[^\]]+\])(:|$)/.exec(r);
	if (i) {
		let e = i[1];
		return {
			host: e,
			port: Zr(r.substr(e.length + 1))
		};
	}
	{
		let [e, t] = r.split(":");
		return {
			host: e,
			port: Zr(t)
		};
	}
}
function Zr(e) {
	if (!e) return null;
	let t = Number(e);
	return isNaN(t) ? null : t;
}
function Qr() {
	function e() {
		let e = document.createElement("p"), t = e.style;
		e.innerText = "Running in emulator mode. Do not use with production credentials.", t.position = "fixed", t.width = "100%", t.backgroundColor = "#ffffff", t.border = ".1em solid #000000", t.color = "#b50000", t.bottom = "0px", t.left = "0px", t.margin = "0px", t.zIndex = "10000", t.textAlign = "center", e.classList.add("firebase-emulator-warning"), document.body.appendChild(e);
	}
	typeof console < "u" && typeof console.info == "function" && console.info("WARNING: You are using the Auth Emulator, which is intended for local testing only.  Do not use with production credentials."), typeof window < "u" && typeof document < "u" && (document.readyState === "loading" ? window.addEventListener("DOMContentLoaded", e) : e());
}
var $r = class {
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
async function ei(e, t) {
	return A(e, "POST", "/v1/accounts:signUp", t);
}
async function ti(e, t) {
	return Fn(e, "POST", "/v1/accounts:signInWithPassword", k(e, t));
}
async function ni(e, t) {
	return Fn(e, "POST", "/v1/accounts:signInWithEmailLink", k(e, t));
}
async function ri(e, t) {
	return Fn(e, "POST", "/v1/accounts:signInWithEmailLink", k(e, t));
}
var ii = class e extends $r {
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
			case "password": return Gr(e, {
				returnSecureToken: !0,
				email: this._email,
				password: this._password,
				clientType: "CLIENT_TYPE_WEB"
			}, "signInWithPassword", ti, "EMAIL_PASSWORD_PROVIDER");
			case "emailLink": return ni(e, {
				email: this._email,
				oobCode: this._password
			});
			default: C(e, "internal-error");
		}
	}
	async _linkToIdToken(e, t) {
		switch (this.signInMethod) {
			case "password": return Gr(e, {
				idToken: t,
				returnSecureToken: !0,
				email: this._email,
				password: this._password,
				clientType: "CLIENT_TYPE_WEB"
			}, "signUpPassword", ei, "EMAIL_PASSWORD_PROVIDER");
			case "emailLink": return ri(e, {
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
async function ai(e, t) {
	return Fn(e, "POST", "/v1/accounts:signInWithIdp", k(e, t));
}
var oi = "http://localhost", si = class e extends $r {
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
		return ai(e, this.buildRequest());
	}
	_linkToIdToken(e, t) {
		let n = this.buildRequest();
		return n.idToken = t, ai(e, n);
	}
	_getReauthenticationResolver(e) {
		let t = this.buildRequest();
		return t.autoCreate = !1, ai(e, t);
	}
	buildRequest() {
		let e = {
			requestUri: oi,
			returnSecureToken: !0
		};
		if (this.pendingToken) e.pendingToken = this.pendingToken;
		else {
			let t = {};
			this.idToken && (t.id_token = this.idToken), this.accessToken && (t.access_token = this.accessToken), this.secret && (t.oauth_token_secret = this.secret), t.providerId = this.providerId, this.nonce && !this.pendingToken && (t.nonce = this.nonce), e.postBody = ve(t);
		}
		return e;
	}
};
function ci(e) {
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
function li(e) {
	let t = ye(be(e)).link, n = t ? ye(be(t)).deep_link_id : null, r = ye(be(e)).deep_link_id;
	return (r ? ye(be(r)).link : null) || r || n || t || e;
}
var ui = class e {
	constructor(e) {
		let t = ye(be(e)), n = t.apiKey ?? null, r = t.oobCode ?? null, i = ci(t.mode ?? null);
		E(n && r && i, "argument-error"), this.apiKey = n, this.operation = i, this.code = r, this.continueUrl = t.continueUrl ?? null, this.languageCode = t.lang ?? null, this.tenantId = t.tenantId ?? null;
	}
	static parseLink(t) {
		let n = li(t);
		try {
			return new e(n);
		} catch {
			return null;
		}
	}
}, di = class e {
	constructor() {
		this.providerId = e.PROVIDER_ID;
	}
	static credential(e, t) {
		return ii._fromEmailAndPassword(e, t);
	}
	static credentialWithLink(e, t) {
		let n = ui.parseLink(t);
		return E(n, "argument-error"), ii._fromEmailAndCode(e, n.code, n.tenantId);
	}
};
di.PROVIDER_ID = "password", di.EMAIL_PASSWORD_SIGN_IN_METHOD = "password", di.EMAIL_LINK_SIGN_IN_METHOD = "emailLink";
var fi = class {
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
}, pi = class extends fi {
	constructor() {
		super(...arguments), this.scopes = [];
	}
	addScope(e) {
		return this.scopes.includes(e) || this.scopes.push(e), this;
	}
	getScopes() {
		return [...this.scopes];
	}
}, mi = class e extends pi {
	constructor() {
		super("facebook.com");
	}
	static credential(t) {
		return si._fromParams({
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
mi.FACEBOOK_SIGN_IN_METHOD = "facebook.com", mi.PROVIDER_ID = "facebook.com";
var hi = class e extends pi {
	constructor() {
		super("google.com"), this.addScope("profile");
	}
	static credential(t, n) {
		return si._fromParams({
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
hi.GOOGLE_SIGN_IN_METHOD = "google.com", hi.PROVIDER_ID = "google.com";
var gi = class e extends pi {
	constructor() {
		super("github.com");
	}
	static credential(t) {
		return si._fromParams({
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
gi.GITHUB_SIGN_IN_METHOD = "github.com", gi.PROVIDER_ID = "github.com";
var _i = class e extends pi {
	constructor() {
		super("twitter.com");
	}
	static credential(t, n) {
		return si._fromParams({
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
_i.TWITTER_SIGN_IN_METHOD = "twitter.com", _i.PROVIDER_ID = "twitter.com";
var vi = class e {
	constructor(e) {
		this.user = e.user, this.providerId = e.providerId, this._tokenResponse = e._tokenResponse, this.operationType = e.operationType;
	}
	static async _fromIdTokenResponse(t, n, r, i = !1) {
		let a = await sr._fromIdTokenResponse(t, r, i), o = yi(r);
		return new e({
			user: a,
			providerId: o,
			_tokenResponse: r,
			operationType: n
		});
	}
	static async _forOperation(t, n, r) {
		await t._updateTokensIfNecessary(r, !0);
		let i = yi(r);
		return new e({
			user: t,
			providerId: i,
			_tokenResponse: r,
			operationType: n
		});
	}
};
function yi(e) {
	return e.providerId ? e.providerId : "phoneNumber" in e ? "phone" : null;
}
var bi = class e extends h {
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
function xi(e, t, n, r) {
	return (t === "reauthenticate" ? n._getReauthenticationResolver(e) : n._getIdTokenResponse(e)).catch((n) => {
		throw n.code === "auth/multi-factor-auth-required" ? bi._fromErrorAndOperation(e, n, t, r) : n;
	});
}
async function Si(e, t, n = !1) {
	let r = await Xn(e, t._linkToIdToken(e.auth, await e.getIdToken()), n);
	return vi._forOperation(e, "link", r);
}
async function Ci(e, t, n = !1) {
	let { auth: r } = e;
	if (x(r.app)) return Promise.reject(T(r));
	let i = "reauthenticate";
	try {
		let a = await Xn(e, xi(r, i, t, e), n);
		E(a.idToken, r, "internal-error");
		let o = Jn(a.idToken);
		E(o, r, "internal-error");
		let { sub: s } = o;
		return E(e.uid === s, r, "user-mismatch"), vi._forOperation(e, i, a);
	} catch (e) {
		throw e?.code === "auth/user-not-found" && C(r, "user-mismatch"), e;
	}
}
async function wi(e, t, n = !1) {
	if (x(e.app)) return Promise.reject(T(e));
	let r = "signIn", i = await xi(e, r, t), a = await vi._fromIdTokenResponse(e, r, i);
	return n || await e._updateCurrentUser(a.user), a;
}
async function Ti(e, t) {
	return wi(N(e), t);
}
async function Ei(e, t) {
	return Fn(e, "POST", "/v1/accounts:signInWithCustomToken", k(e, t));
}
async function Di(e, t) {
	if (x(e.app)) return Promise.reject(T(e));
	let n = N(e), r = await Ei(n, {
		token: t,
		returnSecureToken: !0
	}), i = await vi._fromIdTokenResponse(n, "signIn", r);
	return await n._updateCurrentUser(i.user), i;
}
async function Oi(e) {
	let t = N(e);
	t._getPasswordPolicyInternal() && await t._updatePasswordPolicy();
}
function ki(e, t, n) {
	return x(e.app) ? Promise.reject(T(e)) : Ti(g(e), di.credential(t, n)).catch(async (t) => {
		throw t.code === "auth/password-does-not-meet-requirements" && Oi(e), t;
	});
}
function Ai(e, t) {
	return g(e).setPersistence(t);
}
function ji(e, t, n, r) {
	return g(e).onIdTokenChanged(t, n, r);
}
function Mi(e, t, n) {
	return g(e).beforeAuthStateChanged(t, n);
}
function Ni(e, t, n, r) {
	return g(e).onAuthStateChanged(t, n, r);
}
function Pi(e) {
	return g(e).signOut();
}
var Fi = "__sak", Ii = class {
	constructor(e, t) {
		this.storageRetriever = e, this.type = t;
	}
	_isAvailable() {
		try {
			return this.storage ? (this.storage.setItem(Fi, "1"), this.storage.removeItem(Fi), Promise.resolve(!0)) : Promise.resolve(!1);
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
}, Li = 1e3, Ri = 10, zi = class extends Ii {
	constructor() {
		super(() => window.localStorage, "LOCAL"), this.boundEventHandler = (e, t) => this.onStorageEvent(e, t), this.listeners = {}, this.localCache = {}, this.pollTimer = null, this.fallbackToPolling = wr(), this._shouldAllowMigration = !0;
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
		Cr() && i !== e.newValue && e.newValue !== e.oldValue ? setTimeout(r, Ri) : r();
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
		}, Li);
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
zi.type = "LOCAL";
var Bi = zi, Vi = class extends Ii {
	constructor() {
		super(() => window.sessionStorage, "SESSION");
	}
	_addListener(e, t) {}
	_removeListener(e, t) {}
};
Vi.type = "SESSION";
var Hi = Vi;
function Ui(e) {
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
var Wi = class e {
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
		let o = await Ui(Array.from(a).map(async (e) => e(t.origin, i)));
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
Wi.receivers = [];
function Gi(e = "", t = 10) {
	let n = "";
	for (let e = 0; e < t; e++) n += Math.floor(Math.random() * 10);
	return e + n;
}
var Ki = class {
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
			let c = Gi("", 20);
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
function qi(e) {
	P().location.href = e;
}
function Ji() {
	return P().WorkerGlobalScope !== void 0 && typeof P().importScripts == "function";
}
async function Yi() {
	if (!navigator?.serviceWorker) return null;
	try {
		return (await navigator.serviceWorker.ready).active;
	} catch {
		return null;
	}
}
function Xi() {
	return navigator?.serviceWorker?.controller || null;
}
function Zi() {
	return Ji() ? self : null;
}
var Qi = "firebaseLocalStorageDb", $i = 1, ea = "firebaseLocalStorage", ta = "fbase_key", na = class {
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
function ra(e, t) {
	return e.transaction([ea], t ? "readwrite" : "readonly").objectStore(ea);
}
function ia() {
	return new na(indexedDB.deleteDatabase(Qi)).toPromise();
}
function aa() {
	let e = indexedDB.open(Qi, $i);
	return new Promise((t, n) => {
		e.addEventListener("error", () => {
			n(e.error);
		}), e.addEventListener("upgradeneeded", () => {
			let t = e.result;
			try {
				t.createObjectStore(ea, { keyPath: ta });
			} catch (e) {
				n(e);
			}
		}), e.addEventListener("success", async () => {
			let n = e.result;
			n.objectStoreNames.contains(ea) ? t(n) : (n.close(), await ia(), t(await aa()));
		});
	});
}
async function oa(e, t, n) {
	return new na(ra(e, !0).put({
		[ta]: t,
		value: n
	})).toPromise();
}
async function sa(e, t) {
	let n = await new na(ra(e, !1).get(t)).toPromise();
	return n === void 0 ? null : n.value;
}
function ca(e, t) {
	return new na(ra(e, !0).delete(t)).toPromise();
}
var la = 800, ua = 3, da = class {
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
		return this.dbPromise || (this.dbPromise = aa(), this.dbPromise.catch(() => {
			this.dbPromise = null;
		})), this.dbPromise;
	}
	async _withRetries(e) {
		let t = 0;
		for (;;) try {
			return await e(await this._openDb());
		} catch (e) {
			if (t++ > ua) throw e;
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
		return Ji() ? this.initializeReceiver() : this.initializeSender();
	}
	async initializeReceiver() {
		this.receiver = Wi._getInstance(Zi()), this.receiver._subscribe("keyChanged", async (e, t) => ({ keyProcessed: (await this._poll()).includes(t.key) })), this.receiver._subscribe("ping", async (e, t) => ["keyChanged"]);
	}
	async initializeSender() {
		if (this.activeServiceWorker = await Yi(), !this.activeServiceWorker) return;
		this.sender = new Ki(this.activeServiceWorker);
		let e = await this.sender._send("ping", {}, 800);
		e && e[0]?.fulfilled && e[0]?.value.includes("keyChanged") && (this.serviceWorkerReceiverAvailable = !0);
	}
	async notifyServiceWorker(e) {
		if (this.sender && this.activeServiceWorker && Xi() === this.activeServiceWorker) try {
			await this.sender._send("keyChanged", { key: e }, this.serviceWorkerReceiverAvailable ? 800 : 50);
		} catch {}
	}
	async _isAvailable() {
		try {
			return indexedDB ? (await this._withRetries(async (e) => {
				await oa(e, Fi, "1"), await ca(e, Fi);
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
		return this._withPendingWrite(async () => (await this._withRetries((n) => oa(n, e, t)), this.localCache[e] = t, this.notifyServiceWorker(e)));
	}
	async _get(e) {
		let t = await this._withRetries((t) => sa(t, e));
		return this.localCache[e] = t, t;
	}
	async _remove(e) {
		return this._withPendingWrite(async () => (await this._withRetries((t) => ca(t, e)), delete this.localCache[e], this.notifyServiceWorker(e)));
	}
	async _poll() {
		if (this.isClosing) return [];
		try {
			let e = await this._withRetries((e) => new na(ra(e, !1).getAll()).toPromise());
			if (this.isClosing || !e || this.pendingWrites !== 0) return [];
			let t = [], n = /* @__PURE__ */ new Set();
			if (e.length !== 0) for (let { fbase_key: r, value: i } of e) n.add(r), JSON.stringify(this.localCache[r]) !== JSON.stringify(i) && (this.notifyListeners(r, i), t.push(r));
			for (let e of Object.keys(this.localCache)) this.localCache[e] && !n.has(e) && (this.notifyListeners(e, null), t.push(e));
			return t;
		} catch (e) {
			return this.isClosing || yn(`Firebase Auth cross-tab polling failed with error: ${e}`), [];
		}
	}
	notifyListeners(e, t) {
		this.localCache[e] = t;
		let n = this.listeners[e];
		if (n) for (let e of Array.from(n)) e(t);
	}
	startPolling() {
		this.stopPolling(), this.pollTimer = setInterval(async () => this._poll(), la);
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
da.type = "LOCAL";
var fa = da;
Lr("rcb"), new On(3e4, 6e4);
function pa(e, t) {
	return t ? M(t) : (E(e._popupRedirectResolver, e, "argument-error"), e._popupRedirectResolver);
}
var ma = class extends $r {
	constructor(e) {
		super("custom", "custom"), this.params = e;
	}
	_getIdTokenResponse(e) {
		return ai(e, this._buildIdpRequest());
	}
	_linkToIdToken(e, t) {
		return ai(e, this._buildIdpRequest(t));
	}
	_getReauthenticationResolver(e) {
		return ai(e, this._buildIdpRequest());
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
function ha(e) {
	return wi(e.auth, new ma(e), e.bypassAuthState);
}
function ga(e) {
	let { auth: t, user: n } = e;
	return E(n, t, "internal-error"), Ci(n, new ma(e), e.bypassAuthState);
}
async function _a(e) {
	let { auth: t, user: n } = e;
	return E(n, t, "internal-error"), Si(n, new ma(e), e.bypassAuthState);
}
var va = class {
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
			case "signInViaRedirect": return ha;
			case "linkViaPopup":
			case "linkViaRedirect": return _a;
			case "reauthViaPopup":
			case "reauthViaRedirect": return ga;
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
}, ya = new On(2e3, 1e4), ba = class e extends va {
	constructor(t, n, r, i, a) {
		super(t, n, i, a), this.provider = r, this.authWindow = null, this.pollId = null, e.currentPopupAction && e.currentPopupAction.cancel(), e.currentPopupAction = this;
	}
	async executeNotNull() {
		let e = await this.execute();
		return E(e, this.auth, "internal-error"), e;
	}
	async onExecution() {
		O(this.filter.length === 1, "Popup operations only handle one event");
		let e = Gi();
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
			}, 8e3) : window.setTimeout(e, ya.get());
		};
		e();
	}
};
ba.currentPopupAction = null;
var xa = "pendingRedirect", Sa = /* @__PURE__ */ new Map(), Ca = class extends va {
	constructor(e, t, n = !1) {
		super(e, [
			"signInViaRedirect",
			"linkViaRedirect",
			"reauthViaRedirect",
			"unknown"
		], t, void 0, n), this.eventId = null;
	}
	async execute() {
		let e = Sa.get(this.auth._key());
		if (!e) {
			try {
				let t = await wa(this.resolver, this.auth) ? await super.execute() : null;
				e = () => Promise.resolve(t);
			} catch (t) {
				e = () => Promise.reject(t);
			}
			Sa.set(this.auth._key(), e);
		}
		return this.bypassAuthState || Sa.set(this.auth._key(), () => Promise.resolve(null)), e();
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
async function wa(e, t) {
	let n = Da(t), r = Ea(e);
	if (!await r._isAvailable()) return !1;
	let i = await r._get(n) === "true";
	return await r._remove(n), i;
}
function Ta(e, t) {
	Sa.set(e._key(), t);
}
function Ea(e) {
	return M(e._redirectPersistence);
}
function Da(e) {
	return dr(xa, e.config.apiKey, e.name);
}
async function Oa(e, t, n = !1) {
	if (x(e.app)) return Promise.reject(T(e));
	let r = N(e), i = await new Ca(r, pa(r, t), n).execute();
	return i && !n && (delete i.user._redirectEventId, await r._persistUserIfCurrent(i.user), await r._setRedirectUser(null, t)), i;
}
var ka = 6e5, Aa = class {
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
		}), this.hasHandledPotentialRedirect || !Na(e) || (this.hasHandledPotentialRedirect = !0, t ||= (this.queuedRedirectEvent = e, !0)), t;
	}
	sendToConsumer(e, t) {
		if (e.error && !Ma(e)) {
			let n = e.error.code?.split("auth/")[1] || "internal-error";
			t.onError(w(this.auth, n));
		} else t.onAuthEvent(e);
	}
	isEventForConsumer(e, t) {
		let n = t.eventId === null || !!e.eventId && e.eventId === t.eventId;
		return t.filter.includes(e.type) && n;
	}
	hasEventBeenHandled(e) {
		return Date.now() - this.lastProcessedEventTime >= ka && this.cachedEventUids.clear(), this.cachedEventUids.has(ja(e));
	}
	saveEventToCache(e) {
		this.cachedEventUids.add(ja(e)), this.lastProcessedEventTime = Date.now();
	}
};
function ja(e) {
	return [
		e.type,
		e.eventId,
		e.sessionId,
		e.tenantId
	].filter((e) => e).join("-");
}
function Ma({ type: e, error: t }) {
	return e === "unknown" && t?.code === "auth/no-auth-event";
}
function Na(e) {
	switch (e.type) {
		case "signInViaRedirect":
		case "linkViaRedirect":
		case "reauthViaRedirect": return !0;
		case "unknown": return Ma(e);
		default: return !1;
	}
}
async function Pa(e, t = {}) {
	return A(e, "GET", "/v1/projects", t);
}
var Fa = /^\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3}$/, Ia = /^https?/;
async function La(e) {
	if (e.config.emulator) return;
	let { authorizedDomains: t } = await Pa(e);
	for (let e of t) try {
		if (Ra(e)) return;
	} catch {}
	C(e, "unauthorized-domain");
}
function Ra(e) {
	let t = Cn(), { protocol: n, hostname: r } = new URL(t);
	if (e.startsWith("chrome-extension://")) {
		let i = new URL(e);
		return i.hostname === "" && r === "" ? n === "chrome-extension:" && e.replace("chrome-extension://", "") === t.replace("chrome-extension://", "") : n === "chrome-extension:" && i.hostname === r;
	}
	if (!Ia.test(n)) return !1;
	if (Fa.test(e)) return r === e;
	let i = e.replace(/\./g, "\\.");
	return RegExp("^(.+\\." + i + "|" + i + ")$", "i").test(r);
}
var za = new On(3e4, 6e4);
function Ba() {
	let e = P().___jsl;
	if (e?.H) {
		for (let t of Object.keys(e.H)) if (e.H[t].r = e.H[t].r || [], e.H[t].L = e.H[t].L || [], e.H[t].r = [...e.H[t].L], e.CP) for (let t = 0; t < e.CP.length; t++) e.CP[t] = null;
	}
}
function Va(e) {
	return new Promise((t, n) => {
		function r() {
			Ba(), gapi.load("gapi.iframes", {
				callback: () => {
					t(gapi.iframes.getContext());
				},
				ontimeout: () => {
					Ba(), n(w(e, "network-request-failed"));
				},
				timeout: za.get()
			});
		}
		if (P().gapi?.iframes?.Iframe) t(gapi.iframes.getContext());
		else if (P().gapi?.load) r();
		else {
			let t = Lr("iframefcb");
			return P()[t] = () => {
				gapi.load ? r() : n(w(e, "network-request-failed"));
			}, Pr(`${Ir()}?onload=${t}`).catch((e) => n(e));
		}
	}).catch((e) => {
		throw Ha = null, e;
	});
}
var Ha = null;
function Ua(e) {
	return Ha ||= Va(e), Ha;
}
var Wa = new On(5e3, 15e3), Ga = "__/auth/iframe", Ka = "emulator/auth/iframe", qa = {
	style: {
		position: "absolute",
		top: "-100px",
		width: "1px",
		height: "1px"
	},
	"aria-hidden": "true",
	tabindex: "-1"
}, Ja = /* @__PURE__ */ new Map([
	["identitytoolkit.googleapis.com", "p"],
	["staging-identitytoolkit.sandbox.googleapis.com", "s"],
	["test-identitytoolkit.sandbox.googleapis.com", "t"]
]);
function Ya(e) {
	let t = e.config;
	E(t.authDomain, e, "auth-domain-config-required");
	let n = t.emulator ? kn(t, Ka) : `https://${e.config.authDomain}/${Ga}`, r = {
		apiKey: t.apiKey,
		appName: e.name,
		v: qt
	}, i = Ja.get(e.config.apiHost);
	i && (r.eid = i);
	let a = e._getFrameworks();
	return a.length && (r.fw = a.join(",")), `${n}?${ve(r).slice(1)}`;
}
async function Xa(e) {
	let t = await Ua(e), n = P().gapi;
	return E(n, e, "internal-error"), t.open({
		where: document.body,
		url: Ya(e),
		messageHandlersFilter: n.iframes.CROSS_ORIGIN_IFRAMES_FILTER,
		attributes: qa,
		dontclear: !0
	}, (t) => new Promise(async (n, r) => {
		await t.restyle({ setHideOnLeave: !1 });
		let i = w(e, "network-request-failed"), a = P().setTimeout(() => {
			r(i);
		}, Wa.get());
		function o() {
			P().clearTimeout(a), n(t);
		}
		t.ping(o).then(o, () => {
			r(i);
		});
	}));
}
var Za = {
	location: "yes",
	resizable: "yes",
	statusbar: "yes",
	toolbar: "no"
}, Qa = 500, $a = 600, eo = "_blank", to = "http://localhost", no = class {
	constructor(e) {
		this.window = e, this.associatedEvent = null;
	}
	close() {
		if (this.window) try {
			this.window.close();
		} catch {}
	}
};
function ro(e, t, n, r = Qa, i = $a) {
	let a = Math.max((window.screen.availHeight - i) / 2, 0).toString(), o = Math.max((window.screen.availWidth - r) / 2, 0).toString(), s = "", c = {
		...Za,
		width: r.toString(),
		height: i.toString(),
		top: a,
		left: o
	}, l = m().toLowerCase();
	n && (s = gr(l) ? eo : n), mr(l) && (t ||= to, c.scrollbars = "yes");
	let u = Object.entries(c).reduce((e, [t, n]) => `${e}${t}=${n},`, "");
	if (Sr(l) && s !== "_self") return io(t || "", s), new no(null);
	let d = window.open(t || "", s, u);
	E(d, e, "popup-blocked");
	try {
		d.focus();
	} catch {}
	return new no(d);
}
function io(e, t) {
	let n = document.createElement("a");
	n.href = e, n.target = t;
	let r = document.createEvent("MouseEvent");
	r.initMouseEvent("click", !0, !0, window, 1, 0, 0, 0, 0, !1, !1, !1, !1, 1, null), n.dispatchEvent(r);
}
var ao = "__/auth/handler", oo = "emulator/auth/handler", so = "fac";
async function co(e, t, n, r, i, a) {
	E(e.config.authDomain, e, "auth-domain-config-required"), E(e.config.apiKey, e, "invalid-api-key");
	let o = {
		apiKey: e.config.apiKey,
		appName: e.name,
		authType: n,
		redirectUrl: r,
		v: qt,
		eventId: i
	};
	if (t instanceof fi) {
		t.setDefaultLanguage(e.languageCode), o.providerId = t.providerId || "", he(t.getCustomParameters()) || (o.customParameters = JSON.stringify(t.getCustomParameters()));
		for (let [e, t] of Object.entries(a || {})) o[e] = t;
	}
	if (t instanceof pi) {
		let e = t.getScopes().filter((e) => e !== "");
		e.length > 0 && (o.scopes = e.join(","));
	}
	e.tenantId && (o.tid = e.tenantId);
	let s = o;
	for (let e of Object.keys(s)) s[e] === void 0 && delete s[e];
	let c = await e._getAppCheckToken(), l = c ? `#${so}=${encodeURIComponent(c)}` : "";
	return `${lo(e)}?${ve(s).slice(1)}${l}`;
}
function lo({ config: e }) {
	return e.emulator ? kn(e, oo) : `https://${e.authDomain}/${ao}`;
}
var uo = "webStorageSupport", fo = class {
	constructor() {
		this.eventManagers = {}, this.iframes = {}, this.originValidationPromises = {}, this._redirectPersistence = Hi, this._completeRedirectFn = Oa, this._overrideRedirectResult = Ta;
	}
	async _openPopup(e, t, n, r) {
		return O(this.eventManagers[e._key()]?.manager, "_initialize() not called before _openPopup()"), ro(e, await co(e, t, n, Cn(), r), Gi());
	}
	async _openRedirect(e, t, n, r) {
		return await this._originValidation(e), qi(await co(e, t, n, Cn(), r)), new Promise(() => {});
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
		let t = await Xa(e), n = new Aa(e);
		return t.register("authEvent", (t) => (E(t?.authEvent, e, "invalid-auth-event"), { status: n.onEvent(t.authEvent) ? "ACK" : "ERROR" }), gapi.iframes.CROSS_ORIGIN_IFRAMES_FILTER), this.eventManagers[e._key()] = { manager: n }, this.iframes[e._key()] = t, n;
	}
	_isIframeWebStorageSupported(e, t) {
		this.iframes[e._key()].send(uo, { type: uo }, (n) => {
			let r = n?.[0]?.[uo];
			r !== void 0 && t(!!r), C(e, "internal-error");
		}, gapi.iframes.CROSS_ORIGIN_IFRAMES_FILTER);
	}
	_originValidation(e) {
		let t = e._key();
		return this.originValidationPromises[t] || (this.originValidationPromises[t] = La(e)), this.originValidationPromises[t];
	}
	get _shouldInitProactively() {
		return wr() || hr() || xr();
	}
}, po = "@firebase/auth", mo = "1.13.9", ho = class {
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
function go(e) {
	switch (e) {
		case "Node": return "node";
		case "ReactNative": return "rn";
		case "Worker": return "webworker";
		case "Cordova": return "cordova";
		case "WebExtension": return "web-extension";
		default: return;
	}
}
function _o(e) {
	Wt(new De("auth", (t, { options: n }) => {
		let r = t.getProvider("app").getImmediate(), i = t.getProvider("heartbeat"), a = t.getProvider("app-check-internal"), { apiKey: o, authDomain: s } = r.options;
		E(o && !o.includes(":"), "invalid-api-key", { appName: r.name });
		let c = new Ar(r, i, a, {
			apiKey: o,
			authDomain: s,
			clientPlatform: e,
			apiHost: "identitytoolkit.googleapis.com",
			tokenApiHost: "securetoken.googleapis.com",
			apiScheme: "https",
			sdkClientVersion: Tr(e)
		});
		return qr(c, n), c;
	}, "PUBLIC").setInstantiationMode("EXPLICIT").setInstanceCreatedCallback((e, t, n) => {
		e.getProvider("auth-internal").initialize();
	})), Wt(new De("auth-internal", (e) => ((e) => new ho(e))(N(e.getProvider("auth").getImmediate())), "PRIVATE").setInstantiationMode("EXPLICIT")), Xt(po, mo, go(e)), Xt(po, mo, "esm2020");
}
var vo = re("authIdTokenMaxAge") || 300, yo = null, bo = (e) => async (t) => {
	let n = t && await t.getIdTokenResult(), r = n && ((/* @__PURE__ */ new Date()).getTime() - Date.parse(n.issuedAtTime)) / 1e3;
	if (r && r > vo) return;
	let i = n?.token;
	yo !== i && (yo = i, await fetch(e, {
		method: i ? "POST" : "DELETE",
		headers: i ? { Authorization: `Bearer ${i}` } : {}
	}));
};
function xo(e = Yt()) {
	let t = Gt(e, "auth");
	if (t.isInitialized()) return t.getImmediate();
	let n = Kr(e, {
		popupRedirectResolver: fo,
		persistence: [
			fa,
			Bi,
			Hi
		]
	}), r = re("authTokenSyncURL");
	if (r && typeof isSecureContext == "boolean" && isSecureContext) {
		let e = new URL(r, location.origin);
		if (location.origin === e.origin) {
			let t = bo(e.toString());
			Mi(n, t, () => t(n.currentUser)), ji(n, (e) => t(e));
		}
	}
	let i = te("auth");
	return i && Jr(n, `http://${i}`), n;
}
function So() {
	return document.getElementsByTagName("head")?.[0] ?? document;
}
Nr({
	loadJS(e) {
		return new Promise((t, n) => {
			let r = document.createElement("script");
			r.setAttribute("src", e), r.onload = t, r.onerror = (e) => {
				let t = w("internal-error");
				t.customData = e, n(t);
			}, r.type = "text/javascript", r.charset = "UTF-8", So().appendChild(r);
		});
	},
	gapiScript: "https://apis.google.com/js/api.js",
	recaptchaV2Script: "https://www.google.com/recaptcha/api.js",
	recaptchaEnterpriseScript: "https://www.google.com/recaptcha/enterprise.js?render="
}), _o("Browser");
// ../../HAS-STATION/node_modules/@simplewebauthn/browser/esm/helpers/bufferToBase64URLString.js
function F(e) {
	let t = new Uint8Array(e), n = "";
	for (let e of t) n += String.fromCharCode(e);
	return btoa(n).replace(/\+/g, "-").replace(/\//g, "_").replace(/=/g, "");
}
// ../../HAS-STATION/node_modules/@simplewebauthn/browser/esm/helpers/base64URLStringToBuffer.js
function Co(e) {
	let t = e.replace(/-/g, "+").replace(/_/g, "/"), n = (4 - t.length % 4) % 4, r = t.padEnd(t.length + n, "="), i = atob(r), a = new ArrayBuffer(i.length), o = new Uint8Array(a);
	for (let e = 0; e < i.length; e++) o[e] = i.charCodeAt(e);
	return a;
}
// ../../HAS-STATION/node_modules/@simplewebauthn/browser/esm/helpers/browserSupportsWebAuthn.js
function I() {
	return wo.stubThis(globalThis?.PublicKeyCredential !== void 0 && typeof globalThis.PublicKeyCredential == "function");
}
var wo = { stubThis: (e) => e };
// ../../HAS-STATION/node_modules/@simplewebauthn/browser/esm/helpers/toPublicKeyCredentialDescriptor.js
function To(e) {
	let { id: t } = e;
	return {
		...e,
		id: Co(t),
		transports: e.transports,
		type: e.type
	};
}
// ../../HAS-STATION/node_modules/@simplewebauthn/browser/esm/helpers/isValidDomain.js
function Eo(e) {
	return e === "localhost" || /^((xn--[a-z0-9-]+|[a-z0-9]+(-[a-z0-9]+)*)\.)+([a-z]{2,}|xn--[a-z0-9-]+)$/i.test(e);
}
// ../../HAS-STATION/node_modules/@simplewebauthn/browser/esm/helpers/webAuthnError.js
var L = class extends Error {
	constructor({ message: e, code: t, cause: n, name: r }) {
		super(e, { cause: n }), Object.defineProperty(this, "code", {
			enumerable: !0,
			configurable: !0,
			writable: !0,
			value: void 0
		}), this.name = r ?? n.name, this.code = t;
	}
};
// ../../HAS-STATION/node_modules/@simplewebauthn/browser/esm/helpers/identifyRegistrationError.js
function Do({ error: e, options: t }) {
	let { publicKey: n } = t;
	if (!n) throw Error("options was missing required publicKey property");
	if (e.name === "AbortError") {
		if (t.signal instanceof AbortSignal) return new L({
			message: "Registration ceremony was sent an abort signal",
			code: "ERROR_CEREMONY_ABORTED",
			cause: e
		});
	} else if (e.name === "ConstraintError") {
		if (n.authenticatorSelection?.requireResidentKey === !0) return new L({
			message: "Discoverable credentials were required but no available authenticator supported it",
			code: "ERROR_AUTHENTICATOR_MISSING_DISCOVERABLE_CREDENTIAL_SUPPORT",
			cause: e
		});
		if (t.mediation === "conditional" && n.authenticatorSelection?.userVerification === "required") return new L({
			message: "User verification was required during automatic registration but it could not be performed",
			code: "ERROR_AUTO_REGISTER_USER_VERIFICATION_FAILURE",
			cause: e
		});
		if (n.authenticatorSelection?.userVerification === "required") return new L({
			message: "User verification was required but no available authenticator supported it",
			code: "ERROR_AUTHENTICATOR_MISSING_USER_VERIFICATION_SUPPORT",
			cause: e
		});
	} else if (e.name === "InvalidStateError") return new L({
		message: "The authenticator was previously registered",
		code: "ERROR_AUTHENTICATOR_PREVIOUSLY_REGISTERED",
		cause: e
	});
	else if (e.name === "NotAllowedError") return new L({
		message: e.message,
		code: "ERROR_PASSTHROUGH_SEE_CAUSE_PROPERTY",
		cause: e
	});
	else if (e.name === "NotSupportedError") return n.pubKeyCredParams.filter((e) => e.type === "public-key").length === 0 ? new L({
		message: "No entry in pubKeyCredParams was of type \"public-key\"",
		code: "ERROR_MALFORMED_PUBKEYCREDPARAMS",
		cause: e
	}) : new L({
		message: "No available authenticator supported any of the specified pubKeyCredParams algorithms",
		code: "ERROR_AUTHENTICATOR_NO_SUPPORTED_PUBKEYCREDPARAMS_ALG",
		cause: e
	});
	else if (e.name === "SecurityError") {
		let t = globalThis.location.hostname;
		if (!Eo(t)) return new L({
			message: `${globalThis.location.hostname} is an invalid domain`,
			code: "ERROR_INVALID_DOMAIN",
			cause: e
		});
		if (n.rp.id !== t) return new L({
			message: `The RP ID "${n.rp.id}" is invalid for this domain`,
			code: "ERROR_INVALID_RP_ID",
			cause: e
		});
	} else if (e.name === "TypeError") {
		if (n.user.id.byteLength < 1 || n.user.id.byteLength > 64) return new L({
			message: "User ID was not between 1 and 64 characters",
			code: "ERROR_INVALID_USER_ID_LENGTH",
			cause: e
		});
	} else if (e.name === "UnknownError") return new L({
		message: "The authenticator was unable to process the specified options, or could not create a new credential",
		code: "ERROR_AUTHENTICATOR_GENERAL_ERROR",
		cause: e
	});
	return e;
}
var Oo = new class {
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
}(), ko = ["cross-platform", "platform"];
function Ao(e) {
	if (e && !(ko.indexOf(e) < 0)) return e;
}
// ../../HAS-STATION/node_modules/@simplewebauthn/browser/esm/methods/startRegistration.js
async function jo(e) {
	!e.optionsJSON && e.challenge && (console.warn("startRegistration() was not called correctly. It will try to continue with the provided options, but this call should be refactored to use the expected call structure instead. See https://simplewebauthn.dev/docs/packages/browser#typeerror-cannot-read-properties-of-undefined-reading-challenge for more information."), e = { optionsJSON: e });
	let { optionsJSON: t, useAutoRegister: n = !1 } = e;
	if (!I()) throw Error("WebAuthn is not supported in this browser");
	let r = {
		...t,
		challenge: Co(t.challenge),
		user: {
			...t.user,
			id: Co(t.user.id)
		},
		excludeCredentials: t.excludeCredentials?.map(To)
	}, i = {};
	n && (i.mediation = "conditional"), i.publicKey = r, i.signal = Oo.createNewAbortSignal();
	let a;
	try {
		a = await navigator.credentials.create(i);
	} catch (e) {
		throw Do({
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
		Mo("getPublicKeyAlgorithm()", e);
	}
	let f;
	if (typeof c.getPublicKey == "function") try {
		let e = c.getPublicKey();
		e !== null && (f = F(e));
	} catch (e) {
		Mo("getPublicKey()", e);
	}
	let ee;
	if (typeof c.getAuthenticatorData == "function") try {
		ee = F(c.getAuthenticatorData());
	} catch (e) {
		Mo("getAuthenticatorData()", e);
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
			authenticatorData: ee
		},
		type: l,
		clientExtensionResults: a.getClientExtensionResults(),
		authenticatorAttachment: Ao(a.authenticatorAttachment)
	};
}
function Mo(e, t) {
	console.warn(`The browser extension that intercepted this WebAuthn API call incorrectly implemented ${e}. You should report this error to them.\n`, t);
}
// ../../HAS-STATION/node_modules/@simplewebauthn/browser/esm/helpers/browserSupportsWebAuthnAutofill.js
function No() {
	if (!I()) return Po.stubThis(new Promise((e) => e(!1)));
	let e = globalThis.PublicKeyCredential;
	return e?.isConditionalMediationAvailable === void 0 ? Po.stubThis(new Promise((e) => e(!1))) : Po.stubThis(e.isConditionalMediationAvailable());
}
var Po = { stubThis: (e) => e };
// ../../HAS-STATION/node_modules/@simplewebauthn/browser/esm/helpers/identifyAuthenticationError.js
function Fo({ error: e, options: t }) {
	let { publicKey: n } = t;
	if (!n) throw Error("options was missing required publicKey property");
	if (e.name === "AbortError") {
		if (t.signal instanceof AbortSignal) return new L({
			message: "Authentication ceremony was sent an abort signal",
			code: "ERROR_CEREMONY_ABORTED",
			cause: e
		});
	} else if (e.name === "NotAllowedError") return new L({
		message: e.message,
		code: "ERROR_PASSTHROUGH_SEE_CAUSE_PROPERTY",
		cause: e
	});
	else if (e.name === "SecurityError") {
		let t = globalThis.location.hostname;
		if (!Eo(t)) return new L({
			message: `${globalThis.location.hostname} is an invalid domain`,
			code: "ERROR_INVALID_DOMAIN",
			cause: e
		});
		if (n.rpId !== t) return new L({
			message: `The RP ID "${n.rpId}" is invalid for this domain`,
			code: "ERROR_INVALID_RP_ID",
			cause: e
		});
	} else if (e.name === "UnknownError") return new L({
		message: "The authenticator was unable to process the specified options, or could not create a new assertion signature",
		code: "ERROR_AUTHENTICATOR_GENERAL_ERROR",
		cause: e
	});
	return e;
}
// ../../HAS-STATION/node_modules/@simplewebauthn/browser/esm/methods/startAuthentication.js
async function Io(e) {
	!e.optionsJSON && e.challenge && (console.warn("startAuthentication() was not called correctly. It will try to continue with the provided options, but this call should be refactored to use the expected call structure instead. See https://simplewebauthn.dev/docs/packages/browser#typeerror-cannot-read-properties-of-undefined-reading-challenge for more information."), e = { optionsJSON: e });
	let { optionsJSON: t, useBrowserAutofill: n = !1, verifyBrowserAutofillInput: r = !0 } = e;
	if (!I()) throw Error("WebAuthn is not supported in this browser");
	let i;
	t.allowCredentials?.length !== 0 && (i = t.allowCredentials?.map(To));
	let a = {
		...t,
		challenge: Co(t.challenge),
		allowCredentials: i
	}, o = {};
	if (n) {
		if (!await No()) throw Error("Browser does not support WebAuthn autofill");
		if (document.querySelectorAll("input[autocomplete$='webauthn']").length < 1 && r) throw Error("No <input> with \"webauthn\" as the only or last value in its `autocomplete` attribute was detected");
		o.mediation = "conditional", a.allowCredentials = [];
	}
	o.publicKey = a, o.signal = Oo.createNewAbortSignal();
	let s;
	try {
		s = await navigator.credentials.get(o);
	} catch (e) {
		throw Fo({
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
		authenticatorAttachment: Ao(s.authenticatorAttachment)
	};
}
// recovery-admin-row/src/portal-login.js
async function Lo(e) {
	let t = await fetch("/auth-api/resolve-login", {
		method: "POST",
		headers: { "Content-Type": "application/json" },
		body: JSON.stringify({ identifier: e })
	}), n = await t.json();
	if (!t.ok) throw Error(n.error || "Unable to sign in. Try again.");
	return n.email;
}
var Ro = document.getElementById("has-login-form"), zo = document.getElementById("has-login-email"), Bo = document.getElementById("has-login-password"), Vo = document.getElementById("has-signin"), Ho = document.getElementById("has-login-status"), Uo = document.getElementById("toggle-password"), Wo = I(), R = typeof navigator < "u" && /iPhone|iPod|Android.*Mobile/i.test(navigator.userAgent || "") && Wo;
Wo && Ro.insertAdjacentHTML("afterbegin", `<div class="mobile-passkey-login"><button id="mobile-passkey-signin" type="button" aria-label="Sign in with Face ID / Passkey" title="Sign in with Face ID / Passkey" disabled><svg viewBox="0 0 48 48" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M16 5H10a5 5 0 0 0-5 5v6M32 5h6a5 5 0 0 1 5 5v6M43 32v6a5 5 0 0 1-5 5h-6M16 43h-6a5 5 0 0 1-5-5v-6M16 17v5M32 17v5M25 17v11h-4M16 32c4 5 12 5 16 0"/></svg><span class="faceid-copy"><strong class="mobile-faceid-caption">${R ? "Face ID / fingerprint / device PIN" : "Sign in with passkey"}</strong><small>${R ? "Use your passkey with Face ID, fingerprint, or device PIN." : "Use your device for a fast, secure sign in."}</small></span><span class="faceid-card-arrow" aria-hidden="true">→</span></button><p id="mobile-passkey-help">Use Face ID to sign in.<br>First time? Sign in below to set it up.</p><div id="mobile-passkey-recovery" role="status" aria-live="polite" hidden><strong>Reconnect Face ID</strong><p>This passkey was removed from HAS-Station. The saved copy on your phone is no longer linked. Sign in below and verify your account, then add a new passkey.</p><button id="mobile-passkey-rebind" type="button">Sign in and rebind Face ID</button></div></div><div class="login-or" aria-hidden="true"><span>OR</span></div>`), Ro.insertAdjacentHTML("afterend", "\n<section id=\"passkey-panel\" hidden aria-labelledby=\"passkey-title\">\n  <h3 id=\"passkey-title\">Verify your passkey</h3><p id=\"passkey-description\"></p>\n  <p class=\"passkey-note\">On a shared computer, use your personal phone or security key. Avoid saving a passkey in a shared Windows account.</p>\n  <label id=\"passkey-name-label\" hidden>Passkey name (optional)<input id=\"passkey-name\" maxlength=\"80\" placeholder=\"My phone or security key\" autocomplete=\"off\"></label>\n  <button id=\"passkey-action\" type=\"button\">Continue with passkey</button>\n  <p class=\"passkey-note\">Lost all passkeys? <a href=\"/cant-login?issue=lost-passkey\">Recover your passkey</a>.</p>\n  <button id=\"factor-back\" class=\"login-link\" type=\"button\">Back to sign in</button>\n</section>\n<section id=\"security-panel\" hidden><h3>Passkeys</h3><p>Each phone, computer, or security key can have its own passkey.</p><ul id=\"passkey-list\"></ul><label>Passkey name (optional)<input id=\"backup-name\" maxlength=\"80\" placeholder=\"This phone or computer\" autocomplete=\"off\"></label><button id=\"add-passkey\" type=\"button\">Add this device</button><button id=\"add-other-passkey\" type=\"button\">Add a phone or another device</button><button id=\"add-security-key\" type=\"button\">Add a backup security key</button><button id=\"security-continue\" type=\"button\">Continue to HAS-STATION</button></section>\n<section id=\"device-passkey-panel\" hidden><h3>Add a passkey for this device</h3><p>This phone or computer does not have a passkey yet. Add one to sign in with Face ID, Windows Hello, or a fingerprint next time.</p><label>Passkey name (optional)<input id=\"device-passkey-name\" maxlength=\"80\" placeholder=\"This phone or computer\" autocomplete=\"off\"></label><button id=\"save-device-passkey\" type=\"button\">Add a passkey</button><button id=\"skip-device-passkey\" class=\"login-link\" type=\"button\">Not now</button></section>\n<div id=\"login-tools\"><button id=\"verify-email\" class=\"login-link\" type=\"button\" hidden>Send verification email</button><button id=\"switch-account\" class=\"login-link\" type=\"button\" hidden>Sign in with another account</button></div>");
var z = (e) => document.getElementById(e);
z("login-tools").after(Ho);
var B = document.createElement("dialog");
B.id = "passkey-confirm-dialog", B.setAttribute("aria-labelledby", "passkey-confirm-title"), B.setAttribute("aria-describedby", "passkey-confirm-description"), B.innerHTML = "<div class=\"passkey-dialog-icon\" aria-hidden=\"true\"><svg viewBox=\"0 0 32 32\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.8\"><rect x=\"7\" y=\"14\" width=\"18\" height=\"14\" rx=\"4\"/><path d=\"M11 14V9a5 5 0 0 1 10 0v5M16 20v3\"/></svg></div><h2 id=\"passkey-confirm-title\">Create your passkey</h2><p id=\"passkey-confirm-description\"></p><div class=\"passkey-dialog-actions\"></div>", document.body.append(B);
var V = document.createElement("button");
V.type = "button", V.className = "passkey-dialog-cancel", V.textContent = "Cancel", V.hidden = !0, B.querySelector(".passkey-dialog-actions").append(V);
function Go(e = !1) {
	z("passkey-confirm-title").textContent = e ? "Confirm on your device" : "Create your passkey", z("passkey-confirm-description").textContent = e ? "Complete the passkey prompt on your device. You can cancel and try again." : "Use Face ID or your device passcode to securely save a passkey on your iPhone.", B.open || (B.showModal ? B.showModal() : B.setAttribute("open", ""));
}
function Ko() {
	B.close ? B.close() : B.removeAttribute("open");
}
B.addEventListener("cancel", (e) => {
	e.preventDefault(), V.onclick?.();
});
function qo(t, n = 6e4) {
	return e(t, {
		timeoutMs: n,
		abort: () => Oo.cancelCeremony(),
		onCancel: (e) => {
			V.hidden = !e, V.onclick = e, e ? Go(!0) : Ko();
		}
	});
}
var H, U, W = !1, G = !1, K = !1, q = !1, J = !1, Jo = !1, Yo = !1, Y = { enrolled: !1 };
function Xo(e) {
	if (R) {
		try {
			localStorage.setItem("has-mobile-passkey-enabled", e ? "1" : "0");
		} catch {}
		if (e) try {
			sessionStorage.removeItem("has-passkey-auto-signout");
		} catch {}
	}
}
function Zo() {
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
async function Qo() {
	if (!R || as || Jo || Yo || J || G || !H || Ro.hidden || document.visibilityState === "hidden" || zo.value || Bo.value || !Zo()) return !1;
	try {
		if (sessionStorage.getItem("has-passkey-auto-signout")) return sessionStorage.removeItem("has-passkey-auto-signout"), Yo = !0, !1;
	} catch {}
	return Jo = !0, await bs(!0), !0;
}
function $o() {
	J = !0, Xo(!1), Z("has-login-form"), z("mobile-passkey-recovery").hidden = !1, z("mobile-passkey-help").hidden = !0, z("mobile-passkey-signin").setAttribute("aria-label", "Try another Face ID / Passkey"), X("This passkey is no longer linked. Sign in below to reconnect Face ID.", !0), z("mobile-passkey-recovery").scrollIntoView?.({
		block: "center",
		behavior: "smooth"
	});
}
function es() {
	q = !1, Z("device-passkey-panel"), z("device-passkey-panel").querySelector("h3").textContent = J ? "Reconnect Face ID on this phone" : "Add a passkey for this device", z("device-passkey-panel").querySelector("p").textContent = J ? "Your account is verified. Add a new passkey to restore direct Face ID sign-in on this phone." : "This phone or computer does not have a passkey yet. Add one to sign in with Face ID, Windows Hello, or a fingerprint next time.", z("save-device-passkey").textContent = J ? "Bind Face ID again" : "Add a passkey", X("");
}
Wo && (z("mobile-passkey-rebind").onclick = () => {
	G || ($o(), z("mobile-passkey-signin").hidden = !0, U?.email && !zo.value && (zo.value = U.email), zo.focus?.());
});
function ts() {
	try {
		return typeof localStorage > "u" || !U?.uid ? null : JSON.parse(localStorage.getItem("has-device-passkeys:" + U.uid) || "[]");
	} catch {
		return null;
	}
}
function ns(e) {
	let t = ts();
	if (e && t && !t.includes(e)) {
		t.push(e);
		try {
			localStorage.setItem("has-device-passkeys:" + U.uid, JSON.stringify(t));
		} catch {}
	}
}
function rs(e = []) {
	let t = ts();
	return !t || e.some((e) => t.includes(e));
}
var is = new URLSearchParams(location.search).has("reauth"), as = new URLSearchParams(location.search).get("security") === "passkeys";
function X(e, t = !1) {
	Ho.textContent = e, Ho.classList.toggle("has-login-error", t);
}
function Z(e) {
	for (let t of [
		"has-login-form",
		"passkey-panel",
		"security-panel",
		"device-passkey-panel"
	]) z(t).hidden = t !== e;
	z("switch-account").hidden = e === "has-login-form";
}
var os = t(navigator);
for (let e of ["passkey-name", "device-passkey-name"]) z(e).value = os;
z("backup-name").placeholder = os;
function ss(e) {
	z("passkey-action").hidden = !1, Y = {
		...Y,
		...e
	}, Y.deviceEnrollment = e.deviceEnrollment === !0, K = Y.deviceEnrollment || !e.enrolled, Z("passkey-panel"), z("passkey-title").textContent = Y.deviceEnrollment ? "Create a passkey on this phone" : K ? "Create your passkey" : "Verify your passkey", z("passkey-description").textContent = Y.deviceEnrollment ? "Your password is verified. Save a passkey on this phone using Face ID, fingerprint, or your device PIN. Your other passkeys will stay active." : K ? "After email and password, use Face ID, fingerprint, Windows Hello or a security key to protect your account." : "Confirm using your passkey with Face ID, fingerprint, Windows Hello or a security key.", z("passkey-action").textContent = K ? "Create a passkey" : "Continue with passkey", z("passkey-name-label").hidden = !K, z("passkey-action").disabled = K && !Y.deviceEnrollment && !e.enrollmentApproved, z("factor-back").hidden = !1, z("passkey-authenticator-fallback")?.remove(), X(K && !Y.deviceEnrollment && !e.enrollmentApproved ? "Contact your administrator to verify your employee identity and authorize first-time setup. No phone number is needed." : ""), I() || (z("passkey-action").disabled = !0, X("This browser cannot use passkeys. Use an updated browser. If you lost all passkeys, contact your administrator for an identity check and security reset.", !0));
}
function cs() {
	z("passkey-action").disabled = !I() || !(!K || Y.deviceEnrollment || Y.enrollmentApproved);
}
async function ls(e) {
	if (e.passkeyOperation === "create" && (e.name === "NotAllowedError" || [
		"PASSKEY_WAIT_TIMEOUT",
		"PASSKEY_WAIT_CANCELLED",
		"ERROR_CEREMONY_ABORTED"
	].includes(e.code) || e.cause?.name === "NotAllowedError")) {
		X("Passkey creation was cancelled or timed out. " + (/GSA\//i.test(navigator.userAgent || "") ? "Open HAS-Station directly in Safari, sign in with your email and password, then create the passkey again." : "Try again and allow your device’s passkey prompt. On iPhone, check your password and passkey provider settings. If you opened this page from an email link in a protected browser (for example Mimecast, with a “Time Remaining” timer), passkeys cannot work there: open Microsoft Edge or Chrome yourself, go to has-station.com and sign in again."), !0);
		return;
	}
	if (e.code === "PASSKEY_WAIT_TIMEOUT" || e.code === "PASSKEY_WAIT_CANCELLED") {
		X(e.code === "PASSKEY_WAIT_TIMEOUT" ? "Your device did not finish the passkey request. Try again, or choose another sign-in method." : "Passkey request cancelled. Try again, or choose another sign-in method.", !0);
		return;
	}
	if (e.code === "PASSKEY_REAUTH_REQUIRED") {
		ss({
			...Y,
			enrolled: !0,
			recovery: !1
		}), X("Verify your passkey again to manage account security.");
		return;
	}
	if (e.code === "REAUTH_REQUIRED" || e.code === "PASSKEY_REQUIRED") return J && R ? $o() : (Z("has-login-form"), X("Enter your email and password again, then verify your passkey.", !0));
	let t = e.name === "InvalidStateError" || e.code === "ERROR_AUTHENTICATOR_PREVIOUSLY_REGISTERED" || /previously registered|already registered/i.test(e.message || "");
	t && !J && Y.enrolled ? (q = !1, ss({
		...Y,
		deviceEnrollment: !1
	}), X("A passkey is already saved. Tap Continue with passkey to verify it.")) : t ? (q = !1, X(J ? "Your phone still has the old passkey. Remove the outdated HAS-Station entry from your phone’s saved passwords/passkeys, then tap Bind Face ID again." : "A passkey for this account is already saved in the selected authenticator. You can continue, or choose another device to add a different passkey.")) : X(e.name === "NotAllowedError" || e.code === "ERROR_CEREMONY_ABORTED" || e.code === "ERROR_PASSTHROUGH_SEE_CAUSE" && e.cause?.name === "NotAllowedError" ? "Passkey verification was cancelled or timed out. Try again. If you lost all passkeys, contact your administrator for an identity check and security reset." : e.message || "Unable to verify. Please try again.", !0);
}
async function Q(e) {
	if (G) return;
	G = !0;
	let t = [...document.querySelectorAll("#device-passkey-panel button,#passkey-panel button,#security-panel button")], n = t.map((e) => e.disabled);
	t.forEach((e) => e.disabled = !0);
	try {
		await e();
	} catch (e) {
		await ls(e);
	} finally {
		G = !1, t.forEach((e, t) => e.disabled = n[t]), cs();
	}
}
async function us() {
	let e = await $("/credentials");
	Z("security-panel");
	let t = e.credentials.length <= 1;
	z("passkey-list").replaceChildren(...e.credentials.map((e) => {
		let n = document.createElement("li"), r = document.createElement("span"), i = document.createElement("small"), a = document.createElement("button");
		return r.textContent = e.name, i.textContent = "Added " + new Date(e.created).toLocaleDateString() + (e.lastUsed ? " · Last used " + new Date(e.lastUsed).toLocaleDateString() : " · Not used yet"), a.type = "button", a.textContent = "Remove", a.className = "login-link", a.disabled = t, a.onclick = () => {
			window.confirm("Remove this passkey? Other signed-in devices will need to verify again.") && Q(async () => {
				await $("/credentials/remove", { id: e.id }), await us(), X("Passkey removed from HAS-Station. Saved copies on your devices will no longer sign in. Use another sign-in method to add a new passkey.");
			});
		}, n.append(r, i, a), n;
	}));
}
async function ds() {
	if (J) return es();
	as ? (await us(), X("")) : q ? (q = !1, Z("device-passkey-panel"), X("")) : hs();
}
function fs(e, t) {
	return new Promise((n, r) => {
		let i = document.createElement("button");
		i.type = "button", i.className = "passkey-dialog-continue", i.textContent = "Continue with Face ID", V.before(i), X(""), Go(), V.hidden = !1, V.onclick = () => {
			i.remove(), V.hidden = !0, V.onclick = null, Ko(), r(Object.assign(/* @__PURE__ */ Error("Cancelled"), { code: "PASSKEY_WAIT_CANCELLED" }));
		}, i.onclick = () => {
			i.remove(), X("Confirm in your iPhone’s passkey prompt…"), qo(() => jo({ optionsJSON: e }), t).then(n, r);
		};
	});
}
async function ps(e, t = !1, n = !1, r = !1) {
	e ||= n ? "Security key" : t ? "Phone or other device" : os;
	let i = r ? "/device/register" : "/register", a = await $(i + "/options", {});
	R && !t && (a.options.authenticatorSelection = {
		...a.options.authenticatorSelection,
		authenticatorAttachment: "platform"
	}, a.options.hints = ["client-device"]), t && (a.options.authenticatorSelection = {
		...a.options.authenticatorSelection,
		authenticatorAttachment: "cross-platform"
	}, a.options.hints = n ? ["security-key"] : ["hybrid", "security-key"]);
	let o = t ? 12e4 : 6e4, s;
	try {
		s = R ? await fs(a.options, o) : await qo(() => jo({ optionsJSON: a.options }), o);
	} catch (e) {
		throw e.passkeyOperation = "create", e;
	}
	let c = await $(i + "/verify", {
		requestId: a.requestId,
		response: s,
		name: e
	});
	Xo(!0), J = !1, Y.deviceEnrollment = !1, Wo && (z("mobile-passkey-recovery").hidden = !0, z("mobile-passkey-signin").hidden = !1, z("mobile-passkey-help").hidden = !1), ns(c.credentialId), Y = {
		...Y,
		enrolled: !0,
		recovery: !1,
		requirePasskey: !1,
		credentialIds: [.../* @__PURE__ */ new Set([...Y.credentialIds || [], c.credentialId])]
	}, q = !1, as || z("security-panel") && !z("security-panel").hidden ? (await us(), X("Passkey added.")) : hs();
}
function ms() {
	let e = new URLSearchParams(location.search).get("next") || "/home";
	return /^\/(?:home|profile|admin|hr|qa|QA|has-(?:pbb(?:-[a-z-]+)?|form|report(?:-dashboard)?|checklist)|attendance-request|approval-workflow)(?:\.html)?(?:\?[^#]*)?$/.test(e) ? e : "/home";
}
function hs() {
	for (let e of ["localStorage", "sessionStorage"]) try {
		window[e].setItem("mufc_login_origin", "has");
		for (let t of [
			"mufc_allow_app_entry",
			"mufc_auth_session_started_at",
			"mufc_auth_last_activity_at"
		]) window[e].setItem(t, String(Date.now()));
	} catch {}
	location.replace(ms());
}
async function $(e, t) {
	let n = await fetch("/auth-api" + e, {
		method: t === void 0 ? "GET" : "POST",
		headers: {
			Authorization: "Bearer " + await U.getIdToken(),
			...t === void 0 ? {} : { "Content-Type": "application/json" }
		},
		...t === void 0 ? {} : { body: JSON.stringify(t) }
	}), r = await n.json();
	if (!n.ok) throw Object.assign(Error(r.error || "Authentication failed. Please try again."), { code: r.code });
	if (r.customToken) {
		let e = W;
		W = !0;
		try {
			U = (await Di(H, r.customToken)).user;
		} finally {
			W = e;
		}
	}
	return r;
}
var gs = /* @__PURE__ */ new Map(), _s = 6e4;
async function vs(e = U) {
	if (!e) return;
	let t = z("verify-email"), n = "has-email-verification:" + e.uid + ":" + (e.email || ""), r = gs.get(n);
	if (r?.pending) return r.pending;
	let i = r?.sentAt || 0;
	try {
		i = Math.max(i, Number(sessionStorage.getItem(n)) || 0);
	} catch {}
	if (t.hidden = !1, t.textContent = "Resend verification email", Date.now() - i < _s) {
		X("Verification email already sent. Check your inbox and spam folder, then sign in again. Please wait a minute before resending.");
		return;
	}
	t.disabled = !0, X("Sending verification email…");
	let a = {
		sentAt: i,
		pending: null
	};
	return gs.set(n, a), a.pending = (async () => {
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
			U?.uid === e.uid && X("Verification email sent. Check your inbox and spam folder, then sign in again.");
		} catch (t) {
			if (t.code === "auth/too-many-requests") {
				a.sentAt = Date.now();
				try {
					sessionStorage.setItem(n, String(a.sentAt));
				} catch {}
			}
			U?.uid === e.uid && X(t.code === "auth/too-many-requests" ? "Too many email requests. Please wait before trying again." : "Unable to send verification email. Tap Resend verification email to try again.", !0);
		} finally {
			a.pending = null, t.disabled = !1;
		}
	})(), a.pending;
}
async function ys(e) {
	U = e;
	try {
		let e = await $("/status");
		if (z("verify-email").hidden = !0, J && !e.needsReauthentication && (Y = {
			...Y,
			...e
		}, e.verified)) return es();
		if (Y = {
			...Y,
			...e
		}, e.verified && is && !e.recentPasskey) {
			ss({
				...e,
				enrolled: !0
			});
			return;
		}
		if (e.verified && !as) return hs();
		if (R && (!e.enrolled || J || !rs(e.credentialIds || [])) && e.passwordEnrollmentAllowed && !e.verified && !e.needsReauthentication) {
			ss({
				...e,
				deviceEnrollment: !0
			});
			return;
		}
		if (!W && await Qo()) return;
		if (e.needsReauthentication) {
			Z("has-login-form"), X("Enter your email and password again to continue.");
			return;
		}
		e.verified && !e.recentPasskey ? ss({
			...e,
			enrolled: !0
		}) : e.verified ? (await us(), X("")) : ss(e);
	} catch (t) {
		if (z("verify-email").hidden = t.code !== "EMAIL_VERIFICATION_REQUIRED", t.code === "EMAIL_VERIFICATION_REQUIRED") {
			Z("has-login-form"), await vs(e);
			return;
		}
		throw t;
	}
}
async function bs(e = !1) {
	if (!G && H) {
		G = W = !0, z("mobile-passkey-signin").disabled = !0, z("mobile-passkey-signin").setAttribute("aria-busy", "true"), Vo.disabled = !0, X("Confirm with Face ID or your phone’s passkey…");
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
			let n = await qo(() => Io({ optionsJSON: t.options })), r = await e("verify", {
				requestId: t.requestId,
				response: n
			}), i = await Di(H, r.customToken);
			Xo(!0), J = !1, z("mobile-passkey-recovery").hidden = !0, await ys(i.user);
		} catch (t) {
			if (t.code === "PASSKEY_NOT_REGISTERED") {
				$o();
				return;
			}
			let n = t.name === "NotAllowedError" || /CANCEL|ABORT/i.test(t.code || "");
			e && (n || t.name === "SecurityError" || t.name === "InvalidStateError") ? X("Tap the Face ID icon to sign in, or use your password below.") : X(n ? "Passkey sign-in was cancelled. Try again or sign in below." : t.message || "Unable to sign in. Use your password below to add a passkey for this phone.", !0);
		} finally {
			G = W = !1, document.getElementById("mobile-passkey-signin").disabled = !1, document.getElementById("mobile-passkey-signin").removeAttribute("aria-busy"), Vo.disabled = !1;
		}
	}
}
Wo && (z("mobile-passkey-signin").onclick = () => bs(), document.addEventListener("visibilitychange", () => {
	document.visibilityState === "visible" && !U && Qo();
})), z("factor-back").onclick = () => {
	Z("has-login-form"), X("");
}, z("passkey-action").onclick = () => Q(async () => {
	if (X(K ? "Follow your device instructions to create a passkey…" : "Confirm on your device…"), K) return ps(z("passkey-name").value.trim() || (R ? "My phone" : ""), !1, !1, Y.deviceEnrollment);
	let e = await $("/authenticate/options", {});
	e.options.hints = ["client-device"];
	let t = await qo(() => Io({ optionsJSON: e.options }));
	await $("/authenticate/verify", {
		requestId: e.requestId,
		response: t
	}), t?.id && ns(t.id), Y = {
		...Y,
		recentPasskey: !0
	}, t?.id && ts() && !ts().includes(t.id) && (q = !0), await ds();
}), z("add-security-key").onclick = () => Q(() => ps(z("backup-name").value.trim() || "Backup security key", !0, !0)), z("add-other-passkey").onclick = () => Q(async () => {
	X("On this computer, choose another device in the system prompt. Scan the computer QR code with your phone, keep Bluetooth on, and save the passkey on your phone."), await ps(z("backup-name").value.trim() || "Phone or other device", !0);
}), z("add-passkey").onclick = () => Q(() => ps(z("backup-name").value.trim())), z("save-device-passkey").onclick = () => Q(() => ps(z("device-passkey-name").value.trim())), z("skip-device-passkey").onclick = () => {
	q = !1, hs();
}, z("security-continue").onclick = hs, z("switch-account").onclick = () => Q(async () => {
	Yo = !0, await $("/logout", {}), await Pi(H), U = null, Z("has-login-form"), X("");
}), Uo.onclick = () => {
	let e = Bo.type === "password";
	Bo.type = e ? "text" : "password", Uo.textContent = e ? "Hide" : "Show", Uo.setAttribute("aria-pressed", String(e)), Uo.setAttribute("aria-label", e ? "Hide password" : "Show password");
}, Ro.onsubmit = async (e) => {
	if (e.preventDefault(), !G && H) {
		G = W = !0, Vo.disabled = !0, X("Checking sign-in…");
		try {
			await ys((await ki(H, await Lo(zo.value.trim()), Bo.value)).user);
		} catch (e) {
			X(e.code === "auth/too-many-requests" ? "Too many attempts. Please wait and try again." : e.code?.startsWith("auth/") ? "Unable to sign in. Check your email and password." : e.message, !0);
		} finally {
			Bo.value = "", G = W = !1, Vo.disabled = !1;
		}
	}
}, z("verify-email").onclick = () => vs();
try {
	let e = await fetch("/__/firebase/init.json");
	if (!e.ok) throw Error("Configuration unavailable");
	H = xo(Jt(await e.json())), await Ai(H, Hi), Vo.disabled = !1, X(""), Wo && (z("mobile-passkey-signin").disabled = !1), Ni(H, (e) => {
		e && !W ? ys(e).catch(async (e) => {
			await Qo() || X(e.message, !0);
		}) : e || (U = null, Z("has-login-form"), z("verify-email").hidden = !0, Vo.disabled = !1, W || Qo());
	});
} catch {
	X("Unable to connect. Please reload and try again.", !0);
}
