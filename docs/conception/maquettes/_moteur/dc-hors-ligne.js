/* Moteur hors ligne des maquettes Finance (.dc.html) — interprète le gabarit <x-dc> :
   trous {{chemin}}, <sc-for>, <sc-if>, événements onXxx, avec React 18. Aucun accès réseau. */
(function () {
  'use strict';
  var h = React.createElement;
  var EV = {}; ['Click','DoubleClick','ContextMenu','Change','Input','KeyDown','KeyUp','MouseMove','MouseLeave','MouseEnter','MouseDown','MouseUp','Wheel','DragStart','DragOver','Drop','DragEnd','DragEnter','DragLeave','Focus','Blur','Submit','Scroll'].forEach(function (n) { EV['on' + n.toLowerCase()] = 'on' + n; });
  var ATTR = { 'class': 'className', 'for': 'htmlFor', 'readonly': 'readOnly', 'inputmode': 'inputMode', 'tabindex': 'tabIndex', 'colspan': 'colSpan', 'rowspan': 'rowSpan', 'maxlength': 'maxLength', 'autocomplete': 'autoComplete', 'autofocus': 'autoFocus', 'contenteditable': 'contentEditable', 'spellcheck': 'spellCheck', 'viewbox': 'viewBox', 'preserveaspectratio': 'preserveAspectRatio' };
  var camel = function (s) { return s.replace(/-([a-z])/g, function (_, c) { return c.toUpperCase(); }); };
  function lookup(path, scope) {
    path = path.trim();
    if (path === 'true') return true; if (path === 'false') return false; if (path === 'null') return null;
    if (/^-?\d+(\.\d+)?$/.test(path)) return Number(path);
    if (/^(['"]).*\1$/.test(path)) return path.slice(1, -1);
    var parts = path.split('.'), v = scope;
    for (var i = 0; i < parts.length; i++) { if (v == null) return undefined; v = v[parts[i]]; }
    return v;
  }
  var WHOLE = /^\s*\{\{([^}]+)\}\}\s*$/, HOLE = /\{\{([^}]+)\}\}/g;
  function interp(str, scope) { return str.replace(HOLE, function (_, p) { var v = lookup(p, scope); return v == null ? '' : String(v); }); }
  function attrVal(str, scope) { var m = WHOLE.exec(str); return m ? lookup(m[1], scope) : interp(str, scope); }
  function styleObj(s) {
    var o = {}; s.split(';').forEach(function (d) { var i = d.indexOf(':'); if (i < 0) return; var k = d.slice(0, i).trim(), v = d.slice(i + 1).trim(); if (!k) return; o[k.indexOf('--') === 0 ? k : camel(k)] = v; }); return o;
  }
  var key = 0;
  function renderNodes(nodes, scope) { var out = []; for (var i = 0; i < nodes.length; i++) { var r = renderNode(nodes[i], scope); if (Array.isArray(r)) out.push.apply(out, r); else if (r != null) out.push(r); } return out; }
  function renderNode(n, scope) {
    if (n.nodeType === 3) { var t = n.nodeValue; return t.indexOf('{{') >= 0 ? interp(t, scope) : t; }
    if (n.nodeType !== 1) return null;
    var tag = n.tagName.toLowerCase();
    if (tag === 'helmet' || tag === 'script') return null;
    if (tag === 'template' && n.getAttribute('data-sc')) tag = 'sc-' + n.getAttribute('data-sc');
    var kidsOf = function (el) { return el.content ? el.content.childNodes : el.childNodes; };
    if (tag === 'sc-if') { var c = attrVal(n.getAttribute('value') || '', scope); return c ? h(React.Fragment, { key: 'k' + (key++) }, renderNodes(kidsOf(n), scope)) : null; }
    if (tag === 'sc-for') {
      var list = attrVal(n.getAttribute('list') || '', scope) || [], as = n.getAttribute('as') || 'item';
      return h(React.Fragment, { key: 'k' + (key++) }, (Array.isArray(list) ? list : []).map(function (it, idx) { var s = Object.create(scope); s[as] = it; s.$index = idx; return h(React.Fragment, { key: idx }, renderNodes(kidsOf(n), s)); }));
    }
    var props = { key: 'k' + (key++) }, isSvg = n.namespaceURI === 'http://www.w3.org/2000/svg';
    for (var a = 0; a < n.attributes.length; a++) {
      var at = n.attributes[a], name = at.name, val = at.value;
      if (name.indexOf('hint-') === 0 || name === 'data-sc') continue;
      if (EV[name.toLowerCase()]) { var f = attrVal(val, scope); if (typeof f === 'function') props[EV[name.toLowerCase()]] = f; continue; }
      var v = attrVal(val, scope);
      if (name === 'style') { props.style = styleObj(String(v == null ? '' : v)); continue; }
      var rn = ATTR[name.toLowerCase()] || name;
      if (isSvg && rn.indexOf('-') > 0 && rn.indexOf('aria-') !== 0 && rn.indexOf('data-') !== 0) rn = camel(rn);
      if (rn === 'checked') { props.checked = v === true || v === 'true'; continue; }
      if (rn === 'readOnly') { props.readOnly = v === true || v === 'true'; continue; }
      if (rn === 'draggable') { props.draggable = v === true || v === 'true'; continue; }
      if (rn === 'value' && (tag === 'input' || tag === 'select' || tag === 'textarea')) { props.value = v == null ? '' : v; continue; }
      props[rn] = v;
    }
    if ((tag === 'input' || tag === 'select' || tag === 'textarea') && 'value' in props && !props.onChange) props.onChange = function () {};
    if (tag === 'input' && 'checked' in props && !props.onChange) props.onChange = function () {};
    var kids = renderNodes(n.childNodes, scope);
    if (tag === 'input' || tag === 'img' || tag === 'br' || tag === 'hr') return h(tag, props);
    if (tag === 'select') kids = kids.filter(function (k) { return typeof k !== 'string' || k.trim(); });
    return h(tag, props, kids.length ? kids : undefined);
  }
  window.DCLogic = class DCLogic extends React.Component {
    constructor(p) { super(p); this.state = {}; }
    render() { key = 0; var vals = this.renderVals ? this.renderVals() : {}; return h(React.Fragment, null, renderNodes(DCLogic._tpl.childNodes, vals)); }
  };
  function boot() {
    var xdc = document.querySelector('x-dc'); if (!xdc) return;
    var helmet = xdc.querySelector('helmet');
    if (helmet) Array.prototype.slice.call(helmet.children).forEach(function (el) {
      if (el.tagName === 'LINK' && /fonts\.googleapis/.test(el.getAttribute('href') || '')) return; // hors ligne : police locale
      document.head.appendChild(el.cloneNode(true));
    });
    var tpl = document.createElement('div'); Array.prototype.slice.call(xdc.childNodes).forEach(function (c) { if (!(c.tagName && c.tagName.toLowerCase() === 'helmet')) tpl.appendChild(c); });
    window.DCLogic._tpl = tpl;
    var sc = document.querySelector('script[type="text/x-dc"]');
    var Comp = new Function('DCLogic', 'React', sc.textContent + '\n;return Component;')(window.DCLogic, React);
    var mount = document.createElement('div'); mount.id = 'dc-root'; xdc.parentNode.replaceChild(mount, xdc);
    ReactDOM.createRoot(mount).render(h(Comp, {}));
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();
