// Three-step static checkout controller (lazy-loaded on /checkout/*).
import { $, $$, toast } from "./dom.js";
import { STORAGE_KEYS, loadSession, saveSession } from "./storage.js";
import { isValidEmail, isValidPhone } from "./shop-state.js";

export function initCheckout() {
  const form = $("[data-checkout-step]");
  if (!form) return;

  const step = form.dataset.checkoutStep;
  const data = loadSession(STORAGE_KEYS.checkout, {});
  const saved = data[step] || {};
  const goNext = () => {
    location.href = form.dataset.next + location.hash;
  };

  for (const field of form.elements) {
    if (!field.name || saved[field.name] == null) continue;
    if (field.type === "radio" || field.type === "checkbox") {
      field.checked = [].concat(saved[field.name]).includes(field.value);
    } else {
      field.value = saved[field.name];
    }
  }

  if (step === "signin") {
    const input = $("[data-signin-input]", form);
    const label = $("[data-signin-label]", form);
    const toggleBtn = $("[data-signin-switch]", form);
    const draft = { email: saved.email || "", phone: saved.phone || "" };
    let useEmail = !!saved.email && !saved.phone;

    const applyMode = () => {
      Object.assign(
        input,
        useEmail
          ? { type: "email", name: "email", placeholder: "Ваш email", autocomplete: "email", inputMode: "email" }
          : { type: "tel", name: "phone", placeholder: "+7 123 456 78 90", autocomplete: "tel", inputMode: "tel" }
      );
      label.textContent = useEmail ? "Email" : "Телефон";
      toggleBtn.textContent = useEmail ? "Вход по телефону" : "Вход по Email";
      input.value = draft[useEmail ? "email" : "phone"];
    };

    applyMode();
    input.addEventListener("input", () => {
      draft[useEmail ? "email" : "phone"] = input.value;
    });
    toggleBtn.addEventListener("click", () => {
      useEmail = !useEmail;
      applyMode();
      input.focus();
    });

    form.addEventListener("submit", (e) => {
      e.preventDefault();
      const value = input.value.trim();
      const valid = useEmail ? isValidEmail(value) : isValidPhone(value);
      if (!valid) {
        toast(useEmail ? "Проверьте email" : "Введите номер телефона, 10 цифр после +7");
        input.focus();
        return;
      }
      saveSession(STORAGE_KEYS.checkout, { ...data, signin: useEmail ? { email: value } : { phone: value } });
      goNext();
    });
    return;
  }

  if (step === "details") {
    const giftCells = $$("[data-gift-label]", form);
    const signin = data.signin || {};
    const updateLabels = (asGift) => {
      for (const cell of giftCells) {
        $(".fcell__label", cell).textContent = asGift ? cell.dataset.giftLabel : cell.dataset.selfLabel;
        $("input", cell).placeholder = asGift ? cell.dataset.giftHint : cell.dataset.selfHint;
      }
    };

    if (location.hash === "#gift" && !saved.for) {
      const giftRadio = $('[data-for][value="gift"]', form);
      if (giftRadio) giftRadio.checked = true;
    }
    const isGift = () => $("[data-for]:checked", form)?.value === "gift";
    if (!form.elements.email.value && signin.email) form.elements.email.value = signin.email;
    if (!form.elements.phone.value && signin.phone && !isGift()) form.elements.phone.value = signin.phone;
    updateLabels(isGift());

    form.addEventListener("change", (e) => {
      if (!e.target.matches("[data-for]")) return;
      const asGift = e.target.value === "gift";
      updateLabels(asGift);
      const phoneField = form.elements.phone;
      if (asGift && signin.phone && phoneField.value === signin.phone) phoneField.value = "";
      if (!asGift && signin.phone && !phoneField.value) phoneField.value = signin.phone;
    });
  }

  form.addEventListener("submit", (e) => {
    e.preventDefault();
    if (!form.reportValidity()) return;
    const values = {};
    for (const [key, val] of new FormData(form)) {
      values[key] = key in values ? [].concat(values[key], val) : val;
    }
    saveSession(STORAGE_KEYS.checkout, { ...data, [step]: values });
    if (form.dataset.next) goNext();
    else toast("Оформление заказа заработает вместе с магазином");
  });
}
