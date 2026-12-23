/* ============================================================================
   Cheeky Form: Stripe payment buttons (Apple Pay, Google Pay, Link) + card form.
   One file for all landings. DO NOT edit it while changing landing texts or design.
   Any change here: save as cheeky-pay.v2.js, update the path in the landings,
   run  node tools/check-pay.mjs  and test Apple Pay on a real iPhone.
   ========================================================================== */
(function(){
  "use strict";
  var status = {version:"v1", state:"idle", methods:null, error:null};

  function report(hooks, name){ try{ hooks.beacon({e:name}); }catch(e){} }
  function appleReady(){ try{ return !!(window.ApplePaySession && window.ApplePaySession.canMakePayments()); }catch(e){ return false; } }

  function loadStripeJs(){
    return new Promise(function(ok, no){
      if(window.Stripe) return ok();
      var s = document.createElement("script");
      s.src = "https://js.stripe.com/v3/"; s.async = true;
      s.onload = function(){ ok(); };
      s.onerror = function(){ s.remove(); no(new Error("Stripe.js did not load")); };
      document.head.appendChild(s);
    });
  }

  /* the places the buttons and the card form go to; if an edit removed one of them, it is put back */
  function slot(id, cls, before){
    var el = document.getElementById(id);
    if(el) return el;
    console.error("[pay] #" + id + " is missing in the page, restored");
    var box = document.getElementById("c3PayBox");
    if(!box){
      box = document.createElement("div"); box.id = "c3PayBox"; box.className = "c3-paybox";
      var form = document.getElementById("c3Pay"); if(!form) throw new Error("#c3Pay is missing");
      form.insertBefore(box, form.firstChild);
    }
    el = document.createElement("div"); el.id = id; el.className = cls;
    var ref = before && document.getElementById(before);
    if(ref && ref.parentNode === box) box.insertBefore(el, ref); else box.appendChild(el);
    return el;
  }
  function noWallet(on){ var b = document.getElementById("c3PayBox"); if(b) b.classList.toggle("c3-nowallet", on); }

  /* hooks: loadCfg, totalCents, email, hasLead, backToEmail, canPay, order, handlePay, successUrl, setError, generic, accent, beacon */
  async function start(hooks){
    status.state = "loading"; status.error = null;
    var cfg = await hooks.loadCfg();
    if(!cfg || !cfg.publishableKey){ status.state = "no-config"; return null; }
    await loadStripeJs();

    var stripe = window.Stripe(cfg.publishableKey), amount = hooks.totalCents(), accent = hooks.accent;
    var elements = stripe.elements({
      locale:"en", mode:"payment", amount:amount, currency:"usd", setupFutureUsage:"off_session", paymentMethodTypes:["card","link"],
      appearance:{
        variables:{ colorPrimary:accent, colorText:"#262626", colorDanger:"#b42318", fontFamily:"system-ui, -apple-system, 'Segoe UI', sans-serif", borderRadius:"10px", spacingUnit:"4px" },
        rules:{ ".Input":{ border:"1px solid #d9cfd0", boxShadow:"0 1px 2px rgba(27,33,56,.04)" }, ".Input:focus":{ border:"1px solid "+accent, boxShadow:"0 0 0 1px "+accent } }
      }
    });
    var express = elements.create("expressCheckout", {
      buttonHeight:48, layout:{ maxColumns:1, maxRows:3 },
      paymentMethods:{ applePay:"always", googlePay:"always", link:"auto", amazonPay:"never", paypal:"never", klarna:"never" }
    });
    var cardOpts = {
      layout:"tabs", wallets:{ applePay:"never", googlePay:"never", link:"never" },
      terms:{ card:"never" },  /* the Club terms and the consent are in the cart window */
      fields:{ billingDetails:{ address:{ country:"never" } } }
    };
    var shown = amount, mounted = false, card = null, cardEmail = null;

    var p = {
      stripe:stripe, elements:elements, express:express,
      mount:function(){
        if(!mounted){ var box = slot("c3Express", "c3-express", "c3Or"); mounted = true; status.state = "mounted"; express.mount(box); }
        /* the card form is (re)created with the buyer's email as Link's default: without it Link asks for an email inside the form and blocks Pay */
        var em = hooks.email();
        if(card && cardEmail === em) return;
        if(card) card.destroy();
        card = elements.create("payment", Object.assign({}, cardOpts, em ? {defaultValues:{billingDetails:{email:em}}} : {}));
        card.mount(slot("c3Card", "c3-card")); cardEmail = em;
      },
      sync:function(){ var a = hooks.totalCents(); if(shown !== a){ elements.update({amount:a}); shown = a; } },
      confirm:async function(r){
        var res = await stripe.confirmPayment({
          elements:elements, clientSecret:r.clientSecret, redirect:"if_required",
          confirmParams:{ return_url:location.origin+hooks.successUrl(r.ref), payment_method_data:{ billing_details:{ address:{ country:"US" } } } }
        });
        var error = res.error;
        if(error){ hooks.setError(true, error.type==="card_error" || error.type==="validation_error" ? error.message : hooks.generic); return false; }
        location.href = hooks.successUrl(r.ref);
        return true;
      }
    };

    express.on("ready", function(ev){
      var m = ev.availablePaymentMethods || null;
      status.state = "ready"; status.methods = m;
      noWallet(!m);
      if(appleReady() && !(m && m.applePay)){ console.error("[pay] Apple Pay is missing on an Apple device"); report(hooks, "applepay_missing"); }
    });
    express.on("loaderror", function(ev){
      status.state = "error"; status.error = ev && ev.error ? String(ev.error.message || ev.error.type) : "loaderror";
      console.error("[pay] wallet buttons did not load:", status.error);
      noWallet(true); report(hooks, "wallet_error");
    });
    express.on("click", function(ev){
      if(!hooks.hasLead()){ hooks.backToEmail(); return; }
      if(!hooks.canPay()) return;  /* no resolve = the wallet sheet does not open */
      hooks.setError(false); ev.resolve();
    });
    express.on("confirm", async function(ev){
      try{
        p.sync();
        var s = await elements.submit(); if(s.error){ ev.paymentFailed({reason:"fail"}); hooks.setError(true, s.error.message || hooks.generic); return; }
        var r = await hooks.order();
        if(r.state !== "pay"){ ev.paymentFailed({reason:"fail"}); hooks.handlePay(r); return; }
        await p.confirm(r);
      }catch(err){ console.error("[pay] wallet", err); ev.paymentFailed({reason:"fail"}); hooks.setError(true, hooks.generic); }
    });
    return p;
  }

  window.CheekyPay = {start:start, status:status};
})();
