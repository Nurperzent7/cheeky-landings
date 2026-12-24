/* Cheeky Form: the cart's payment form for every landing: Stripe wallet buttons (Apple Pay, Google Pay, Link) and the card fields.
   A published file can never be changed (the server refuses it, browsers cache it forever): copy it to the next version, edit the copy,
   and change PAY_SRC in the landings. A failed check on test uses the version up too. Do not add layout.overflow:"never": it leaves the whole wallet block empty (12-12 and 12-21). */
(function(){
  "use strict";
  const $ = id => document.getElementById(id);
  const code = e => String((e && (e.decline_code || e.code || e.type)) || "unknown").replace(/[^A-Za-z0-9_.-]/g,"_").slice(0,40);
  const canApplePay = () => { try{ return !!(window.ApplePaySession && window.ApplePaySession.canMakePayments()); }catch(e){ return false; } };

  function loadStripe(){
    return new Promise((ok,no)=>{
      if(window.Stripe) return ok();
      const s = document.createElement("script"); s.src = "https://js.stripe.com/v3/"; s.async = true; s.onload = ok;
      s.onerror = ()=>{ s.remove(); no(new Error("Stripe.js did not load")); };
      document.head.appendChild(s);
    });
  }

  /* h (from the landing): publishableKey, appearance, generic (error text), totalCents(), email(), ready() = may pay now (email and consent; shows its own error),
     order() = server answer, handlePay(answer) = any answer but "pay", successUrl(ref), setError(on, text), noWallet(on), beacon(event) */
  async function create(h){
    await loadStripe();
    const stripe = window.Stripe(h.publishableKey);
    let shown = h.totalCents(), mounted = false, card = null, cardEmail = null, wallet = "";
    const elements = stripe.elements({
      locale:"en", mode:"payment", amount:shown, currency:"usd", setupFutureUsage:"off_session", paymentMethodTypes:["card","link"], appearance:h.appearance
    });
    const express = elements.create("expressCheckout", {
      buttonHeight:48, layout:{ maxColumns:1, maxRows:3 },
      paymentMethods:{ applePay:"always", googlePay:"always", link:"auto", amazonPay:"never", paypal:"never", klarna:"never" }
    });
    const cardOpts = {
      layout:"tabs", wallets:{ applePay:"never", googlePay:"never", link:"never" },
      terms:{ card:"never" },  /* the Club terms and the consent are in the cart window */
      fields:{ billingDetails:{ address:{ country:"never" } } }
    };
    const failed = (label, text)=>{ h.beacon({e:"payment_error", l:label}); h.setError(true, text || h.generic); };
    const sync = ()=>{ const a = h.totalCents(); if(shown !== a){ elements.update({amount:a}); shown = a; } };

    /* An iPhone must see the button: look at the block itself, because a wrong option makes Stripe draw nothing and send no event at all.
       Counted only while the payment step is open: 4 seconds after Stripe is ready, 15 without any answer from it (slow phones). */
    let answered = false;
    const missing = why => { clearInterval(timer); h.beacon({e:"applepay_missing", l:why}); };
    let timer = 0, open = 0;
    function watchApplePay(){
      if(!canApplePay()) return;
      timer = setInterval(()=>{
        const box = $("c3Express"), slot = box && box.parentElement;
        if(!slot || !slot.offsetParent) return;
        if(answered && box.offsetHeight >= 40) return clearInterval(timer);
        if(++open >= (answered ? 4 : 15)) missing(answered ? "empty" : "no_answer");
      }, 1000);
    }

    express.on("ready", ev=>{
      const m = ev.availablePaymentMethods; answered = true; open = 0;
      h.noWallet(!m);
      h.beacon({e:"wallets_shown", l:[["applePay","apple"],["googlePay","google"],["link","link"]].filter(w=>m && m[w[0]]).map(w=>w[1]).join(".") || "none"});
      if(canApplePay() && !(m && m.applePay)) missing("not_offered");
    });
    express.on("loaderror", ev=>{
      console.error("[cart] wallet buttons", ev && ev.error);
      h.noWallet(true); h.beacon({e:"payment_error", l:"wallets_loaderror"});
      if(canApplePay()) missing("loaderror");
    });
    express.on("click", ev=>{
      if(!h.ready()) return;  /* no resolve = the wallet sheet does not open */
      wallet = code({code:ev.expressPaymentType}); h.beacon({e:"payment_started", l:wallet});
      h.setError(false); ev.resolve();
    });
    express.on("cancel", ()=>h.beacon({e:"wallet_closed", l:wallet || "unknown"}));
    express.on("confirm", async ev=>{
      if(!await charge()) ev.paymentFailed({reason:"fail"});
    });

    /* The fields are checked first: an empty or wrong card creates nothing on the server. True = paid, the page is leaving. */
    async function charge(){
      try{
        sync();
        const s = await elements.submit(); if(s.error){ failed(code(s.error), s.error.message); return false; }
        const r = await h.order();
        if(r.state !== "pay"){ if(r.state !== "paid" && r.state !== "open-app") h.beacon({e:"payment_error", l:code({code:"server_"+r.state})}); h.handlePay(r); return false; }
        const {error} = await stripe.confirmPayment({
          elements, clientSecret:r.clientSecret, redirect:"if_required",
          confirmParams:{ return_url:location.origin+h.successUrl(r.ref), payment_method_data:{ billing_details:{ address:{ country:"US" } } } }
        });
        if(error){ failed(code(error), error.type==="card_error" || error.type==="validation_error" ? error.message : ""); return false; }
        location.href = h.successUrl(r.ref);
        return true;
      }catch(err){ console.error("[cart] pay", err); failed("exception"); return false; }
    }

    return {
      sync,
      mount(){
        if(!mounted){ mounted = true; watchApplePay(); express.mount("#c3Express"); }
        /* the card form is (re)created with the buyer's email as Link's default: without it Link asks for an email inside the form and blocks Pay */
        const em = h.email();
        if(card && cardEmail === em) return;
        if(card) card.destroy();
        card = elements.create("payment", Object.assign({}, cardOpts, em ? {defaultValues:{billingDetails:{email:em}}} : {}));
        card.mount("#c3Card"); cardEmail = em;
      },
      payByCard:charge  /* the landing records payment_started itself, before it waits for this form */
    };
  }
  window.CheekyPay = {create};
})();
