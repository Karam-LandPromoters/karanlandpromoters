// Land Sub Station page logic
// Renders 8 substation cards. Clicking one opens the password modal.
// Correct password -> saves that project's details and goes to the
// details page. Wrong password -> shows an error message.

document.addEventListener('DOMContentLoaded', () => {
  const grid = document.getElementById('substation-projects');
  const modal = document.getElementById('substation-access-modal');
  const form = document.getElementById('substation-access-form');
  const passwordInput = document.getElementById('substation-password');
  const errorBox = document.getElementById('substation-access-error');

  if (!grid || !modal || !form) return;

  // The 8 substations — slugs must match what you used in the database
  const substations = [
    { slug: 'substation-01', name: 'MURUKERI' },
    { slug: 'substation-02', name: 'MOSUR' },
    { slug: 'substation-03', name: 'VALARPURAM' },
    { slug: 'substation-04', name: 'KANCHANOOR' },
    { slug: 'substation-05', name: 'OTTAPIDARAM' },
    { slug: 'substation-06', name: 'THANIGAIPOLUR' },
    { slug: 'substation-07', name: 'KALAVAI' },
    { slug: 'substation-08', name: 'EACHOOR' },
    { slug: 'substation-09', name: 'EPPODHUMVENDRAN' },
    { slug: 'substation-10', name: 'POONIMANGADU' },
    { slug: 'substation-11', name: 'THIRUPANAMUR' },
  ];

  let activeSlug = null;

  function renderCards() {
    grid.innerHTML = '';
    substations.forEach((s) => {
      const card = document.createElement('article');
      card.className = 'substation-project-card';
      card.dataset.slug = s.slug;
      card.innerHTML = `
        <div class="substation-project-lock" aria-hidden="true">🔒</div>
        <h3>${s.name}</h3>
        <p class="substation-project-status">Password protected</p>
        <button type="button" class="btn btn-gold substation-unlock-btn">Unlock</button>
      `;
      card.querySelector('.substation-unlock-btn').addEventListener('click', () => openModal(s.slug));
      grid.appendChild(card);
    });
  }

  function openModal(slug) {
    activeSlug = slug;
    passwordInput.value = '';
    errorBox.hidden = true;
    errorBox.textContent = '';
    modal.showModal();
    passwordInput.focus();
  }

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!activeSlug) return;

    const enteredPassword = passwordInput.value.trim();
    if (!enteredPassword) return;

    const submitBtn = form.querySelector('button[type="submit"]');
    submitBtn.disabled = true;
    submitBtn.textContent = 'Checking...';

    const { data, error } = await supabaseClient.rpc('verify_substation_password', {
      p_slug: activeSlug,
      p_password: enteredPassword,
    });

    submitBtn.disabled = false;
    submitBtn.textContent = 'UNLOCK THIS SUBSTATION';

    if (error || !data || data.length === 0) {
      errorBox.textContent = 'Incorrect password. Please try again.';
      errorBox.hidden = false;
      return;
    }

    // Correct password — save the unlocked details for this slug (valid
    // only for this browser tab), then go to the details page.
    const result = data[0];
    sessionStorage.setItem(`substation_unlock_${activeSlug}`, JSON.stringify(result));
    window.location.href = `substation-detail.html?slug=${encodeURIComponent(activeSlug)}`;
  });

  modal.addEventListener('close', () => {
    activeSlug = null;
  });

  renderCards();
});
