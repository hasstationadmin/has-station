// node_modules/@firebase/util/dist/postinstall.mjs
var e = () => void 0, t = function(e) {
	let t = [], n = 0;
	for (let r = 0; r < e.length; r++) {
		let i = e.charCodeAt(r);
		i < 128 ? t[n++] = i : i < 2048 ? (t[n++] = i >> 6 | 192, t[n++] = i & 63 | 128) : (i & 64512) == 55296 && r + 1 < e.length && (e.charCodeAt(r + 1) & 64512) == 56320 ? (i = 65536 + ((i & 1023) << 10) + (e.charCodeAt(++r) & 1023), t[n++] = i >> 18 | 240, t[n++] = i >> 12 & 63 | 128, t[n++] = i >> 6 & 63 | 128, t[n++] = i & 63 | 128) : (t[n++] = i >> 12 | 224, t[n++] = i >> 6 & 63 | 128, t[n++] = i & 63 | 128);
	}
	return t;
}, n = function(e) {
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
}, r = {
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
	encodeString(e, n) {
		return this.HAS_NATIVE_SUPPORT && !n ? btoa(e) : this.encodeByteArray(t(e), n);
	},
	decodeString(e, t) {
		return this.HAS_NATIVE_SUPPORT && !t ? atob(e) : n(this.decodeStringToByteArray(e, t));
	},
	decodeStringToByteArray(e, t) {
		this.init_();
		let n = t ? this.charToByteMapWebSafe_ : this.charToByteMap_, r = [];
		for (let t = 0; t < e.length;) {
			let a = n[e.charAt(t++)], o = t < e.length ? n[e.charAt(t)] : 0;
			++t;
			let s = t < e.length ? n[e.charAt(t)] : 64;
			++t;
			let c = t < e.length ? n[e.charAt(t)] : 64;
			if (++t, a == null || o == null || s == null || c == null) throw new i();
			let l = a << 2 | o >> 4;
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
}, i = class extends Error {
	constructor() {
		super(...arguments), this.name = "DecodeBase64StringError";
	}
}, a = function(e) {
	let n = t(e);
	return r.encodeByteArray(n, !0);
}, o = function(e) {
	return a(e).replace(/\./g, "");
}, s = function(e) {
	try {
		return r.decodeString(e, !0);
	} catch (e) {
		console.error("base64Decode failed: ", e);
	}
	return null;
};
function c() {
	if (typeof self < "u") return self;
	if (typeof window < "u") return window;
	if (typeof global < "u") return global;
	throw Error("Unable to locate global object.");
}
var l = () => c().__FIREBASE_DEFAULTS__, u = () => {
	if (typeof process > "u" || process.env === void 0) return;
	let e = process.env.__FIREBASE_DEFAULTS__;
	if (e) return JSON.parse(e);
}, d = () => {
	if (typeof document > "u") return;
	let e;
	try {
		e = document.cookie.match(/__FIREBASE_DEFAULTS__=([^;]+)/);
	} catch {
		return;
	}
	let t = e && s(e[1]);
	return t && JSON.parse(t);
}, f = () => {
	try {
		return e() || l() || u() || d();
	} catch (e) {
		console.info(`Unable to get __FIREBASE_DEFAULTS__ due to: ${e}`);
		return;
	}
}, ee = (e) => f()?.emulatorHosts?.[e], te = () => f()?.config, ne = (e) => f()?.[`_${e}`], re = class {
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
function ie() {
	return typeof window < "u" && !!(window.cordova || window.phonegap || window.PhoneGap) && /ios|iphone|ipod|ipad|android|blackberry|iemobile/i.test(p());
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
	let e = p();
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
var de = "FirebaseError", m = class e extends Error {
	constructor(t, n, r) {
		super(n), this.code = t, this.customData = r, this.name = de, Object.setPrototypeOf(this, e.prototype), Error.captureStackTrace && Error.captureStackTrace(this, fe.prototype.create);
	}
}, fe = class {
	constructor(e, t, n) {
		this.service = e, this.serviceName = t, this.errors = n;
	}
	create(e, ...t) {
		let n = t[0] || {}, r = `${this.service}/${e}`, i = this.errors[e], a = i ? pe(i, n) : "Error";
		return new m(r, `${this.serviceName}: ${a} (${r}).`, n);
	}
};
function pe(e, t) {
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
function me(e) {
	for (let t in e) if (Object.prototype.hasOwnProperty.call(e, t)) return !1;
	return !0;
}
function h(e, t) {
	if (e === t) return !0;
	let n = Object.keys(e), r = Object.keys(t);
	for (let i of n) {
		if (!r.includes(i)) return !1;
		let n = e[i], a = t[i];
		if (he(n) && he(a)) {
			if (!h(n, a)) return !1;
		} else if (n !== a) return !1;
	}
	for (let e of r) if (!n.includes(e)) return !1;
	return !0;
}
function he(e) {
	return typeof e == "object" && !!e;
}
function ge(e) {
	let t = [];
	for (let [n, r] of Object.entries(e)) Array.isArray(r) ? r.forEach((e) => {
		t.push(encodeURIComponent(n) + "=" + encodeURIComponent(e));
	}) : t.push(encodeURIComponent(n) + "=" + encodeURIComponent(r));
	return t.length ? "&" + t.join("&") : "";
}
function _e(e) {
	let t = {};
	return e.replace(/^\?/, "").split("&").forEach((e) => {
		if (e) {
			let [n, r] = e.split("=");
			t[decodeURIComponent(n)] = decodeURIComponent(r);
		}
	}), t;
}
function ve(e) {
	let t = e.indexOf("?");
	if (!t) return "";
	let n = e.indexOf("#", t);
	return e.substring(t, n > 0 ? n : void 0);
}
function ye(e, t) {
	let n = new be(e, t);
	return n.subscribe.bind(n);
}
var be = class {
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
		r = xe(e, [
			"next",
			"error",
			"complete"
		]) ? e : {
			next: e,
			error: t,
			complete: n
		}, r.next === void 0 && (r.next = Se), r.error === void 0 && (r.error = Se), r.complete === void 0 && (r.complete = Se);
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
function xe(e, t) {
	if (typeof e != "object" || !e) return !1;
	for (let n of t) if (n in e && typeof e[n] == "function") return !0;
	return !1;
}
function Se() {}
function g(e) {
	return e && e._delegate ? e._delegate : e;
}
function Ce(e) {
	try {
		return (e.startsWith("http://") || e.startsWith("https://") ? new URL(e).hostname : e).endsWith(".cloudworkstations.dev");
	} catch {
		return !1;
	}
}
async function we(e) {
	return (await fetch(e, { credentials: "include" })).ok;
}
// node_modules/@firebase/component/dist/esm/index.esm.js
var _ = class {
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
}, v = "[DEFAULT]", Te = class {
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
			if (De(e)) try {
				this.getOrInitializeService({ instanceIdentifier: v });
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
	clearInstance(e = v) {
		this.instancesDeferred.delete(e), this.instancesOptions.delete(e), this.instances.delete(e);
	}
	async delete() {
		let e = Array.from(this.instances.values());
		await Promise.all([...e.filter((e) => "INTERNAL" in e).map((e) => e.INTERNAL.delete()), ...e.filter((e) => "_delete" in e).map((e) => e._delete())]);
	}
	isComponentSet() {
		return this.component != null;
	}
	isInitialized(e = v) {
		return this.instances.has(e);
	}
	getOptions(e = v) {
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
			instanceIdentifier: Ee(e),
			options: t
		}), this.instances.set(e, n), this.instancesOptions.set(e, t), this.invokeOnInitCallbacks(n, e), this.component.onInstanceCreated)) try {
			this.component.onInstanceCreated(this.container, e, n);
		} catch {}
		return n || null;
	}
	normalizeInstanceIdentifier(e = v) {
		return this.component ? this.component.multipleInstances ? e : v : e;
	}
	shouldAutoInitialize() {
		return !!this.component && this.component.instantiationMode !== "EXPLICIT";
	}
};
function Ee(e) {
	return e === v ? void 0 : e;
}
function De(e) {
	return e.instantiationMode === "EAGER";
}
var Oe = class {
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
		let t = new Te(e, this);
		return this.providers.set(e, t), t;
	}
	getProviders() {
		return Array.from(this.providers.values());
	}
}, ke = [], y;
(function(e) {
	e[e.DEBUG = 0] = "DEBUG", e[e.VERBOSE = 1] = "VERBOSE", e[e.INFO = 2] = "INFO", e[e.WARN = 3] = "WARN", e[e.ERROR = 4] = "ERROR", e[e.SILENT = 5] = "SILENT";
})(y ||= {});
var Ae = {
	debug: y.DEBUG,
	verbose: y.VERBOSE,
	info: y.INFO,
	warn: y.WARN,
	error: y.ERROR,
	silent: y.SILENT
}, je = y.INFO, Me = {
	[y.DEBUG]: "log",
	[y.VERBOSE]: "log",
	[y.INFO]: "info",
	[y.WARN]: "warn",
	[y.ERROR]: "error"
}, Ne = (e, t, ...n) => {
	if (t < e.logLevel) return;
	let r = (/* @__PURE__ */ new Date()).toISOString(), i = Me[t];
	if (i) console[i](`[${r}]  ${e.name}:`, ...n);
	else throw Error(`Attempted to log a message with an invalid logType (value: ${t})`);
}, Pe = class {
	constructor(e) {
		this.name = e, this._logLevel = je, this._logHandler = Ne, this._userLogHandler = null, ke.push(this);
	}
	get logLevel() {
		return this._logLevel;
	}
	set logLevel(e) {
		if (!(e in y)) throw TypeError(`Invalid value "${e}" assigned to \`logLevel\``);
		this._logLevel = e;
	}
	setLogLevel(e) {
		this._logLevel = typeof e == "string" ? Ae[e] : e;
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
		this._userLogHandler && this._userLogHandler(this, y.DEBUG, ...e), this._logHandler(this, y.DEBUG, ...e);
	}
	log(...e) {
		this._userLogHandler && this._userLogHandler(this, y.VERBOSE, ...e), this._logHandler(this, y.VERBOSE, ...e);
	}
	info(...e) {
		this._userLogHandler && this._userLogHandler(this, y.INFO, ...e), this._logHandler(this, y.INFO, ...e);
	}
	warn(...e) {
		this._userLogHandler && this._userLogHandler(this, y.WARN, ...e), this._logHandler(this, y.WARN, ...e);
	}
	error(...e) {
		this._userLogHandler && this._userLogHandler(this, y.ERROR, ...e), this._logHandler(this, y.ERROR, ...e);
	}
}, Fe = (e, t) => t.some((t) => e instanceof t), Ie, Le;
function Re() {
	return Ie ||= [
		IDBDatabase,
		IDBObjectStore,
		IDBIndex,
		IDBCursor,
		IDBTransaction
	];
}
function ze() {
	return Le ||= [
		IDBCursor.prototype.advance,
		IDBCursor.prototype.continue,
		IDBCursor.prototype.continuePrimaryKey
	];
}
var Be = /* @__PURE__ */ new WeakMap(), Ve = /* @__PURE__ */ new WeakMap(), He = /* @__PURE__ */ new WeakMap(), Ue = /* @__PURE__ */ new WeakMap(), We = /* @__PURE__ */ new WeakMap();
function Ge(e) {
	let t = new Promise((t, n) => {
		let r = () => {
			e.removeEventListener("success", i), e.removeEventListener("error", a);
		}, i = () => {
			t(b(e.result)), r();
		}, a = () => {
			n(e.error), r();
		};
		e.addEventListener("success", i), e.addEventListener("error", a);
	});
	return t.then((t) => {
		t instanceof IDBCursor && Be.set(t, e);
	}).catch(() => {}), We.set(t, e), t;
}
function Ke(e) {
	if (Ve.has(e)) return;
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
	Ve.set(e, t);
}
var qe = {
	get(e, t, n) {
		if (e instanceof IDBTransaction) {
			if (t === "done") return Ve.get(e);
			if (t === "objectStoreNames") return e.objectStoreNames || He.get(e);
			if (t === "store") return n.objectStoreNames[1] ? void 0 : n.objectStore(n.objectStoreNames[0]);
		}
		return b(e[t]);
	},
	set(e, t, n) {
		return e[t] = n, !0;
	},
	has(e, t) {
		return e instanceof IDBTransaction && (t === "done" || t === "store") || t in e;
	}
};
function Je(e) {
	qe = e(qe);
}
function Ye(e) {
	return e === IDBDatabase.prototype.transaction && !("objectStoreNames" in IDBTransaction.prototype) ? function(t, ...n) {
		let r = e.call(Ze(this), t, ...n);
		return He.set(r, t.sort ? t.sort() : [t]), b(r);
	} : ze().includes(e) ? function(...t) {
		return e.apply(Ze(this), t), b(Be.get(this));
	} : function(...t) {
		return b(e.apply(Ze(this), t));
	};
}
function Xe(e) {
	return typeof e == "function" ? Ye(e) : (e instanceof IDBTransaction && Ke(e), Fe(e, Re()) ? new Proxy(e, qe) : e);
}
function b(e) {
	if (e instanceof IDBRequest) return Ge(e);
	if (Ue.has(e)) return Ue.get(e);
	let t = Xe(e);
	return t !== e && (Ue.set(e, t), We.set(t, e)), t;
}
var Ze = (e) => We.get(e);
// node_modules/idb/build/index.js
function Qe(e, t, { blocked: n, upgrade: r, blocking: i, terminated: a } = {}) {
	let o = indexedDB.open(e, t), s = b(o);
	return r && o.addEventListener("upgradeneeded", (e) => {
		r(b(o.result), e.oldVersion, e.newVersion, b(o.transaction), e);
	}), n && o.addEventListener("blocked", (e) => n(e.oldVersion, e.newVersion, e)), s.then((e) => {
		a && e.addEventListener("close", () => a()), i && e.addEventListener("versionchange", (e) => i(e.oldVersion, e.newVersion, e));
	}).catch(() => {}), s;
}
var $e = [
	"get",
	"getKey",
	"getAll",
	"getAllKeys",
	"count"
], et = [
	"put",
	"add",
	"delete",
	"clear"
], tt = /* @__PURE__ */ new Map();
function nt(e, t) {
	if (!(e instanceof IDBDatabase && !(t in e) && typeof t == "string")) return;
	if (tt.get(t)) return tt.get(t);
	let n = t.replace(/FromIndex$/, ""), r = t !== n, i = et.includes(n);
	if (!(n in (r ? IDBIndex : IDBObjectStore).prototype) || !(i || $e.includes(n))) return;
	let a = async function(e, ...t) {
		let a = this.transaction(e, i ? "readwrite" : "readonly"), o = a.store;
		return r && (o = o.index(t.shift())), (await Promise.all([o[n](...t), i && a.done]))[0];
	};
	return tt.set(t, a), a;
}
Je((e) => ({
	...e,
	get: (t, n, r) => nt(t, n) || e.get(t, n, r),
	has: (t, n) => !!nt(t, n) || e.has(t, n)
}));
// node_modules/@firebase/app/dist/esm/index.esm.js
var rt = class {
	constructor(e) {
		this.container = e;
	}
	getPlatformInfoString() {
		return this.container.getProviders().map((e) => {
			if (it(e)) {
				let t = e.getImmediate();
				return `${t.library}/${t.version}`;
			}
			return null;
		}).filter((e) => e).join(" ");
	}
};
function it(e) {
	return e.getComponent()?.type === "VERSION";
}
var at = "@firebase/app", ot = "0.16.5", x = new Pe("@firebase/app"), st = "@firebase/app-compat", ct = "@firebase/analytics-compat", lt = "@firebase/analytics", ut = "@firebase/app-check-compat", dt = "@firebase/app-check", ft = "@firebase/auth", pt = "@firebase/auth-compat", mt = "@firebase/crashlytics", ht = "@firebase/database", gt = "@firebase/data-connect", _t = "@firebase/database-compat", vt = "@firebase/functions", yt = "@firebase/functions-compat", bt = "@firebase/installations", xt = "@firebase/installations-compat", St = "@firebase/messaging", Ct = "@firebase/messaging-compat", wt = "@firebase/performance", Tt = "@firebase/performance-compat", Et = "@firebase/remote-config", Dt = "@firebase/remote-config-compat", Ot = "@firebase/storage", kt = "@firebase/storage-compat", At = "@firebase/firestore", jt = "@firebase/ai", Mt = "@firebase/firestore-compat", Nt = "firebase", Pt = "13.2.0", Ft = "[DEFAULT]", It = {
	[at]: "fire-core",
	[st]: "fire-core-compat",
	[lt]: "fire-analytics",
	[ct]: "fire-analytics-compat",
	[dt]: "fire-app-check",
	[ut]: "fire-app-check-compat",
	[ft]: "fire-auth",
	[pt]: "fire-auth-compat",
	[mt]: "fire-cls",
	[ht]: "fire-rtdb",
	[gt]: "fire-data-connect",
	[_t]: "fire-rtdb-compat",
	[vt]: "fire-fn",
	[yt]: "fire-fn-compat",
	[bt]: "fire-iid",
	[xt]: "fire-iid-compat",
	[St]: "fire-fcm",
	[Ct]: "fire-fcm-compat",
	[wt]: "fire-perf",
	[Tt]: "fire-perf-compat",
	[Et]: "fire-rc",
	[Dt]: "fire-rc-compat",
	[Ot]: "fire-gcs",
	[kt]: "fire-gcs-compat",
	[At]: "fire-fst",
	[Mt]: "fire-fst-compat",
	[jt]: "fire-vertex",
	"fire-js": "fire-js",
	[Nt]: "fire-js-all"
}, Lt = /* @__PURE__ */ new Map(), Rt = /* @__PURE__ */ new Map(), zt = /* @__PURE__ */ new Map();
function Bt(e, t) {
	try {
		e.container.addComponent(t);
	} catch (n) {
		x.debug(`Component ${t.name} failed to register with FirebaseApp ${e.name}`, n);
	}
}
function Vt(e) {
	let t = e.name;
	if (zt.has(t)) return x.debug(`There were multiple attempts to register component ${t}.`), !1;
	zt.set(t, e);
	for (let t of Lt.values()) Bt(t, e);
	for (let t of Rt.values()) Bt(t, e);
	return !0;
}
function Ht(e, t) {
	let n = e.container.getProvider("heartbeat").getImmediate({ optional: !0 });
	return n && n.triggerHeartbeat(), e.container.getProvider(t);
}
function S(e) {
	return e != null && e.settings !== void 0;
}
var C = new fe("app", "Firebase", {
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
}), Ut = class {
	constructor(e, t, n) {
		this._isDeleted = !1, this._options = { ...e }, this._config = { ...t }, this._name = t.name, this._automaticDataCollectionEnabled = t.automaticDataCollectionEnabled, this._container = n, this.container.addComponent(new _("app", () => this, "PUBLIC"));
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
		if (this.isDeleted) throw C.create("app-deleted", { appName: this._name });
	}
}, Wt = Pt;
function Gt(e, t = {}) {
	let n = e;
	typeof t != "object" && (t = { name: t });
	let r = {
		name: Ft,
		automaticDataCollectionEnabled: !0,
		...t
	}, i = r.name;
	if (typeof i != "string" || !i) throw C.create("bad-app-name", { appName: String(i) });
	if (n ||= te(), !n) throw C.create("no-options");
	let a = Lt.get(i);
	if (a) {
		if (!h(n, a.options)) throw C.create("duplicate-app", {
			appName: i,
			mismatchedParam: "options",
			oldValue: JSON.stringify(a.options),
			newValue: JSON.stringify(n)
		});
		if (h(r, a.config)) return a;
		throw C.create("duplicate-app", {
			appName: i,
			mismatchedParam: "config",
			oldValue: JSON.stringify(a.config),
			newValue: JSON.stringify(r)
		});
	}
	let o = new Oe(i);
	for (let e of zt.values()) o.addComponent(e);
	let s = new Ut(n, r, o);
	return Lt.set(i, s), s;
}
function Kt(e = Ft) {
	let t = Lt.get(e);
	if (!t && e === "[DEFAULT]" && te()) return Gt();
	if (!t) throw C.create("no-app", { appName: e });
	return t;
}
function qt(e, t, n) {
	let r = It[e] ?? e;
	n && (r += `-${n}`);
	let i = r.match(/\s|\//), a = t.match(/\s|\//);
	if (i || a) {
		let e = [`Unable to register library "${r}" with version "${t}":`];
		i && e.push(`library name "${r}" contains illegal characters (whitespace or "/")`), i && a && e.push("and"), a && e.push(`version name "${t}" contains illegal characters (whitespace or "/")`), x.warn(e.join(" "));
	} else Vt(new _(`${r}-version`, () => ({
		library: r,
		version: t
	}), "VERSION"));
}
var Jt = "firebase-heartbeat-database", Yt = 1, Xt = "firebase-heartbeat-store", Zt = null;
function Qt() {
	return Zt ||= Qe(Jt, Yt, { upgrade: (e, t) => {
		if (t === 0) try {
			e.createObjectStore(Xt);
		} catch (e) {
			console.warn(e);
		}
	} }).catch((e) => {
		throw C.create("idb-open", { originalErrorMessage: e.message });
	}), Zt;
}
async function $t(e) {
	try {
		let t = (await Qt()).transaction(Xt), n = await t.objectStore(Xt).get(tn(e));
		return await t.done, n;
	} catch (e) {
		if (e instanceof m) x.warn(e.message);
		else {
			let t = C.create("idb-get", { originalErrorMessage: e?.message });
			x.warn(t.message);
		}
	}
}
async function en(e, t) {
	try {
		let n = (await Qt()).transaction(Xt, "readwrite");
		await n.objectStore(Xt).put(t, tn(e)), await n.done;
	} catch (e) {
		if (e instanceof m) x.warn(e.message);
		else {
			let t = C.create("idb-set", { originalErrorMessage: e?.message });
			x.warn(t.message);
		}
	}
}
function tn(e) {
	return `${e.name}!${e.options.appId}`;
}
var nn = 1024, rn = 30, an = class {
	constructor(e) {
		this.container = e, this._heartbeatsCache = null;
		let t = this.container.getProvider("app").getImmediate();
		this._storage = new cn(t), this._heartbeatsCachePromise = this._storage.read().then((e) => (this._heartbeatsCache = e, e));
	}
	async triggerHeartbeat() {
		try {
			let e = this.container.getProvider("platform-logger").getImmediate().getPlatformInfoString(), t = on();
			if (this._heartbeatsCache?.heartbeats == null && (this._heartbeatsCache = await this._heartbeatsCachePromise, this._heartbeatsCache?.heartbeats == null) || this._heartbeatsCache.lastSentHeartbeatDate === t || this._heartbeatsCache.heartbeats.some((e) => e.date === t)) return;
			if (this._heartbeatsCache.heartbeats.push({
				date: t,
				agent: e
			}), this._heartbeatsCache.heartbeats.length > rn) {
				let e = un(this._heartbeatsCache.heartbeats);
				this._heartbeatsCache.heartbeats.splice(e, 1);
			}
			return this._storage.overwrite(this._heartbeatsCache);
		} catch (e) {
			x.warn(e);
		}
	}
	async getHeartbeatsHeader() {
		try {
			if (this._heartbeatsCache === null && await this._heartbeatsCachePromise, this._heartbeatsCache?.heartbeats == null || this._heartbeatsCache.heartbeats.length === 0) return "";
			let e = on(), { heartbeatsToSend: t, unsentEntries: n } = sn(this._heartbeatsCache.heartbeats), r = o(JSON.stringify({
				version: 2,
				heartbeats: t
			}));
			return this._heartbeatsCache.lastSentHeartbeatDate = e, n.length > 0 ? (this._heartbeatsCache.heartbeats = n, await this._storage.overwrite(this._heartbeatsCache)) : (this._heartbeatsCache.heartbeats = [], this._storage.overwrite(this._heartbeatsCache)), r;
		} catch (e) {
			return x.warn(e), "";
		}
	}
};
function on() {
	return (/* @__PURE__ */ new Date()).toISOString().substring(0, 10);
}
function sn(e, t = nn) {
	let n = [], r = e.slice();
	for (let i of e) {
		let e = n.find((e) => e.agent === i.agent);
		if (!e) {
			if (n.push({
				agent: i.agent,
				dates: [i.date]
			}), ln(n) > t) {
				n.pop();
				break;
			}
		} else if (e.dates.push(i.date), ln(n) > t) {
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
var cn = class {
	constructor(e) {
		this.app = e, this._canUseIndexedDBPromise = this.runIndexedDBEnvironmentCheck();
	}
	async runIndexedDBEnvironmentCheck() {
		return le() ? ue().then(() => !0).catch(() => !1) : !1;
	}
	async read() {
		if (await this._canUseIndexedDBPromise) {
			let e = await $t(this.app);
			return e?.heartbeats ? e : { heartbeats: [] };
		}
		return { heartbeats: [] };
	}
	async overwrite(e) {
		if (await this._canUseIndexedDBPromise) {
			let t = await this.read();
			return en(this.app, {
				lastSentHeartbeatDate: e.lastSentHeartbeatDate ?? t.lastSentHeartbeatDate,
				heartbeats: e.heartbeats
			});
		}
	}
	async add(e) {
		if (await this._canUseIndexedDBPromise) {
			let t = await this.read();
			return en(this.app, {
				lastSentHeartbeatDate: e.lastSentHeartbeatDate ?? t.lastSentHeartbeatDate,
				heartbeats: [...t.heartbeats, ...e.heartbeats]
			});
		}
	}
};
function ln(e) {
	return o(JSON.stringify({
		version: 2,
		heartbeats: e
	})).length;
}
function un(e) {
	if (e.length === 0) return -1;
	let t = 0, n = e[0].date;
	for (let r = 1; r < e.length; r++) e[r].date < n && (n = e[r].date, t = r);
	return t;
}
function dn(e) {
	Vt(new _("platform-logger", (e) => new rt(e), "PRIVATE")), Vt(new _("heartbeat", (e) => new an(e), "PRIVATE")), qt(at, ot, e), qt(at, ot, "esm2020"), qt("fire-js", "");
}
// node_modules/firebase/app/dist/esm/index.esm.js
dn(""), qt("firebase", "13.2.0", "app");
// node_modules/@firebase/auth/dist/esm/index-Bz2J43nW.js
function fn() {
	return { "dependent-sdk-initialized-before-auth": "Another Firebase SDK was initialized and is trying to use Auth before Auth is initialized. Please be sure to call `initializeAuth` or `getAuth` before starting any other Firebase SDK." };
}
var pn = fn, mn = new fe("auth", "Firebase", fn()), hn = new Pe("@firebase/auth");
function gn(e, ...t) {
	hn.logLevel <= y.WARN && hn.warn(`Auth (${Wt}): ${e}`, ...t);
}
function _n(e, ...t) {
	hn.logLevel <= y.ERROR && hn.error(`Auth (${Wt}): ${e}`, ...t);
}
function w(e, ...t) {
	throw yn(e, ...t);
}
function T(e, ...t) {
	return yn(e, ...t);
}
function vn(e, t, n) {
	return new fe("auth", "Firebase", {
		...pn(),
		[t]: n
	}).create(t, { appName: e.name });
}
function E(e) {
	return vn(e, "operation-not-supported-in-this-environment", "Operations that alter the current user are not supported in conjunction with FirebaseServerApp");
}
function yn(e, ...t) {
	if (typeof e != "string") {
		let n = t[0], r = [...t.slice(1)];
		return r[0] && (r[0].appName = e.name), e._errorFactory.create(n, ...r);
	}
	return mn.create(e, ...t);
}
function D(e, t, ...n) {
	if (!e) throw yn(t, ...n);
}
function O(e) {
	let t = "INTERNAL ASSERTION FAILED: " + e;
	throw _n(t), Error(t);
}
function k(e, t) {
	e || O(t);
}
function bn() {
	return typeof self < "u" && self.location?.href || "";
}
function xn() {
	return Sn() === "http:" || Sn() === "https:";
}
function Sn() {
	return typeof self < "u" && self.location?.protocol || null;
}
function Cn() {
	return typeof navigator < "u" && navigator && "onLine" in navigator && typeof navigator.onLine == "boolean" && (xn() || oe() || "connection" in navigator) ? navigator.onLine : !0;
}
function wn() {
	if (typeof navigator > "u") return null;
	let e = navigator;
	return e.languages && e.languages[0] || e.language || null;
}
var Tn = class {
	constructor(e, t) {
		this.shortDelay = e, this.longDelay = t, k(t > e, "Short delay should be less than long delay!"), this.isMobile = ie() || se();
	}
	get() {
		return Cn() ? this.isMobile ? this.longDelay : this.shortDelay : Math.min(5e3, this.shortDelay);
	}
};
function En(e, t) {
	k(e.emulator, "Emulator should always be set here");
	let { url: n } = e.emulator;
	return t ? `${n}${t.startsWith("/") ? t.slice(1) : t}` : n;
}
var Dn = class {
	static initialize(e, t, n) {
		this.fetchImpl = e, t && (this.headersImpl = t), n && (this.responseImpl = n);
	}
	static fetch() {
		if (this.fetchImpl) return this.fetchImpl;
		if (typeof self < "u" && "fetch" in self) return self.fetch;
		if (typeof globalThis < "u" && globalThis.fetch) return globalThis.fetch;
		if (typeof fetch < "u") return fetch;
		O("Could not find fetch implementation, make sure you call FetchProvider.initialize() with an appropriate polyfill");
	}
	static headers() {
		if (this.headersImpl) return this.headersImpl;
		if (typeof self < "u" && "Headers" in self) return self.Headers;
		if (typeof globalThis < "u" && globalThis.Headers) return globalThis.Headers;
		if (typeof Headers < "u") return Headers;
		O("Could not find Headers implementation, make sure you call FetchProvider.initialize() with an appropriate polyfill");
	}
	static response() {
		if (this.responseImpl) return this.responseImpl;
		if (typeof self < "u" && "Response" in self) return self.Response;
		if (typeof globalThis < "u" && globalThis.Response) return globalThis.Response;
		if (typeof Response < "u") return Response;
		O("Could not find Response implementation, make sure you call FetchProvider.initialize() with an appropriate polyfill");
	}
}, On = {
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
}, kn = [
	"/v1/accounts:signInWithCustomToken",
	"/v1/accounts:signInWithEmailLink",
	"/v1/accounts:signInWithIdp",
	"/v1/accounts:signInWithPassword",
	"/v1/accounts:signInWithPhoneNumber",
	"/v1/token"
], An = new Tn(3e4, 6e4);
function A(e, t) {
	return e.tenantId && !t.tenantId ? {
		...t,
		tenantId: e.tenantId
	} : t;
}
async function j(e, t, n, r, i = {}) {
	return jn(e, i, async () => {
		let i = {}, a = {};
		r && (t === "GET" ? a = r : i = { body: JSON.stringify(r) });
		let o = ge({
			...a,
			key: e.config.apiKey
		}).slice(1), s = await e._getAdditionalHeaders();
		s["Content-Type"] = "application/json", e.languageCode && (s["X-Firebase-Locale"] = e.languageCode);
		let c = {
			method: t,
			headers: s,
			...i
		};
		return ae() || (c.referrerPolicy = "strict-origin-when-cross-origin"), e.emulatorConfig && Ce(e.emulatorConfig.host) && (c.credentials = "include"), Dn.fetch()(await Nn(e, e.config.apiHost, n, o), c);
	});
}
async function jn(e, t, n) {
	e._canInitEmulator = !1;
	let r = {
		...On,
		...t
	};
	try {
		let t = new Fn(e), i = await Promise.race([n(), t.promise]);
		t.clearNetworkTimeout();
		let a = await i.json();
		if ("needConfirmation" in a) throw In(e, "account-exists-with-different-credential", a);
		if (i.ok && !("errorMessage" in a)) return a;
		{
			let [t, n] = (i.ok ? a.errorMessage : a.error.message).split(" : ");
			if (t === "FEDERATED_USER_ID_ALREADY_LINKED") throw In(e, "credential-already-in-use", a);
			if (t === "EMAIL_EXISTS") throw In(e, "email-already-in-use", a);
			if (t === "USER_DISABLED") throw In(e, "user-disabled", a);
			let o = r[t] || t.toLowerCase().replace(/[_\s]+/g, "-");
			if (n) throw vn(e, o, n);
			w(e, o);
		}
	} catch (t) {
		if (t instanceof m) throw t;
		w(e, "network-request-failed", { message: String(t) });
	}
}
async function Mn(e, t, n, r, i = {}) {
	let a = await j(e, t, n, r, i);
	return "mfaPendingCredential" in a && w(e, "multi-factor-auth-required", { _serverResponse: a }), a;
}
async function Nn(e, t, n, r) {
	let i = `${t}${n}?${r}`, a = e, o = a.config.emulator ? En(e.config, i) : `${e.config.apiScheme}://${i}`;
	return kn.includes(n) && (await a._persistenceManagerAvailable, a._getPersistenceType() === "COOKIE") ? a._getPersistence()._getFinalTarget(o).toString() : o;
}
function Pn(e) {
	switch (e) {
		case "ENFORCE": return "ENFORCE";
		case "AUDIT": return "AUDIT";
		case "OFF": return "OFF";
		default: return "ENFORCEMENT_STATE_UNSPECIFIED";
	}
}
var Fn = class {
	clearNetworkTimeout() {
		clearTimeout(this.timer);
	}
	constructor(e) {
		this.auth = e, this.timer = null, this.promise = new Promise((e, t) => {
			this.timer = setTimeout(() => t(T(this.auth, "network-request-failed")), An.get());
		});
	}
};
function In(e, t, n) {
	let r = { appName: e.name };
	n.email && (r.email = n.email), n.phoneNumber && (r.phoneNumber = n.phoneNumber);
	let i = T(e, t, r);
	return i.customData._tokenResponse = n, i;
}
function Ln(e) {
	return e !== void 0 && e.enterprise !== void 0;
}
var Rn = class {
	constructor(e) {
		if (this.siteKey = "", this.recaptchaEnforcementState = [], e.recaptchaKey === void 0) throw Error("recaptchaKey undefined");
		this.siteKey = e.recaptchaKey.split("/")[3], this.recaptchaEnforcementState = e.recaptchaEnforcementState;
	}
	getProviderEnforcementState(e) {
		if (!this.recaptchaEnforcementState || this.recaptchaEnforcementState.length === 0) return null;
		for (let t of this.recaptchaEnforcementState) if (t.provider && t.provider === e) return Pn(t.enforcementState);
		return null;
	}
	isProviderEnabled(e) {
		return this.getProviderEnforcementState(e) === "ENFORCE" || this.getProviderEnforcementState(e) === "AUDIT";
	}
	isAnyProviderEnabled() {
		return this.isProviderEnabled("EMAIL_PASSWORD_PROVIDER") || this.isProviderEnabled("PHONE_PROVIDER");
	}
};
async function zn(e, t) {
	return j(e, "GET", "/v2/recaptchaConfig", A(e, t));
}
async function Bn(e, t) {
	return j(e, "POST", "/v1/accounts:delete", t);
}
async function Vn(e, t) {
	return j(e, "POST", "/v1/accounts:lookup", t);
}
function Hn(e) {
	if (e) try {
		let t = new Date(Number(e));
		if (!isNaN(t.getTime())) return t.toUTCString();
	} catch {}
}
async function Un(e, t = !1) {
	let n = g(e), r = await n.getIdToken(t), i = Gn(r);
	D(i && i.exp && i.auth_time && i.iat, n.auth, "internal-error");
	let a = typeof i.firebase == "object" ? i.firebase : void 0, o = a?.sign_in_provider;
	return {
		claims: i,
		token: r,
		authTime: Hn(Wn(i.auth_time)),
		issuedAtTime: Hn(Wn(i.iat)),
		expirationTime: Hn(Wn(i.exp)),
		signInProvider: o || null,
		signInSecondFactor: a?.sign_in_second_factor || null
	};
}
function Wn(e) {
	return Number(e) * 1e3;
}
function Gn(e) {
	let [t, n, r] = e.split(".");
	if (t === void 0 || n === void 0 || r === void 0) return _n("JWT malformed, contained fewer than 3 sections"), null;
	try {
		let e = s(n);
		return e ? JSON.parse(e) : (_n("Failed to decode base64 JWT payload"), null);
	} catch (e) {
		return _n("Caught error parsing JWT payload as JSON", e?.toString()), null;
	}
}
function Kn(e) {
	let t = Gn(e);
	return D(t, "internal-error"), D(t.exp !== void 0, "internal-error"), D(t.iat !== void 0, "internal-error"), Number(t.exp) - Number(t.iat);
}
async function qn(e, t, n = !1) {
	if (n) return t;
	try {
		return await t;
	} catch (t) {
		throw Jn(t) && e.auth.currentUser === e && await e.auth.signOut(), t;
	}
}
function Jn(e) {
	return e instanceof m ? e.code === "auth/user-disabled" || e.code === "auth/user-token-expired" : !1;
}
var Yn = class {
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
}, Xn = class {
	constructor(e, t) {
		this.createdAt = e, this.lastLoginAt = t, this._initializeTime();
	}
	_initializeTime() {
		this.lastSignInTime = Hn(this.lastLoginAt), this.creationTime = Hn(this.createdAt);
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
async function Zn(e) {
	let t = e.auth, n = await qn(e, Vn(t, { idToken: await e.getIdToken() }));
	D(n?.users.length, t, "internal-error");
	let r = n.users[0];
	e._notifyReloadListener(r);
	let i = r.providerUserInfo?.length ? er(r.providerUserInfo) : [], a = $n(e.providerData, i), o = e.isAnonymous, s = !(e.email && r.passwordHash) && !a?.length, c = o ? s : !1, l = {
		uid: r.localId,
		displayName: r.displayName || null,
		photoURL: r.photoUrl || null,
		email: r.email || null,
		emailVerified: r.emailVerified || !1,
		phoneNumber: r.phoneNumber || null,
		tenantId: r.tenantId || null,
		providerData: a,
		metadata: new Xn(r.createdAt, r.lastLoginAt),
		isAnonymous: c
	};
	Object.assign(e, l);
}
async function Qn(e) {
	let t = g(e);
	await Zn(t), await t.auth._persistUserIfCurrent(t), t.auth._notifyListenersIfCurrent(t);
}
function $n(e, t) {
	return [...e.filter((e) => !t.some((t) => t.providerId === e.providerId)), ...t];
}
function er(e) {
	return e.map(({ providerId: e, ...t }) => ({
		providerId: e,
		uid: t.rawId || "",
		displayName: t.displayName || null,
		email: t.email || null,
		phoneNumber: t.phoneNumber || null,
		photoURL: t.photoUrl || null
	}));
}
async function tr(e, t) {
	let n = await jn(e, {}, async () => {
		let n = ge({
			grant_type: "refresh_token",
			refresh_token: t
		}).slice(1), { tokenApiHost: r, apiKey: i } = e.config, a = await Nn(e, r, "/v1/token", `key=${i}`), o = await e._getAdditionalHeaders();
		o["Content-Type"] = "application/x-www-form-urlencoded";
		let s = {
			method: "POST",
			headers: o,
			body: n
		};
		return e.emulatorConfig && Ce(e.emulatorConfig.host) && (s.credentials = "include"), Dn.fetch()(a, s);
	});
	return {
		accessToken: n.access_token,
		expiresIn: n.expires_in,
		refreshToken: n.refresh_token
	};
}
async function nr(e, t) {
	return j(e, "POST", "/v2/accounts:revokeToken", A(e, t));
}
var rr = class e {
	constructor() {
		this.refreshToken = null, this.accessToken = null, this.expirationTime = null;
	}
	get isExpired() {
		return !this.expirationTime || Date.now() > this.expirationTime - 3e5;
	}
	updateFromServerResponse(e) {
		D(e.idToken, "internal-error"), D(e.idToken !== void 0, "internal-error"), D(e.refreshToken !== void 0, "internal-error");
		let t = "expiresIn" in e && e.expiresIn !== void 0 ? Number(e.expiresIn) : Kn(e.idToken);
		this.updateTokensAndExpiration(e.idToken, e.refreshToken, t);
	}
	updateFromIdToken(e) {
		D(e.length !== 0, "internal-error");
		let t = Kn(e);
		this.updateTokensAndExpiration(e, null, t);
	}
	async getToken(e, t = !1) {
		return !t && this.accessToken && !this.isExpired ? this.accessToken : (D(this.refreshToken, e, "user-token-expired"), this.refreshToken ? (await this.refresh(e, this.refreshToken), this.accessToken) : null);
	}
	clearRefreshToken() {
		this.refreshToken = null;
	}
	async refresh(e, t) {
		let { accessToken: n, refreshToken: r, expiresIn: i } = await tr(e, t);
		this.updateTokensAndExpiration(n, r, Number(i));
	}
	updateTokensAndExpiration(e, t, n) {
		this.refreshToken = t || null, this.accessToken = e || null, this.expirationTime = Date.now() + n * 1e3;
	}
	static fromJSON(t, n) {
		let { refreshToken: r, accessToken: i, expirationTime: a } = n, o = new e();
		return r && (D(typeof r == "string", "internal-error", { appName: t }), o.refreshToken = r), i && (D(typeof i == "string", "internal-error", { appName: t }), o.accessToken = i), a && (D(typeof a == "number", "internal-error", { appName: t }), o.expirationTime = a), o;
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
		return O("not implemented");
	}
};
function M(e, t) {
	D(typeof e == "string" || e === void 0, "internal-error", { appName: t });
}
var ir = class e {
	constructor({ uid: e, auth: t, stsTokenManager: n, ...r }) {
		this.providerId = "firebase", this.proactiveRefresh = new Yn(this), this.reloadUserInfo = null, this.reloadListener = null, this.uid = e, this.auth = t, this.stsTokenManager = n, this.accessToken = n.accessToken, this.displayName = r.displayName || null, this.email = r.email || null, this.emailVerified = r.emailVerified || !1, this.phoneNumber = r.phoneNumber || null, this.photoURL = r.photoURL || null, this.isAnonymous = r.isAnonymous || !1, this.tenantId = r.tenantId || null, this.providerData = r.providerData ? [...r.providerData] : [], this.metadata = new Xn(r.createdAt || void 0, r.lastLoginAt || void 0);
	}
	async getIdToken(e) {
		let t = await qn(this, this.stsTokenManager.getToken(this.auth, e));
		return D(t, this.auth, "internal-error"), this.accessToken !== t && (this.accessToken = t, await this.auth._persistUserIfCurrent(this), this.auth._notifyListenersIfCurrent(this)), t;
	}
	getIdTokenResult(e) {
		return Un(this, e);
	}
	reload() {
		return Qn(this);
	}
	_assign(e) {
		this !== e && (D(this.uid === e.uid, this.auth, "internal-error"), this.displayName = e.displayName, this.photoURL = e.photoURL, this.email = e.email, this.emailVerified = e.emailVerified, this.phoneNumber = e.phoneNumber, this.isAnonymous = e.isAnonymous, this.tenantId = e.tenantId, this.providerData = e.providerData.map((e) => ({ ...e })), this.metadata._copy(e.metadata), this.stsTokenManager._assign(e.stsTokenManager));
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
		D(!this.reloadListener, this.auth, "internal-error"), this.reloadListener = e, this.reloadUserInfo &&= (this._notifyReloadListener(this.reloadUserInfo), null);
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
		e.idToken && e.idToken !== this.stsTokenManager.accessToken && (this.stsTokenManager.updateFromServerResponse(e), n = !0), t && await Zn(this), await this.auth._persistUserIfCurrent(this), n && this.auth._notifyListenersIfCurrent(this);
	}
	async delete() {
		if (S(this.auth.app)) return Promise.reject(E(this.auth));
		let e = await this.getIdToken();
		return await qn(this, Bn(this.auth, { idToken: e })), this.stsTokenManager.clearRefreshToken(), this.auth.signOut();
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
		D(d && ne, t, "internal-error");
		let re = rr.fromJSON(this.name, ne);
		D(typeof d == "string", t, "internal-error"), M(r, t.name), M(i, t.name), D(typeof f == "boolean", t, "internal-error"), D(typeof ee == "boolean", t, "internal-error"), M(a, t.name), M(o, t.name), M(s, t.name), M(c, t.name), M(l, t.name), M(u, t.name);
		let p = new e({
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
		return te && Array.isArray(te) && (p.providerData = te.map((e) => ({ ...e }))), c && (p._redirectEventId = c), p;
	}
	static async _fromIdTokenResponse(t, n, r = !1) {
		let i = new rr();
		i.updateFromServerResponse(n);
		let a = new e({
			uid: n.localId,
			auth: t,
			stsTokenManager: i,
			isAnonymous: r
		});
		return await Zn(a), a;
	}
	static async _fromGetAccountInfoResponse(t, n, r) {
		let i = n.users[0];
		D(i.localId !== void 0, "internal-error");
		let a = i.providerUserInfo === void 0 ? [] : er(i.providerUserInfo), o = !(i.email && i.passwordHash) && !a?.length, s = new rr();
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
			metadata: new Xn(i.createdAt, i.lastLoginAt),
			isAnonymous: !(i.email && i.passwordHash) && !a?.length
		};
		return Object.assign(c, l), c;
	}
}, ar = /* @__PURE__ */ new Map();
function N(e) {
	k(e instanceof Function, "Expected a class definition");
	let t = ar.get(e);
	return t ? (k(t instanceof e, "Instance stored in cache mismatched with class"), t) : (t = new e(), ar.set(e, t), t);
}
var or = class {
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
or.type = "NONE";
var sr = or;
function cr(e, t, n) {
	return `firebase:${e}:${t}:${n}`;
}
var lr = class e {
	constructor(e, t, n) {
		this.persistence = e, this.auth = t, this.userKey = n;
		let { config: r, name: i } = this.auth;
		this.fullUserKey = cr(this.userKey, r.apiKey, i), this.fullPersistenceKey = cr("persistence", r.apiKey, i), this.boundEventHandler = t._onStorageEvent.bind(t);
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
			let t = await Vn(this.auth, { idToken: e }).catch(() => void 0);
			return t ? ir._fromGetAccountInfoResponse(this.auth, t, e) : null;
		}
		return ir._fromJSON(this.auth, e);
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
		if (!n.length) return new e(N(sr), t, r);
		let i = (await Promise.all(n.map(async (e) => {
			try {
				if (await e._isAvailable()) return e;
			} catch {
				return;
			}
		}))).filter((e) => e), a = i[0] || N(sr), o = cr(r, t.config.apiKey, t.name), s = null;
		for (let e of n) try {
			let n = await e._get(o);
			if (n) {
				let r;
				if (typeof n == "string") {
					let e = await Vn(t, { idToken: n }).catch(() => void 0);
					if (!e) break;
					r = await ir._fromGetAccountInfoResponse(t, e, n);
				} else r = ir._fromJSON(t, n);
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
function ur(e) {
	let t = e.toLowerCase();
	if (t.includes("opera/") || t.includes("opr/") || t.includes("opios/")) return "Opera";
	if (mr(t)) return "IEMobile";
	if (t.includes("msie") || t.includes("trident/")) return "IE";
	if (t.includes("edge/")) return "Edge";
	if (dr(t)) return "Firefox";
	if (t.includes("silk/")) return "Silk";
	if (gr(t)) return "Blackberry";
	if (_r(t)) return "Webos";
	if (fr(t)) return "Safari";
	if ((t.includes("chrome/") || pr(t)) && !t.includes("edge/")) return "Chrome";
	if (hr(t)) return "Android";
	{
		let t = e.match(/([a-zA-Z\d\.]+)\/[a-zA-Z\d\.]*$/);
		if (t?.length === 2) return t[1];
	}
	return "Other";
}
function dr(e = p()) {
	return /firefox\//i.test(e);
}
function fr(e = p()) {
	let t = e.toLowerCase();
	return t.includes("safari/") && !t.includes("chrome/") && !t.includes("crios/") && !t.includes("android");
}
function pr(e = p()) {
	return /crios\//i.test(e);
}
function mr(e = p()) {
	return /iemobile/i.test(e);
}
function hr(e = p()) {
	return /android/i.test(e);
}
function gr(e = p()) {
	return /blackberry/i.test(e);
}
function _r(e = p()) {
	return /webos/i.test(e);
}
function vr(e = p()) {
	return /iphone|ipad|ipod/i.test(e) || /macintosh/i.test(e) && /mobile/i.test(e);
}
function yr(e = p()) {
	return vr(e) && !!window.navigator?.standalone;
}
function br() {
	return ce() && document.documentMode === 10;
}
function xr(e = p()) {
	return vr(e) || hr(e) || _r(e) || gr(e) || /windows phone/i.test(e) || mr(e);
}
function Sr(e, t = []) {
	let n;
	switch (e) {
		case "Browser":
			n = ur(p());
			break;
		case "Worker":
			n = `${ur(p())}-${e}`;
			break;
		default: n = e;
	}
	let r = t.length ? t.join(",") : "FirebaseCore-web";
	return `${n}/JsCore/${Wt}/${r}`;
}
var Cr = class {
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
async function wr(e, t = {}) {
	return j(e, "GET", "/v2/passwordPolicy", A(e, t));
}
var Tr = 6, Er = class {
	constructor(e) {
		let t = e.customStrengthOptions;
		this.customStrengthOptions = {}, this.customStrengthOptions.minPasswordLength = t.minPasswordLength ?? Tr, t.maxPasswordLength && (this.customStrengthOptions.maxPasswordLength = t.maxPasswordLength), t.containsLowercaseCharacter !== void 0 && (this.customStrengthOptions.containsLowercaseLetter = t.containsLowercaseCharacter), t.containsUppercaseCharacter !== void 0 && (this.customStrengthOptions.containsUppercaseLetter = t.containsUppercaseCharacter), t.containsNumericCharacter !== void 0 && (this.customStrengthOptions.containsNumericCharacter = t.containsNumericCharacter), t.containsNonAlphanumericCharacter !== void 0 && (this.customStrengthOptions.containsNonAlphanumericCharacter = t.containsNonAlphanumericCharacter), this.enforcementState = e.enforcementState, this.enforcementState === "ENFORCEMENT_STATE_UNSPECIFIED" && (this.enforcementState = "OFF"), this.allowedNonAlphanumericCharacters = e.allowedNonAlphanumericCharacters?.join("") ?? "", this.forceUpgradeOnSignin = e.forceUpgradeOnSignin ?? !1, this.schemaVersion = e.schemaVersion;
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
}, Dr = class {
	constructor(e, t, n, r) {
		this.app = e, this.heartbeatServiceProvider = t, this.appCheckServiceProvider = n, this.config = r, this.currentUser = null, this.emulatorConfig = null, this.operations = Promise.resolve(), this.authStateSubscription = new Or(this), this.idTokenSubscription = new Or(this), this.beforeStateQueue = new Cr(this), this.redirectUser = null, this.isProactiveRefreshEnabled = !1, this.EXPECTED_PASSWORD_POLICY_SCHEMA_VERSION = 1, this._canInitEmulator = !0, this._isInitialized = !1, this._deleted = !1, this._initializationPromise = null, this._popupRedirectResolver = null, this._errorFactory = mn, this._agentRecaptchaConfig = null, this._tenantRecaptchaConfigs = {}, this._projectPasswordPolicy = null, this._tenantPasswordPolicies = {}, this._resolvePersistenceManagerAvailable = void 0, this.lastNotifiedUid = void 0, this.languageCode = null, this.tenantId = null, this.settings = { appVerificationDisabledForTesting: !1 }, this.frameworks = [], this.name = e.name, this.clientVersion = r.sdkClientVersion, this._persistenceManagerAvailable = new Promise((e) => this._resolvePersistenceManagerAvailable = e);
	}
	_initializeWithPersistence(e, t) {
		return t && (this._popupRedirectResolver = N(t)), this._initializationPromise = this.queue(async () => {
			if (!this._deleted) {
				try {
					this.persistenceManager = await lr.create(this, e);
				} catch (e) {
					gn(`Failed to initialize persistence: ${e}`), this.persistenceManager = await lr.create(this, []);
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
						gn(`Failed to initialize current user: ${e}`), await this.directlySetCurrentUser(null).catch(() => {});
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
			let t = await Vn(this, { idToken: e }), n = await ir._fromGetAccountInfoResponse(this, t, e);
			await this.directlySetCurrentUser(n);
		} catch (e) {
			console.warn("FirebaseServerApp could not login user with provided authIdToken: ", e), await this.directlySetCurrentUser(null);
		}
	}
	async initializeCurrentUser(e) {
		if (S(this.app)) {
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
		return D(this._popupRedirectResolver, this, "argument-error"), await this.getOrInitRedirectPersistenceManager(), this.redirectUser && this.redirectUser._redirectEventId === n._redirectEventId ? this.directlySetCurrentUser(n) : this.reloadAndSetCurrentUserOrClear(n);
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
			await Zn(e);
		} catch (e) {
			if (Jn(e)) return this.directlySetCurrentUser(null);
		}
		return this.directlySetCurrentUser(e);
	}
	useDeviceLanguage() {
		this.languageCode = wn();
	}
	async _delete() {
		this._deleted = !0;
	}
	async updateCurrentUser(e) {
		if (S(this.app)) return Promise.reject(E(this));
		let t = e ? g(e) : null;
		return t && D(t.auth.config.apiKey === this.config.apiKey, this, "invalid-user-token"), this._updateCurrentUser(t && t._clone(this));
	}
	async _updateCurrentUser(e, t = !1) {
		if (!this._deleted) return e && D(this.tenantId === e.tenantId, this, "tenant-id-mismatch"), t || await this.beforeStateQueue.runMiddleware(e), this.queue(async () => {
			await this.directlySetCurrentUser(e), this.notifyAuthListeners();
		});
	}
	async signOut() {
		return S(this.app) ? Promise.reject(E(this)) : (await this.beforeStateQueue.runMiddleware(null), (this.redirectPersistenceManager || this._popupRedirectResolver) && await this._setRedirectUser(null), this._updateCurrentUser(null, !0));
	}
	setPersistence(e) {
		return S(this.app) ? Promise.reject(E(this)) : this.queue(async () => {
			await this.assertedPersistence.setPersistence(N(e));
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
		let e = new Er(await wr(this));
		this.tenantId === null ? this._projectPasswordPolicy = e : this._tenantPasswordPolicies[this.tenantId] = e;
	}
	_getPersistenceType() {
		return this.assertedPersistence.persistence.type;
	}
	_getPersistence() {
		return this.assertedPersistence.persistence;
	}
	_updateErrorMap(e) {
		this._errorFactory = new fe("auth", "Firebase", e());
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
			this.tenantId != null && (t.tenantId = this.tenantId), await nr(this, t);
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
			let t = e && N(e) || this._popupRedirectResolver;
			D(t, this, "argument-error"), this.redirectPersistenceManager = await lr.create(this, [N(t._redirectPersistence)], "redirectUser"), this.redirectUser = await this.redirectPersistenceManager.getCurrentUser();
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
		if (D(o, this, "internal-error"), o.then(() => {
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
			let t = e?.message || String(e), n = vn(this, "internal-error", `An internal AuthError has occurred: ${t}`);
			throw n.customData = { originalError: e }, n;
		}
	}
	queue(e) {
		return this.operations = this.operations.then(e, e), this.operations;
	}
	get assertedPersistence() {
		return D(this.persistenceManager, this, "internal-error"), this.persistenceManager;
	}
	_logFramework(e) {
		e && !this.frameworks.includes(e) && (this.frameworks.push(e), this.frameworks.sort(), this.clientVersion = Sr(this.config.clientPlatform, this._getFrameworks()));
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
		if (S(this.app) && this.app.settings.appCheckToken) return this.app.settings.appCheckToken;
		let e = await this.appCheckServiceProvider.getImmediate({ optional: !0 })?.getToken();
		return e?.error && gn(`Error while retrieving App Check token: ${e.error}`), e?.token;
	}
};
function P(e) {
	return g(e);
}
var Or = class {
	constructor(e) {
		this.auth = e, this.observer = null, this.addObserver = ye((e) => this.observer = e);
	}
	get next() {
		return D(this.observer, this.auth, "internal-error"), this.observer.next.bind(this.observer);
	}
}, kr = {
	async loadJS() {
		throw Error("Unable to load external scripts");
	},
	recaptchaV2Script: "",
	recaptchaEnterpriseScript: "",
	gapiScript: ""
};
function Ar(e) {
	kr = e;
}
function jr(e) {
	return kr.loadJS(e);
}
function Mr() {
	return kr.recaptchaEnterpriseScript;
}
function Nr() {
	return kr.gapiScript;
}
function Pr(e) {
	return `__${e}${Math.floor(Math.random() * 1e6)}`;
}
var Fr = class {
	constructor() {
		this.enterprise = new Ir();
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
}, Ir = class {
	ready(e) {
		e();
	}
	execute(e, t) {
		return Promise.resolve("token");
	}
	render(e, t) {
		return "";
	}
}, Lr = "recaptcha-enterprise", Rr = "NO_RECAPTCHA", zr = "onFirebaseAuthREInstanceReady", Br = class e {
	constructor(e) {
		this.type = Lr, this.auth = P(e);
	}
	async verify(t = "verify", n = !1) {
		async function r(e) {
			if (!n) {
				if (e.tenantId == null && e._agentRecaptchaConfig != null) return e._agentRecaptchaConfig.siteKey;
				if (e.tenantId != null && e._tenantRecaptchaConfigs[e.tenantId] !== void 0) return e._tenantRecaptchaConfigs[e.tenantId].siteKey;
			}
			return new Promise(async (t, n) => {
				zn(e, {
					clientType: "CLIENT_TYPE_WEB",
					version: "RECAPTCHA_ENTERPRISE"
				}).then((r) => {
					if (r.recaptchaKey === void 0) n(/* @__PURE__ */ Error("recaptcha Enterprise site key undefined"));
					else {
						let n = new Rn(r);
						return e.tenantId == null ? e._agentRecaptchaConfig = n : e._tenantRecaptchaConfigs[e.tenantId] = n, t(n.siteKey);
					}
				}).catch((e) => {
					n(e);
				});
			});
		}
		function i(e, n, r) {
			let i = window.grecaptcha;
			Ln(i) ? i.enterprise.ready(() => {
				i.enterprise.execute(e, { action: t }).then((e) => {
					n(e);
				}).catch(() => {
					n(Rr);
				});
			}) : r(Error("No reCAPTCHA enterprise script loaded."));
		}
		return this.auth.settings.appVerificationDisabledForTesting ? new Fr().execute("siteKey", { action: "verify" }) : new Promise((t, a) => {
			r(this.auth).then(async (r) => {
				if (!n && Ln(window.grecaptcha) && e.scriptInjectionDeferred) await e.scriptInjectionDeferred.promise, i(r, t, a);
				else {
					if (typeof window > "u") {
						a(/* @__PURE__ */ Error("RecaptchaVerifier is only supported in browser"));
						return;
					}
					let n = Mr();
					n.length !== 0 && (n += r + `&onload=${zr}`), e.scriptInjectionDeferred = new re(), window[zr] = () => {
						e.scriptInjectionDeferred?.resolve();
					}, jr(n).then(() => e.scriptInjectionDeferred?.promise).then(() => {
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
Br.scriptInjectionDeferred = null;
async function Vr(e, t, n, r = !1, i = !1) {
	let a = new Br(e), o;
	if (i) o = Rr;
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
async function Hr(e, t, n, r, i) {
	return i === "EMAIL_PASSWORD_PROVIDER" ? e._getRecaptchaConfig()?.isProviderEnabled("EMAIL_PASSWORD_PROVIDER") ? r(e, await Vr(e, t, n, n === "getOobCode")) : r(e, t).catch(async (i) => i.code === "auth/missing-recaptcha-token" ? (console.log(`${n} is protected by reCAPTCHA Enterprise for this project. Automatically triggering the reCAPTCHA flow and restarting the flow.`), r(e, await Vr(e, t, n, n === "getOobCode"))) : Promise.reject(i)) : i === "PHONE_PROVIDER" ? e._getRecaptchaConfig()?.isProviderEnabled("PHONE_PROVIDER") ? r(e, await Vr(e, t, n)).catch(async (i) => e._getRecaptchaConfig()?.getProviderEnforcementState("PHONE_PROVIDER") === "AUDIT" && (i.code === "auth/missing-recaptcha-token" || i.code === "auth/invalid-app-credential") ? (console.log(`Failed to verify with reCAPTCHA Enterprise. Automatically triggering the reCAPTCHA v2 flow to complete the ${n} flow.`), r(e, await Vr(e, t, n, !1, !0))) : Promise.reject(i)) : r(e, await Vr(e, t, n, !1, !0)) : Promise.reject(i + " provider is not supported.");
}
function Ur(e, t) {
	let n = Ht(e, "auth");
	if (n.isInitialized()) {
		let e = n.getImmediate();
		if (h(n.getOptions(), t ?? {})) return e;
		w(e, "already-initialized");
	}
	return n.initialize({ options: t });
}
function Wr(e, t) {
	let n = t?.persistence || [], r = (Array.isArray(n) ? n : [n]).map(N);
	t?.errorMap && e._updateErrorMap(t.errorMap), e._initializeWithPersistence(r, t?.popupRedirectResolver);
}
function Gr(e, t, n) {
	let r = P(e);
	D(/^https?:\/\//.test(t), r, "invalid-emulator-scheme");
	let i = !!n?.disableWarnings, a = Kr(t), { host: o, port: s } = qr(t), c = s === null ? "" : `:${s}`, l = { url: `${a}//${o}${c}/` }, u = Object.freeze({
		host: o,
		port: s,
		protocol: a.replace(":", ""),
		options: Object.freeze({ disableWarnings: i })
	});
	r._canInitEmulator ? (r.config.emulator = l, r.emulatorConfig = u, r.settings.appVerificationDisabledForTesting = !0, Ce(o) ? we(`${a}//${o}${c}`) : i || Yr()) : (D(r.config.emulator && r.emulatorConfig, r, "emulator-config-failed"), D(h(l, r.config.emulator) && h(u, r.emulatorConfig), r, "emulator-config-failed"));
}
function Kr(e) {
	let t = e.indexOf(":");
	return t < 0 ? "" : e.substr(0, t + 1);
}
function qr(e) {
	let t = Kr(e), n = /(\/\/)?([^?#/]+)/.exec(e.substr(t.length));
	if (!n) return {
		host: "",
		port: null
	};
	let r = n[2].split("@").pop() || "", i = /^(\[[^\]]+\])(:|$)/.exec(r);
	if (i) {
		let e = i[1];
		return {
			host: e,
			port: Jr(r.substr(e.length + 1))
		};
	}
	{
		let [e, t] = r.split(":");
		return {
			host: e,
			port: Jr(t)
		};
	}
}
function Jr(e) {
	if (!e) return null;
	let t = Number(e);
	return isNaN(t) ? null : t;
}
function Yr() {
	function e() {
		let e = document.createElement("p"), t = e.style;
		e.innerText = "Running in emulator mode. Do not use with production credentials.", t.position = "fixed", t.width = "100%", t.backgroundColor = "#ffffff", t.border = ".1em solid #000000", t.color = "#b50000", t.bottom = "0px", t.left = "0px", t.margin = "0px", t.zIndex = "10000", t.textAlign = "center", e.classList.add("firebase-emulator-warning"), document.body.appendChild(e);
	}
	typeof console < "u" && typeof console.info == "function" && console.info("WARNING: You are using the Auth Emulator, which is intended for local testing only.  Do not use with production credentials."), typeof window < "u" && typeof document < "u" && (document.readyState === "loading" ? window.addEventListener("DOMContentLoaded", e) : e());
}
var Xr = class {
	constructor(e, t) {
		this.providerId = e, this.signInMethod = t;
	}
	toJSON() {
		return O("not implemented");
	}
	_getIdTokenResponse(e) {
		return O("not implemented");
	}
	_linkToIdToken(e, t) {
		return O("not implemented");
	}
	_getReauthenticationResolver(e) {
		return O("not implemented");
	}
};
async function Zr(e, t) {
	return j(e, "POST", "/v1/accounts:signUp", t);
}
async function Qr(e, t) {
	return Mn(e, "POST", "/v1/accounts:signInWithPassword", A(e, t));
}
async function $r(e, t) {
	return j(e, "POST", "/v1/accounts:sendOobCode", A(e, t));
}
async function ei(e, t) {
	return $r(e, t);
}
async function ti(e, t) {
	return $r(e, t);
}
async function ni(e, t) {
	return Mn(e, "POST", "/v1/accounts:signInWithEmailLink", A(e, t));
}
async function ri(e, t) {
	return Mn(e, "POST", "/v1/accounts:signInWithEmailLink", A(e, t));
}
var ii = class e extends Xr {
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
			case "password": return Hr(e, {
				returnSecureToken: !0,
				email: this._email,
				password: this._password,
				clientType: "CLIENT_TYPE_WEB"
			}, "signInWithPassword", Qr, "EMAIL_PASSWORD_PROVIDER");
			case "emailLink": return ni(e, {
				email: this._email,
				oobCode: this._password
			});
			default: w(e, "internal-error");
		}
	}
	async _linkToIdToken(e, t) {
		switch (this.signInMethod) {
			case "password": return Hr(e, {
				idToken: t,
				returnSecureToken: !0,
				email: this._email,
				password: this._password,
				clientType: "CLIENT_TYPE_WEB"
			}, "signUpPassword", Zr, "EMAIL_PASSWORD_PROVIDER");
			case "emailLink": return ri(e, {
				idToken: t,
				email: this._email,
				oobCode: this._password
			});
			default: w(e, "internal-error");
		}
	}
	_getReauthenticationResolver(e) {
		return this._getIdTokenResponse(e);
	}
};
async function F(e, t) {
	return Mn(e, "POST", "/v1/accounts:signInWithIdp", A(e, t));
}
var ai = "http://localhost", oi = class e extends Xr {
	constructor() {
		super(...arguments), this.pendingToken = null;
	}
	static _fromParams(t) {
		let n = new e(t.providerId, t.signInMethod);
		return t.idToken || t.accessToken ? (t.idToken && (n.idToken = t.idToken), t.accessToken && (n.accessToken = t.accessToken), t.nonce && !t.pendingToken && (n.nonce = t.nonce), t.pendingToken && (n.pendingToken = t.pendingToken)) : t.oauthToken && t.oauthTokenSecret ? (n.accessToken = t.oauthToken, n.secret = t.oauthTokenSecret) : w("argument-error"), n;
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
		return F(e, this.buildRequest());
	}
	_linkToIdToken(e, t) {
		let n = this.buildRequest();
		return n.idToken = t, F(e, n);
	}
	_getReauthenticationResolver(e) {
		let t = this.buildRequest();
		return t.autoCreate = !1, F(e, t);
	}
	buildRequest() {
		let e = {
			requestUri: ai,
			returnSecureToken: !0
		};
		if (this.pendingToken) e.pendingToken = this.pendingToken;
		else {
			let t = {};
			this.idToken && (t.id_token = this.idToken), this.accessToken && (t.access_token = this.accessToken), this.secret && (t.oauth_token_secret = this.secret), t.providerId = this.providerId, this.nonce && !this.pendingToken && (t.nonce = this.nonce), e.postBody = ge(t);
		}
		return e;
	}
};
function si(e) {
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
function ci(e) {
	let t = _e(ve(e)).link, n = t ? _e(ve(t)).deep_link_id : null, r = _e(ve(e)).deep_link_id;
	return (r ? _e(ve(r)).link : null) || r || n || t || e;
}
var li = class e {
	constructor(e) {
		let t = _e(ve(e)), n = t.apiKey ?? null, r = t.oobCode ?? null, i = si(t.mode ?? null);
		D(n && r && i, "argument-error"), this.apiKey = n, this.operation = i, this.code = r, this.continueUrl = t.continueUrl ?? null, this.languageCode = t.lang ?? null, this.tenantId = t.tenantId ?? null;
	}
	static parseLink(t) {
		let n = ci(t);
		try {
			return new e(n);
		} catch {
			return null;
		}
	}
}, ui = class e {
	constructor() {
		this.providerId = e.PROVIDER_ID;
	}
	static credential(e, t) {
		return ii._fromEmailAndPassword(e, t);
	}
	static credentialWithLink(e, t) {
		let n = li.parseLink(t);
		return D(n, "argument-error"), ii._fromEmailAndCode(e, n.code, n.tenantId);
	}
};
ui.PROVIDER_ID = "password", ui.EMAIL_PASSWORD_SIGN_IN_METHOD = "password", ui.EMAIL_LINK_SIGN_IN_METHOD = "emailLink";
var di = class {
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
}, fi = class extends di {
	constructor() {
		super(...arguments), this.scopes = [];
	}
	addScope(e) {
		return this.scopes.includes(e) || this.scopes.push(e), this;
	}
	getScopes() {
		return [...this.scopes];
	}
}, pi = class e extends fi {
	constructor() {
		super("facebook.com");
	}
	static credential(t) {
		return oi._fromParams({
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
pi.FACEBOOK_SIGN_IN_METHOD = "facebook.com", pi.PROVIDER_ID = "facebook.com";
var mi = class e extends fi {
	constructor() {
		super("google.com"), this.addScope("profile");
	}
	static credential(t, n) {
		return oi._fromParams({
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
mi.GOOGLE_SIGN_IN_METHOD = "google.com", mi.PROVIDER_ID = "google.com";
var hi = class e extends fi {
	constructor() {
		super("github.com");
	}
	static credential(t) {
		return oi._fromParams({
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
hi.GITHUB_SIGN_IN_METHOD = "github.com", hi.PROVIDER_ID = "github.com";
var gi = class e extends fi {
	constructor() {
		super("twitter.com");
	}
	static credential(t, n) {
		return oi._fromParams({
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
gi.TWITTER_SIGN_IN_METHOD = "twitter.com", gi.PROVIDER_ID = "twitter.com";
var _i = class e {
	constructor(e) {
		this.user = e.user, this.providerId = e.providerId, this._tokenResponse = e._tokenResponse, this.operationType = e.operationType;
	}
	static async _fromIdTokenResponse(t, n, r, i = !1) {
		let a = await ir._fromIdTokenResponse(t, r, i), o = vi(r);
		return new e({
			user: a,
			providerId: o,
			_tokenResponse: r,
			operationType: n
		});
	}
	static async _forOperation(t, n, r) {
		await t._updateTokensIfNecessary(r, !0);
		let i = vi(r);
		return new e({
			user: t,
			providerId: i,
			_tokenResponse: r,
			operationType: n
		});
	}
};
function vi(e) {
	return e.providerId ? e.providerId : "phoneNumber" in e ? "phone" : null;
}
var yi = class e extends m {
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
function bi(e, t, n, r) {
	return (t === "reauthenticate" ? n._getReauthenticationResolver(e) : n._getIdTokenResponse(e)).catch((n) => {
		throw n.code === "auth/multi-factor-auth-required" ? yi._fromErrorAndOperation(e, n, t, r) : n;
	});
}
async function xi(e, t, n = !1) {
	let r = await qn(e, t._linkToIdToken(e.auth, await e.getIdToken()), n);
	return _i._forOperation(e, "link", r);
}
async function Si(e, t, n = !1) {
	let { auth: r } = e;
	if (S(r.app)) return Promise.reject(E(r));
	let i = "reauthenticate";
	try {
		let a = await qn(e, bi(r, i, t, e), n);
		D(a.idToken, r, "internal-error");
		let o = Gn(a.idToken);
		D(o, r, "internal-error");
		let { sub: s } = o;
		return D(e.uid === s, r, "user-mismatch"), _i._forOperation(e, i, a);
	} catch (e) {
		throw e?.code === "auth/user-not-found" && w(r, "user-mismatch"), e;
	}
}
async function Ci(e, t, n = !1) {
	if (S(e.app)) return Promise.reject(E(e));
	let r = "signIn", i = await bi(e, r, t), a = await _i._fromIdTokenResponse(e, r, i);
	return n || await e._updateCurrentUser(a.user), a;
}
async function wi(e, t) {
	return Ci(P(e), t);
}
function Ti(e, t, n) {
	D(n.url?.length > 0, e, "invalid-continue-uri"), D(n.dynamicLinkDomain === void 0 || n.dynamicLinkDomain.length > 0, e, "invalid-dynamic-link-domain"), D(n.linkDomain === void 0 || n.linkDomain.length > 0, e, "invalid-hosting-link-domain"), t.continueUrl = n.url, t.dynamicLinkDomain = n.dynamicLinkDomain, t.linkDomain = n.linkDomain, t.canHandleCodeInApp = n.handleCodeInApp, n.iOS && (D(n.iOS.bundleId.length > 0, e, "missing-ios-bundle-id"), t.iOSBundleId = n.iOS.bundleId), n.android && (D(n.android.packageName.length > 0, e, "missing-android-pkg-name"), t.androidInstallApp = n.android.installApp, t.androidMinimumVersionCode = n.android.minimumVersion, t.androidPackageName = n.android.packageName);
}
async function Ei(e) {
	let t = P(e);
	t._getPasswordPolicyInternal() && await t._updatePasswordPolicy();
}
async function Di(e, t, n) {
	let r = P(e), i = {
		requestType: "PASSWORD_RESET",
		email: t,
		clientType: "CLIENT_TYPE_WEB"
	};
	n && Ti(r, i, n), await Hr(r, i, "getOobCode", ti, "EMAIL_PASSWORD_PROVIDER");
}
function Oi(e, t, n) {
	return S(e.app) ? Promise.reject(E(e)) : wi(g(e), ui.credential(t, n)).catch(async (t) => {
		throw t.code === "auth/password-does-not-meet-requirements" && Ei(e), t;
	});
}
async function ki(e, t) {
	let n = g(e), r = {
		requestType: "VERIFY_EMAIL",
		idToken: await e.getIdToken()
	};
	t && Ti(n.auth, r, t);
	let { email: i } = await ei(n.auth, r);
	i !== e.email && await e.reload();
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
		super(() => window.localStorage, "LOCAL"), this.boundEventHandler = (e, t) => this.onStorageEvent(e, t), this.listeners = {}, this.localCache = {}, this.pollTimer = null, this.fallbackToPolling = xr(), this._shouldAllowMigration = !0;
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
		br() && i !== e.newValue && e.newValue !== e.oldValue ? setTimeout(r, Ri) : r();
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
function I() {
	return window;
}
function qi(e) {
	I().location.href = e;
}
function Ji() {
	return I().WorkerGlobalScope !== void 0 && typeof I().importScripts == "function";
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
			return this.isClosing || gn(`Firebase Auth cross-tab polling failed with error: ${e}`), [];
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
Pr("rcb"), new Tn(3e4, 6e4);
function pa(e, t) {
	return t ? N(t) : (D(e._popupRedirectResolver, e, "argument-error"), e._popupRedirectResolver);
}
var ma = class extends Xr {
	constructor(e) {
		super("custom", "custom"), this.params = e;
	}
	_getIdTokenResponse(e) {
		return F(e, this._buildIdpRequest());
	}
	_linkToIdToken(e, t) {
		return F(e, this._buildIdpRequest(t));
	}
	_getReauthenticationResolver(e) {
		return F(e, this._buildIdpRequest());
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
	return Ci(e.auth, new ma(e), e.bypassAuthState);
}
function ga(e) {
	let { auth: t, user: n } = e;
	return D(n, t, "internal-error"), Si(n, new ma(e), e.bypassAuthState);
}
async function _a(e) {
	let { auth: t, user: n } = e;
	return D(n, t, "internal-error"), xi(n, new ma(e), e.bypassAuthState);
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
			default: w(this.auth, "internal-error");
		}
	}
	resolve(e) {
		k(this.pendingPromise, "Pending promise was never set"), this.pendingPromise.resolve(e), this.unregisterAndCleanUp();
	}
	reject(e) {
		k(this.pendingPromise, "Pending promise was never set"), this.pendingPromise.reject(e), this.unregisterAndCleanUp();
	}
	unregisterAndCleanUp() {
		this.eventManager && this.eventManager.unregisterConsumer(this), this.pendingPromise = null, this.cleanUp();
	}
}, ya = new Tn(2e3, 1e4), ba = class e extends va {
	constructor(t, n, r, i, a) {
		super(t, n, i, a), this.provider = r, this.authWindow = null, this.pollId = null, e.currentPopupAction && e.currentPopupAction.cancel(), e.currentPopupAction = this;
	}
	async executeNotNull() {
		let e = await this.execute();
		return D(e, this.auth, "internal-error"), e;
	}
	async onExecution() {
		k(this.filter.length === 1, "Popup operations only handle one event");
		let e = Gi();
		this.authWindow = await this.resolver._openPopup(this.auth, this.provider, this.filter[0], e), this.authWindow.associatedEvent = e, this.resolver._originValidation(this.auth).catch((e) => {
			this.reject(e);
		}), this.resolver._isIframeWebStorageSupported(this.auth, (e) => {
			e || this.reject(T(this.auth, "web-storage-unsupported"));
		}), this.pollUserCancellation();
	}
	get eventId() {
		return this.authWindow?.associatedEvent || null;
	}
	cancel() {
		this.reject(T(this.auth, "cancelled-popup-request"));
	}
	cleanUp() {
		this.authWindow && this.authWindow.close(), this.pollId && window.clearTimeout(this.pollId), this.authWindow = null, this.pollId = null, e.currentPopupAction = null;
	}
	pollUserCancellation() {
		let e = () => {
			this.pollId = this.authWindow?.window?.closed ? window.setTimeout(() => {
				this.pollId = null, this.reject(T(this.auth, "popup-closed-by-user"));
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
	return N(e._redirectPersistence);
}
function Da(e) {
	return cr(xa, e.config.apiKey, e.name);
}
async function Oa(e, t, n = !1) {
	if (S(e.app)) return Promise.reject(E(e));
	let r = P(e), i = await new Ca(r, pa(r, t), n).execute();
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
			t.onError(T(this.auth, n));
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
	return j(e, "GET", "/v1/projects", t);
}
var Fa = /^\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3}$/, Ia = /^https?/;
async function La(e) {
	if (e.config.emulator) return;
	let { authorizedDomains: t } = await Pa(e);
	for (let e of t) try {
		if (Ra(e)) return;
	} catch {}
	w(e, "unauthorized-domain");
}
function Ra(e) {
	let t = bn(), { protocol: n, hostname: r } = new URL(t);
	if (e.startsWith("chrome-extension://")) {
		let i = new URL(e);
		return i.hostname === "" && r === "" ? n === "chrome-extension:" && e.replace("chrome-extension://", "") === t.replace("chrome-extension://", "") : n === "chrome-extension:" && i.hostname === r;
	}
	if (!Ia.test(n)) return !1;
	if (Fa.test(e)) return r === e;
	let i = e.replace(/\./g, "\\.");
	return RegExp("^(.+\\." + i + "|" + i + ")$", "i").test(r);
}
var za = new Tn(3e4, 6e4);
function Ba() {
	let e = I().___jsl;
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
					Ba(), n(T(e, "network-request-failed"));
				},
				timeout: za.get()
			});
		}
		if (I().gapi?.iframes?.Iframe) t(gapi.iframes.getContext());
		else if (I().gapi?.load) r();
		else {
			let t = Pr("iframefcb");
			return I()[t] = () => {
				gapi.load ? r() : n(T(e, "network-request-failed"));
			}, jr(`${Nr()}?onload=${t}`).catch((e) => n(e));
		}
	}).catch((e) => {
		throw Ha = null, e;
	});
}
var Ha = null;
function Ua(e) {
	return Ha ||= Va(e), Ha;
}
var Wa = new Tn(5e3, 15e3), Ga = "__/auth/iframe", Ka = "emulator/auth/iframe", qa = {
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
	D(t.authDomain, e, "auth-domain-config-required");
	let n = t.emulator ? En(t, Ka) : `https://${e.config.authDomain}/${Ga}`, r = {
		apiKey: t.apiKey,
		appName: e.name,
		v: Wt
	}, i = Ja.get(e.config.apiHost);
	i && (r.eid = i);
	let a = e._getFrameworks();
	return a.length && (r.fw = a.join(",")), `${n}?${ge(r).slice(1)}`;
}
async function Xa(e) {
	let t = await Ua(e), n = I().gapi;
	return D(n, e, "internal-error"), t.open({
		where: document.body,
		url: Ya(e),
		messageHandlersFilter: n.iframes.CROSS_ORIGIN_IFRAMES_FILTER,
		attributes: qa,
		dontclear: !0
	}, (t) => new Promise(async (n, r) => {
		await t.restyle({ setHideOnLeave: !1 });
		let i = T(e, "network-request-failed"), a = I().setTimeout(() => {
			r(i);
		}, Wa.get());
		function o() {
			I().clearTimeout(a), n(t);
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
	}, l = p().toLowerCase();
	n && (s = pr(l) ? eo : n), dr(l) && (t ||= to, c.scrollbars = "yes");
	let u = Object.entries(c).reduce((e, [t, n]) => `${e}${t}=${n},`, "");
	if (yr(l) && s !== "_self") return io(t || "", s), new no(null);
	let d = window.open(t || "", s, u);
	D(d, e, "popup-blocked");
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
	D(e.config.authDomain, e, "auth-domain-config-required"), D(e.config.apiKey, e, "invalid-api-key");
	let o = {
		apiKey: e.config.apiKey,
		appName: e.name,
		authType: n,
		redirectUrl: r,
		v: Wt,
		eventId: i
	};
	if (t instanceof di) {
		t.setDefaultLanguage(e.languageCode), o.providerId = t.providerId || "", me(t.getCustomParameters()) || (o.customParameters = JSON.stringify(t.getCustomParameters()));
		for (let [e, t] of Object.entries(a || {})) o[e] = t;
	}
	if (t instanceof fi) {
		let e = t.getScopes().filter((e) => e !== "");
		e.length > 0 && (o.scopes = e.join(","));
	}
	e.tenantId && (o.tid = e.tenantId);
	let s = o;
	for (let e of Object.keys(s)) s[e] === void 0 && delete s[e];
	let c = await e._getAppCheckToken(), l = c ? `#${so}=${encodeURIComponent(c)}` : "";
	return `${lo(e)}?${ge(s).slice(1)}${l}`;
}
function lo({ config: e }) {
	return e.emulator ? En(e, oo) : `https://${e.authDomain}/${ao}`;
}
var uo = "webStorageSupport", fo = class {
	constructor() {
		this.eventManagers = {}, this.iframes = {}, this.originValidationPromises = {}, this._redirectPersistence = Hi, this._completeRedirectFn = Oa, this._overrideRedirectResult = Ta;
	}
	async _openPopup(e, t, n, r) {
		return k(this.eventManagers[e._key()]?.manager, "_initialize() not called before _openPopup()"), ro(e, await co(e, t, n, bn(), r), Gi());
	}
	async _openRedirect(e, t, n, r) {
		return await this._originValidation(e), qi(await co(e, t, n, bn(), r)), new Promise(() => {});
	}
	_initialize(e) {
		let t = e._key();
		if (this.eventManagers[t]) {
			let { manager: e, promise: n } = this.eventManagers[t];
			return e ? Promise.resolve(e) : (k(n, "If manager is not set, promise should be"), n);
		}
		let n = this.initAndGetManager(e);
		return this.eventManagers[t] = { promise: n }, n.catch(() => {
			delete this.eventManagers[t];
		}), n;
	}
	async initAndGetManager(e) {
		let t = await Xa(e), n = new Aa(e);
		return t.register("authEvent", (t) => (D(t?.authEvent, e, "invalid-auth-event"), { status: n.onEvent(t.authEvent) ? "ACK" : "ERROR" }), gapi.iframes.CROSS_ORIGIN_IFRAMES_FILTER), this.eventManagers[e._key()] = { manager: n }, this.iframes[e._key()] = t, n;
	}
	_isIframeWebStorageSupported(e, t) {
		this.iframes[e._key()].send(uo, { type: uo }, (n) => {
			let r = n?.[0]?.[uo];
			r !== void 0 && t(!!r), w(e, "internal-error");
		}, gapi.iframes.CROSS_ORIGIN_IFRAMES_FILTER);
	}
	_originValidation(e) {
		let t = e._key();
		return this.originValidationPromises[t] || (this.originValidationPromises[t] = La(e)), this.originValidationPromises[t];
	}
	get _shouldInitProactively() {
		return xr() || fr() || vr();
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
		D(this.auth._initializationPromise, "dependent-sdk-initialized-before-auth");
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
	Vt(new _("auth", (t, { options: n }) => {
		let r = t.getProvider("app").getImmediate(), i = t.getProvider("heartbeat"), a = t.getProvider("app-check-internal"), { apiKey: o, authDomain: s } = r.options;
		D(o && !o.includes(":"), "invalid-api-key", { appName: r.name });
		let c = new Dr(r, i, a, {
			apiKey: o,
			authDomain: s,
			clientPlatform: e,
			apiHost: "identitytoolkit.googleapis.com",
			tokenApiHost: "securetoken.googleapis.com",
			apiScheme: "https",
			sdkClientVersion: Sr(e)
		});
		return Wr(c, n), c;
	}, "PUBLIC").setInstantiationMode("EXPLICIT").setInstanceCreatedCallback((e, t, n) => {
		e.getProvider("auth-internal").initialize();
	})), Vt(new _("auth-internal", (e) => ((e) => new ho(e))(P(e.getProvider("auth").getImmediate())), "PRIVATE").setInstantiationMode("EXPLICIT")), qt(po, mo, go(e)), qt(po, mo, "esm2020");
}
var vo = ne("authIdTokenMaxAge") || 300, yo = null, bo = (e) => async (t) => {
	let n = t && await t.getIdTokenResult(), r = n && ((/* @__PURE__ */ new Date()).getTime() - Date.parse(n.issuedAtTime)) / 1e3;
	if (r && r > vo) return;
	let i = n?.token;
	yo !== i && (yo = i, await fetch(e, {
		method: i ? "POST" : "DELETE",
		headers: i ? { Authorization: `Bearer ${i}` } : {}
	}));
};
function xo(e = Kt()) {
	let t = Ht(e, "auth");
	if (t.isInitialized()) return t.getImmediate();
	let n = Ur(e, {
		popupRedirectResolver: fo,
		persistence: [
			fa,
			Bi,
			Hi
		]
	}), r = ne("authTokenSyncURL");
	if (r && typeof isSecureContext == "boolean" && isSecureContext) {
		let e = new URL(r, location.origin);
		if (location.origin === e.origin) {
			let t = bo(e.toString());
			Mi(n, t, () => t(n.currentUser)), ji(n, (e) => t(e));
		}
	}
	let i = ee("auth");
	return i && Gr(n, `http://${i}`), n;
}
function So() {
	return document.getElementsByTagName("head")?.[0] ?? document;
}
Ar({
	loadJS(e) {
		return new Promise((t, n) => {
			let r = document.createElement("script");
			r.setAttribute("src", e), r.onload = t, r.onerror = (e) => {
				let t = T("internal-error");
				t.customData = e, n(t);
			}, r.type = "text/javascript", r.charset = "UTF-8", So().appendChild(r);
		});
	},
	gapiScript: "https://apis.google.com/js/api.js",
	recaptchaV2Script: "https://www.google.com/recaptcha/api.js",
	recaptchaEnterpriseScript: "https://www.google.com/recaptcha/enterprise.js?render="
}), _o("Browser");
// node_modules/@simplewebauthn/browser/esm/helpers/bufferToBase64URLString.js
function L(e) {
	let t = new Uint8Array(e), n = "";
	for (let e of t) n += String.fromCharCode(e);
	return btoa(n).replace(/\+/g, "-").replace(/\//g, "_").replace(/=/g, "");
}
// node_modules/@simplewebauthn/browser/esm/helpers/base64URLStringToBuffer.js
function Co(e) {
	let t = e.replace(/-/g, "+").replace(/_/g, "/"), n = (4 - t.length % 4) % 4, r = t.padEnd(t.length + n, "="), i = atob(r), a = new ArrayBuffer(i.length), o = new Uint8Array(a);
	for (let e = 0; e < i.length; e++) o[e] = i.charCodeAt(e);
	return a;
}
// node_modules/@simplewebauthn/browser/esm/helpers/browserSupportsWebAuthn.js
function R() {
	return wo.stubThis(globalThis?.PublicKeyCredential !== void 0 && typeof globalThis.PublicKeyCredential == "function");
}
var wo = { stubThis: (e) => e };
// node_modules/@simplewebauthn/browser/esm/helpers/toPublicKeyCredentialDescriptor.js
function To(e) {
	let { id: t } = e;
	return {
		...e,
		id: Co(t),
		transports: e.transports,
		type: e.type
	};
}
// node_modules/@simplewebauthn/browser/esm/helpers/isValidDomain.js
function Eo(e) {
	return e === "localhost" || /^((xn--[a-z0-9-]+|[a-z0-9]+(-[a-z0-9]+)*)\.)+([a-z]{2,}|xn--[a-z0-9-]+)$/i.test(e);
}
// node_modules/@simplewebauthn/browser/esm/helpers/webAuthnError.js
var z = class extends Error {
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
function Do({ error: e, options: t }) {
	let { publicKey: n } = t;
	if (!n) throw Error("options was missing required publicKey property");
	if (e.name === "AbortError") {
		if (t.signal instanceof AbortSignal) return new z({
			message: "Registration ceremony was sent an abort signal",
			code: "ERROR_CEREMONY_ABORTED",
			cause: e
		});
	} else if (e.name === "ConstraintError") {
		if (n.authenticatorSelection?.requireResidentKey === !0) return new z({
			message: "Discoverable credentials were required but no available authenticator supported it",
			code: "ERROR_AUTHENTICATOR_MISSING_DISCOVERABLE_CREDENTIAL_SUPPORT",
			cause: e
		});
		if (t.mediation === "conditional" && n.authenticatorSelection?.userVerification === "required") return new z({
			message: "User verification was required during automatic registration but it could not be performed",
			code: "ERROR_AUTO_REGISTER_USER_VERIFICATION_FAILURE",
			cause: e
		});
		if (n.authenticatorSelection?.userVerification === "required") return new z({
			message: "User verification was required but no available authenticator supported it",
			code: "ERROR_AUTHENTICATOR_MISSING_USER_VERIFICATION_SUPPORT",
			cause: e
		});
	} else if (e.name === "InvalidStateError") return new z({
		message: "The authenticator was previously registered",
		code: "ERROR_AUTHENTICATOR_PREVIOUSLY_REGISTERED",
		cause: e
	});
	else if (e.name === "NotAllowedError") return new z({
		message: e.message,
		code: "ERROR_PASSTHROUGH_SEE_CAUSE_PROPERTY",
		cause: e
	});
	else if (e.name === "NotSupportedError") return n.pubKeyCredParams.filter((e) => e.type === "public-key").length === 0 ? new z({
		message: "No entry in pubKeyCredParams was of type \"public-key\"",
		code: "ERROR_MALFORMED_PUBKEYCREDPARAMS",
		cause: e
	}) : new z({
		message: "No available authenticator supported any of the specified pubKeyCredParams algorithms",
		code: "ERROR_AUTHENTICATOR_NO_SUPPORTED_PUBKEYCREDPARAMS_ALG",
		cause: e
	});
	else if (e.name === "SecurityError") {
		let t = globalThis.location.hostname;
		if (!Eo(t)) return new z({
			message: `${globalThis.location.hostname} is an invalid domain`,
			code: "ERROR_INVALID_DOMAIN",
			cause: e
		});
		if (n.rp.id !== t) return new z({
			message: `The RP ID "${n.rp.id}" is invalid for this domain`,
			code: "ERROR_INVALID_RP_ID",
			cause: e
		});
	} else if (e.name === "TypeError") {
		if (n.user.id.byteLength < 1 || n.user.id.byteLength > 64) return new z({
			message: "User ID was not between 1 and 64 characters",
			code: "ERROR_INVALID_USER_ID_LENGTH",
			cause: e
		});
	} else if (e.name === "UnknownError") return new z({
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
// node_modules/@simplewebauthn/browser/esm/methods/startRegistration.js
async function jo(e) {
	!e.optionsJSON && e.challenge && (console.warn("startRegistration() was not called correctly. It will try to continue with the provided options, but this call should be refactored to use the expected call structure instead. See https://simplewebauthn.dev/docs/packages/browser#typeerror-cannot-read-properties-of-undefined-reading-challenge for more information."), e = { optionsJSON: e });
	let { optionsJSON: t, useAutoRegister: n = !1 } = e;
	if (!R()) throw Error("WebAuthn is not supported in this browser");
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
		e !== null && (f = L(e));
	} catch (e) {
		Mo("getPublicKey()", e);
	}
	let ee;
	if (typeof c.getAuthenticatorData == "function") try {
		ee = L(c.getAuthenticatorData());
	} catch (e) {
		Mo("getAuthenticatorData()", e);
	}
	return {
		id: o,
		rawId: L(s),
		response: {
			attestationObject: L(c.attestationObject),
			clientDataJSON: L(c.clientDataJSON),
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
// node_modules/@simplewebauthn/browser/esm/helpers/browserSupportsWebAuthnAutofill.js
function No() {
	if (!R()) return Po.stubThis(new Promise((e) => e(!1)));
	let e = globalThis.PublicKeyCredential;
	return e?.isConditionalMediationAvailable === void 0 ? Po.stubThis(new Promise((e) => e(!1))) : Po.stubThis(e.isConditionalMediationAvailable());
}
var Po = { stubThis: (e) => e };
// node_modules/@simplewebauthn/browser/esm/helpers/identifyAuthenticationError.js
function Fo({ error: e, options: t }) {
	let { publicKey: n } = t;
	if (!n) throw Error("options was missing required publicKey property");
	if (e.name === "AbortError") {
		if (t.signal instanceof AbortSignal) return new z({
			message: "Authentication ceremony was sent an abort signal",
			code: "ERROR_CEREMONY_ABORTED",
			cause: e
		});
	} else if (e.name === "NotAllowedError") return new z({
		message: e.message,
		code: "ERROR_PASSTHROUGH_SEE_CAUSE_PROPERTY",
		cause: e
	});
	else if (e.name === "SecurityError") {
		let t = globalThis.location.hostname;
		if (!Eo(t)) return new z({
			message: `${globalThis.location.hostname} is an invalid domain`,
			code: "ERROR_INVALID_DOMAIN",
			cause: e
		});
		if (n.rpId !== t) return new z({
			message: `The RP ID "${n.rpId}" is invalid for this domain`,
			code: "ERROR_INVALID_RP_ID",
			cause: e
		});
	} else if (e.name === "UnknownError") return new z({
		message: "The authenticator was unable to process the specified options, or could not create a new assertion signature",
		code: "ERROR_AUTHENTICATOR_GENERAL_ERROR",
		cause: e
	});
	return e;
}
// node_modules/@simplewebauthn/browser/esm/methods/startAuthentication.js
async function Io(e) {
	!e.optionsJSON && e.challenge && (console.warn("startAuthentication() was not called correctly. It will try to continue with the provided options, but this call should be refactored to use the expected call structure instead. See https://simplewebauthn.dev/docs/packages/browser#typeerror-cannot-read-properties-of-undefined-reading-challenge for more information."), e = { optionsJSON: e });
	let { optionsJSON: t, useBrowserAutofill: n = !1, verifyBrowserAutofillInput: r = !0 } = e;
	if (!R()) throw Error("WebAuthn is not supported in this browser");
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
	return u.userHandle && (f = L(u.userHandle)), {
		id: c,
		rawId: L(l),
		response: {
			authenticatorData: L(u.authenticatorData),
			clientDataJSON: L(u.clientDataJSON),
			signature: L(u.signature),
			userHandle: f
		},
		type: d,
		clientExtensionResults: s.getClientExtensionResults(),
		authenticatorAttachment: Ao(s.authenticatorAttachment)
	};
}
// src/portal-login.js
var Lo = document.getElementById("has-login-form"), Ro = document.getElementById("has-login-email"), zo = document.getElementById("has-login-password"), Bo = document.getElementById("has-signin"), Vo = document.getElementById("has-login-status"), Ho = document.getElementById("toggle-password");
Lo.insertAdjacentHTML("afterend", "\n<section id=\"factor-chooser\" class=\"factor-chooser\" hidden aria-labelledby=\"factor-title\">\n  <h3 id=\"factor-title\">Choose a way to verify</h3>\n  <div id=\"factor-methods\" role=\"list\"></div>\n  <button id=\"factor-chooser-back\" class=\"login-link\" type=\"button\">Back</button>\n</section>\n<section id=\"authenticator-panel\" hidden aria-labelledby=\"authenticator-title\">\n  <h3 id=\"authenticator-title\">Microsoft Authenticator</h3>\n  <p id=\"authenticator-description\"></p>\n  <img id=\"authenticator-qr\" alt=\"\" width=\"220\" height=\"220\" hidden>\n  <p id=\"authenticator-secret\" hidden></p>\n  <form id=\"authenticator-form\"><label>6-digit code<input id=\"authenticator-code\" inputmode=\"numeric\" autocomplete=\"one-time-code\" pattern=\"[0-9 ]{6,8}\" maxlength=\"8\" required></label><button type=\"submit\">Verify code</button></form>\n  <button id=\"authenticator-lost\" class=\"login-link\" type=\"button\">Authenticator deleted? Rebind securely</button><button id=\"authenticator-back\" class=\"login-link\" type=\"button\">Choose another method</button>\n</section>\n<section id=\"passkey-panel\" hidden aria-labelledby=\"passkey-title\">\n  <h3 id=\"passkey-title\">Verify your passkey</h3><p id=\"passkey-description\"></p>\n  <p class=\"passkey-note\">On a shared computer, use your personal phone or security key. Avoid saving a passkey in a shared Windows account.</p>\n  <label id=\"passkey-name-label\" hidden>Name this passkey<input id=\"passkey-name\" maxlength=\"80\" placeholder=\"My phone or security key\" autocomplete=\"off\"></label>\n  <button id=\"passkey-action\" type=\"button\">Continue with passkey</button>\n  <button id=\"use-recovery\" class=\"login-link\" type=\"button\">Use a recovery code</button>\n  <form id=\"recovery-form\" hidden><label>Recovery code<input id=\"recovery-code\" autocomplete=\"off\" spellcheck=\"false\" required maxlength=\"39\" placeholder=\"xxxx-xxxx-xxxx-xxxx-xxxx-xxxx-xxxx-xxxx\"></label><button type=\"submit\">Recover and add a new passkey</button></form>\n  <p id=\"recovery-help\">Lost all passkeys and recovery codes? Contact your account administrator for identity verification and a security reset.</p>\n  <button id=\"factor-back\" class=\"login-link\" type=\"button\">Choose another method</button>\n</section>\n<section id=\"recovery-codes-panel\" hidden><h3>Save your recovery codes</h3><p>Each code works once, after your email and password. Keep them somewhere safe, separate from your passkey device. These codes are shown only now.</p><pre id=\"recovery-codes\"></pre><button id=\"download-codes\" type=\"button\">Download codes</button><label class=\"save-codes\"><input id=\"codes-saved\" type=\"checkbox\">I have saved my recovery codes</label><button id=\"codes-continue\" type=\"button\" disabled>Continue</button></section>\n<section id=\"security-panel\" hidden><h3>Passkeys</h3><p>Each phone, computer, or security key can have its own passkey.</p><ul id=\"passkey-list\"></ul><p id=\"recovery-count\"></p><label>Name a new passkey<input id=\"backup-name\" maxlength=\"80\" placeholder=\"This phone or computer\" autocomplete=\"off\"></label><button id=\"add-passkey\" type=\"button\">Add this device</button><button id=\"add-other-passkey\" type=\"button\">Add a phone or another device</button><button id=\"rotate-codes\" class=\"login-link\" type=\"button\">Replace recovery codes</button><button id=\"security-continue\" type=\"button\">Continue to HAS-STATION</button></section>\n<section id=\"device-passkey-panel\" hidden><h3>Add a passkey for this device</h3><p>This phone or computer does not have a passkey yet. Add one to sign in with Face ID, Windows Hello, or a fingerprint next time.</p><label>Name this passkey<input id=\"device-passkey-name\" maxlength=\"80\" placeholder=\"This phone or computer\" autocomplete=\"off\"></label><button id=\"save-device-passkey\" type=\"button\">Add a passkey</button><button id=\"skip-device-passkey\" class=\"login-link\" type=\"button\">Not now</button></section>\n<div id=\"login-tools\"><button id=\"verify-email\" class=\"login-link\" type=\"button\" hidden>Send verification email</button><button id=\"reset-password\" class=\"login-link\" type=\"button\">Forgot password?</button><button id=\"switch-account\" class=\"login-link\" type=\"button\" hidden>Sign in with another account</button></div>");
var B = (e) => document.getElementById(e);
B("login-tools").after(Vo);
var V, H, Uo = !1, U = !1, W = !1, Wo = [], G = !1, K = {
	enrolled: !1,
	authenticator: !1
};
function q() {
	try {
		return typeof localStorage > "u" || !H?.uid ? null : JSON.parse(localStorage.getItem("has-device-passkeys:" + H.uid) || "[]");
	} catch {
		return null;
	}
}
function Go(e) {
	let t = q();
	if (e && t && !t.includes(e)) {
		t.push(e);
		try {
			localStorage.setItem("has-device-passkeys:" + H.uid, JSON.stringify(t));
		} catch {}
	}
}
function Ko(e = []) {
	let t = q();
	return !t || e.some((e) => t.includes(e));
}
var qo = new URLSearchParams(location.search).get("security") === "passkeys";
function J(e, t = !1) {
	Vo.textContent = e, Vo.classList.toggle("has-login-error", t);
}
function Y(e) {
	for (let t of [
		"has-login-form",
		"factor-chooser",
		"authenticator-panel",
		"passkey-panel",
		"recovery-codes-panel",
		"security-panel",
		"device-passkey-panel"
	]) B(t).hidden = t !== e;
	B("switch-account").hidden = e === "has-login-form";
}
function X(e) {
	B("passkey-action").hidden = !1, W = !e.enrolled || e.recovery, Y("passkey-panel"), B("passkey-title").textContent = W ? "Create your passkey" : "Verify your passkey", B("passkey-description").textContent = e.recovery ? "Your recovery code was accepted. Create a replacement passkey to complete sign-in." : W ? "After email and password, use Face ID, fingerprint, Windows Hello or a security key to protect your account." : "Confirm using your passkey with Face ID, fingerprint, Windows Hello or a security key.", B("passkey-action").textContent = W ? "Create a passkey" : "Continue with passkey", B("passkey-name-label").hidden = !W, B("use-recovery").hidden = W, B("factor-back").hidden = !!e.recovery, B("recovery-form").hidden = !0, B("passkey-authenticator-fallback")?.remove(), J(""), R() || (B("passkey-action").disabled = !0, J("This browser cannot use passkeys. Use an updated browser, or use a recovery code to enroll on a supported device.", !0));
}
var Jo = {
	passkey: "<svg viewBox=\"0 0 24 24\" aria-hidden=\"true\"><circle cx=\"12\" cy=\"8\" r=\"3\"/><path d=\"M6 19c1.2-3 3.2-4.5 6-4.5S16.8 16 18 19\"/><path d=\"M16 8.5 18 7\"/></svg>",
	totp: "<svg viewBox=\"0 0 24 24\" aria-hidden=\"true\"><rect x=\"6\" y=\"3\" width=\"12\" height=\"18\" rx=\"2\"/><path d=\"M9 7h6M10 17h4\"/></svg>"
};
function Yo(e) {
	K = {
		...K,
		...e,
		enrollTotp: !1
	};
	let t = [], n = !e.enrolled || Ko(e.credentialIds || []);
	if (e.enrolled && t.push({
		id: "choose-passkey",
		kind: "passkey",
		label: "Passkey / Face ID / Windows Hello",
		detail: n ? "Face ID, fingerprint, Windows Hello, or a security key" : "Use Microsoft Authenticator on this device, then add its passkey"
	}), e.authenticator ? t.push({
		id: "choose-authenticator",
		kind: "totp",
		label: "Microsoft Authenticator",
		detail: n ? "Enter the 6-digit code from the app" : "Easier on a new phone or computer"
	}) : t.push({
		id: "choose-authenticator-setup",
		kind: "totp-setup",
		label: "Set up Microsoft Authenticator",
		detail: "Scan a QR code, then enter the 6-digit code"
	}), B("factor-methods").replaceChildren(...t.map((e) => {
		let t = document.createElement("button");
		return t.type = "button", t.id = e.id, t.className = "factor-option", t.dataset.factor = e.kind, t.setAttribute("role", "listitem"), t.innerHTML = `<span class="factor-icon">${Jo[e.kind === "totp-setup" ? "totp" : e.kind]}</span><span class="factor-copy"><strong></strong><small></small></span>`, t.querySelector("strong").textContent = e.label, t.querySelector("small").textContent = e.detail, t.onclick = () => {
			if (e.kind === "passkey") {
				if (K = {
					...K,
					enrollTotp: !1
				}, K.enrolled && q() !== null && !Ko(K.credentialIds || []) && K.authenticator) return J("This device has no saved passkey. Verify with Microsoft Authenticator, then add a passkey for this device."), Z(() => Xo());
				if (X(K), K.enrolled) return B("passkey-action").onclick();
			} else Z(() => Xo());
		}, t;
	})), Y("factor-chooser"), t.length) {
		J("");
		let e = B("factor-methods").querySelector("button");
		typeof e?.focus == "function" && e.focus();
	} else J("No verification method is available for this account. Contact your administrator.", !0);
}
async function Xo({ verifiedPasskey: e = !1 } = {}) {
	if (e && K.replaceTotp && (K = {
		...K,
		authenticator: !1,
		replaceTotp: !1
	}), !K.authenticator && K.enrolled && !e) {
		K = {
			...K,
			enrollTotp: !0
		}, X(K), B("passkey-description").textContent = "Verify your passkey first. You can then set up Microsoft Authenticator.";
		return;
	}
	if (Y("authenticator-panel"), B("authenticator-code").value = "", K.authenticator) {
		B("authenticator-title").textContent = "Microsoft Authenticator", B("authenticator-description").textContent = "Enter the 6-digit code currently shown in Microsoft Authenticator.", B("authenticator-qr").hidden = !0, B("authenticator-secret").hidden = !0, B("authenticator-form").dataset.mode = "verify", J("");
		return;
	}
	let t = await $("/totp/enroll", {});
	B("authenticator-title").textContent = "Set up Microsoft Authenticator", B("authenticator-description").textContent = "Add an account in Microsoft Authenticator and scan this QR code, then enter the 6-digit code.", B("authenticator-qr").hidden = !t.qr, t.qr && (B("authenticator-qr").src = t.qr, B("authenticator-qr").alt = "Microsoft Authenticator setup QR code"), B("authenticator-secret").hidden = !1, B("authenticator-secret").textContent = "Or enter this key manually: " + t.secret, B("authenticator-form").dataset.mode = "confirm", J("");
}
function Zo(e) {
	Wo = e, B("recovery-codes").textContent = e.join("\n"), B("codes-saved").checked = !1, B("codes-continue").disabled = !0, Y("recovery-codes-panel"), J("Save these codes before continuing.");
}
async function Qo(e) {
	if (e.code === "REAUTH_REQUIRED" || e.code === "PASSKEY_REQUIRED") return Y("has-login-form"), J("Enter your email and password again, then verify your passkey.", !0);
	if (e.name === "InvalidStateError" || e.code === "ERROR_AUTHENTICATOR_PREVIOUSLY_REGISTERED" || /previously registered|already registered/i.test(e.message || "")) {
		G = !1, J("A passkey for this account is already saved in the selected authenticator. You can continue, or choose another device to add a different passkey.");
		return;
	}
	let t = e.name === "NotAllowedError" || e.code === "ERROR_CEREMONY_ABORTED" || e.code === "ERROR_PASSTHROUGH_SEE_CAUSE" && e.cause?.name === "NotAllowedError";
	t && K.authenticator && K.enrolled ? (await Xo(), J("")) : J(t ? "Passkey verification was cancelled or timed out. Try again or use your recovery code." : e.message || "Unable to verify. Please try again.", !0);
}
async function Z(e) {
	if (U) return;
	U = !0;
	let t = [...document.querySelectorAll("#device-passkey-panel button,#factor-chooser button,#authenticator-panel button,#passkey-panel button,#security-panel button,#recovery-codes-panel button")], n = t.map((e) => e.disabled);
	t.forEach((e) => e.disabled = !0);
	try {
		await e();
	} catch (e) {
		await Qo(e);
	} finally {
		U = !1, t.forEach((e, t) => e.disabled = n[t]), B("codes-continue").disabled = !B("codes-saved").checked;
	}
}
async function $o() {
	let e = await $("/credentials");
	Y("security-panel");
	let t = e.credentials.length <= 1 && !e.authenticator;
	B("passkey-list").replaceChildren(...e.credentials.map((e) => {
		let n = document.createElement("li"), r = document.createElement("span"), i = document.createElement("small"), a = document.createElement("button");
		return r.textContent = e.name, i.textContent = "Added " + new Date(e.created).toLocaleDateString() + (e.lastUsed ? " · Last used " + new Date(e.lastUsed).toLocaleDateString() : " · Not used yet"), a.type = "button", a.textContent = "Remove", a.className = "login-link", a.disabled = t, a.onclick = () => {
			window.confirm("Remove this passkey? Other signed-in devices will need to verify again.") && Z(async () => {
				await $("/credentials/remove", { id: e.id }), await $o(), J("Passkey removed.");
			});
		}, n.append(r, i, a), n;
	})), B("recovery-count").textContent = e.recoveryCodesRemaining + " recovery codes remaining.";
	let n = document.createElement("button");
	n.type = "button", n.className = "login-link", n.textContent = e.authenticator ? "Reset Microsoft Authenticator" : "Set up Microsoft Authenticator", n.onclick = () => Z(async () => {
		(!e.authenticator || window.confirm("Reset Microsoft Authenticator? The current app entry will stop working until you verify a new code.")) && (K = {
			...K,
			authenticator: !1
		}, await Xo());
	}), document.getElementById("manage-authenticator")?.remove(), n.id = "manage-authenticator", B("recovery-count").before(n);
}
function es() {
	G = q() !== null && !Ko(K.credentialIds || []);
}
async function ts() {
	Wo = [], B("recovery-codes").textContent = "", qo ? (await $o(), J("")) : !K.authenticator && K.enrolled ? (K = {
		...K,
		enrollTotp: !0
	}, X(K), B("passkey-description").textContent = "Set up Microsoft Authenticator to finish securing your account.") : K.enrolled ? G ? (G = !1, Y("device-passkey-panel"), J("")) : Q() : (K = {
		...K,
		requirePasskey: !0
	}, X(K), J("Add a passkey to finish securing your account."));
}
async function ns(e, t = !1) {
	let n = await $("/register/options", {});
	t && (n.options.authenticatorSelection = {
		...n.options.authenticatorSelection,
		authenticatorAttachment: "cross-platform"
	}, n.options.hints = ["hybrid", "security-key"]);
	let r = await jo({ optionsJSON: n.options }), i = await $("/register/verify", {
		requestId: n.requestId,
		response: r,
		name: e
	});
	Go(i.credentialId), K = {
		...K,
		enrolled: !0,
		requirePasskey: !1,
		credentialIds: [.../* @__PURE__ */ new Set([...K.credentialIds || [], i.credentialId])]
	}, G = !1, i.recoveryCodes ? Zo(i.recoveryCodes) : qo || B("security-panel") && !B("security-panel").hidden ? (await $o(), J("Passkey added.")) : Q();
}
function rs() {
	let e = new URLSearchParams(location.search).get("next") || "/home";
	return /^\/(?:home|profile|admin|hr|qa|QA|has-(?:pbb(?:-[a-z-]+)?|form|report(?:-dashboard)?|checklist)|attendance-request|approval-workflow)(?:\.html)?(?:\?[^#]*)?$/.test(e) ? e : "/home";
}
function Q() {
	for (let e of ["localStorage", "sessionStorage"]) try {
		window[e].setItem("mufc_login_origin", "has");
		for (let t of [
			"mufc_allow_app_entry",
			"mufc_auth_session_started_at",
			"mufc_auth_last_activity_at"
		]) window[e].setItem(t, String(Date.now()));
	} catch {}
	location.replace(rs());
}
async function $(e, t) {
	let n = await fetch("/auth-api" + e, {
		method: t === void 0 ? "GET" : "POST",
		headers: {
			Authorization: "Bearer " + await H.getIdToken(),
			...t === void 0 ? {} : { "Content-Type": "application/json" }
		},
		...t === void 0 ? {} : { body: JSON.stringify(t) }
	}), r = await n.json();
	if (!n.ok) throw Object.assign(Error(r.error || "Authentication failed. Please try again."), { code: r.code });
	return r;
}
async function is(e) {
	H = e;
	try {
		let e = await $("/status");
		if (B("verify-email").hidden = !0, e.verified && !qo) return Q();
		if (e.needsReauthentication) {
			Y("has-login-form"), J("Enter your email and password again to continue.");
			return;
		}
		e.verified ? (await $o(), J("")) : e.recovery ? X(e) : Yo(e);
	} catch (e) {
		throw B("verify-email").hidden = e.code !== "EMAIL_VERIFICATION_REQUIRED", e;
	}
}
B("factor-chooser-back").onclick = () => {
	Y("has-login-form"), J("");
}, B("authenticator-back").onclick = () => Yo(K), B("factor-back").onclick = () => Yo(K), B("authenticator-form").onsubmit = (e) => {
	e.preventDefault(), Z(async () => {
		let e = B("authenticator-form").dataset.mode, t = B("authenticator-code").value.trim();
		if (await $(e === "confirm" ? "/totp/confirm" : "/totp/verify", { code: t }), B("authenticator-code").value = "", K = {
			...K,
			authenticator: !0
		}, !K.enrolled) {
			if (K = {
				...K,
				requirePasskey: !0,
				recovery: !1
			}, X(K), J("Add a passkey to finish securing your account."), R()) try {
				await ns(B("device-passkey-name").value.trim() || "This phone");
			} catch {
				X(K), J("Add a passkey to finish securing your account.", !0);
			}
			return;
		}
		let n = !Ko(K.credentialIds || []);
		if (e === "verify" && n) {
			if (G = !1, R()) try {
				await ns(B("device-passkey-name").value.trim() || "This phone");
			} catch {
				Q();
			}
			else Q();
		} else es(), await ts();
	});
}, B("passkey-action").onclick = () => Z(async () => {
	if (J(W ? "Follow your device instructions to create a passkey…" : "Confirm on your device…"), W) return ns(B("passkey-name").value.trim());
	let e = await $("/authenticate/options", {}), t = await Io({ optionsJSON: e.options });
	await $("/authenticate/verify", {
		requestId: e.requestId,
		response: t
	}), t?.id && Go(t.id), K.enrollTotp || !K.authenticator ? (K = {
		...K,
		enrollTotp: !1
	}, await Xo({ verifiedPasskey: !0 })) : (t?.id && q() && !q().includes(t.id) && (G = !0), await ts());
}), B("use-recovery").onclick = () => {
	B("recovery-form").hidden = !B("recovery-form").hidden;
}, B("recovery-form").onsubmit = (e) => {
	e.preventDefault(), Z(async () => {
		await $("/recovery", { code: B("recovery-code").value.trim() }), B("recovery-code").value = "", X({
			enrolled: !0,
			recovery: !0
		});
	});
}, B("codes-saved").onchange = () => {
	B("codes-continue").disabled = !B("codes-saved").checked;
}, B("codes-continue").onclick = () => {
	B("codes-saved").checked && Z(ts);
}, B("download-codes").onclick = () => {
	let e = new Blob(["HAS-STATION recovery codes\nAccount: " + H.email + "\nEach code works once after email/password sign-in.\n\n" + Wo.join("\n")], { type: "text/plain" }), t = URL.createObjectURL(e), n = document.createElement("a");
	n.href = t, n.download = "HAS-STATION-recovery-codes.txt", n.click(), setTimeout(() => URL.revokeObjectURL(t), 1e3);
}, B("add-other-passkey").onclick = () => Z(async () => {
	J("On this computer, choose another device in the system prompt. Scan the computer QR code with your phone, keep Bluetooth on, and save the passkey on your phone."), await ns(B("backup-name").value.trim() || "Phone or other device", !0);
}), B("authenticator-lost").onclick = () => {
	K.enrolled ? (K = {
		...K,
		enrollTotp: !0,
		replaceTotp: !0
	}, X(K), B("passkey-description").textContent = "Verify your saved passkey first, then scan a new Authenticator setup QR code. If no passkey is accessible, use a recovery code below or contact your administrator.") : (X({
		...K,
		enrolled: !0
	}), B("passkey-action").hidden = !0, B("recovery-form").hidden = !1, J("Use a saved recovery code to enroll a replacement passkey, then open security settings to rebind Authenticator. Without a recovery code, contact your administrator for identity verification."));
}, B("add-passkey").onclick = () => Z(() => ns(B("backup-name").value.trim())), B("save-device-passkey").onclick = () => Z(() => ns(B("device-passkey-name").value.trim())), B("skip-device-passkey").onclick = () => {
	G = !1, Q();
}, B("rotate-codes").onclick = () => {
	window.confirm("Replace all previous recovery codes? Save the new codes before leaving this page.") && Z(async () => Zo((await $("/recovery/rotate", {})).recoveryCodes));
}, B("security-continue").onclick = Q, B("switch-account").onclick = () => Z(async () => {
	await $("/logout", {}), await Pi(V), H = null, Y("has-login-form"), Wo = [], B("recovery-codes").textContent = "", J("");
}), Ho.onclick = () => {
	let e = zo.type === "password";
	zo.type = e ? "text" : "password", Ho.textContent = e ? "Hide" : "Show", Ho.setAttribute("aria-pressed", String(e)), Ho.setAttribute("aria-label", e ? "Hide password" : "Show password");
}, Lo.onsubmit = async (e) => {
	if (e.preventDefault(), !U && V) {
		U = Uo = !0, Bo.disabled = !0, J("Checking sign-in…");
		try {
			await is((await Oi(V, Ro.value.trim(), zo.value)).user);
		} catch (e) {
			J(e.code === "auth/too-many-requests" ? "Too many attempts. Please wait and try again." : e.code?.startsWith("auth/") ? "Unable to sign in. Check your email and password." : e.message, !0);
		} finally {
			zo.value = "", U = Uo = !1, Bo.disabled = !1;
		}
	}
}, B("verify-email").onclick = async () => {
	try {
		await ki(H), J("Verification email sent. Check your inbox, then sign in again.");
	} catch {
		J("Unable to send verification email. Please try again later.", !0);
	}
}, B("reset-password").onclick = async () => {
	if (!Ro.value.trim() || !Ro.reportValidity()) Ro.focus();
	else try {
		await Di(V, Ro.value.trim()), J("If this account exists, a password reset email has been sent.");
	} catch {
		J("Unable to send password reset email. Please try again later.", !0);
	}
};
try {
	let e = await fetch("/__/firebase/init.json");
	if (!e.ok) throw Error("Configuration unavailable");
	V = xo(Gt(await e.json())), await Ai(V, Hi), Bo.disabled = !1, J(""), Ni(V, (e) => {
		e && !Uo ? is(e).catch((e) => J(e.message, !0)) : e || (H = null, Y("has-login-form"), B("verify-email").hidden = !0, Bo.disabled = !1);
	});
} catch {
	J("Unable to connect. Please reload and try again.", !0);
}
