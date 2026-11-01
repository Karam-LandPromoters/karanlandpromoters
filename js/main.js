(function () {
  "use strict";

  var reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  /* Footer year */
  var yearEl = document.getElementById("year");
  if (yearEl) yearEl.textContent = new Date().getFullYear();

  /* Sticky header shadow on scroll */
  var header = document.querySelector(".site-header");
  if (header) {
    var onScroll = function () {
      header.classList.toggle("is-scrolled", window.scrollY > 8);
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
  }

  /* Mobile nav toggle */
  var navToggle = document.querySelector(".nav-toggle");
  var mainNav = document.querySelector(".main-nav");
  if (navToggle && mainNav) {
    var setNavOpen = function (isOpen) {
      mainNav.classList.toggle("is-open", isOpen);
      navToggle.setAttribute("aria-expanded", isOpen ? "true" : "false");
      navToggle.setAttribute("aria-label", isOpen ? "Close menu" : "Open menu");
    };
    navToggle.addEventListener("click", function () {
      setNavOpen(!mainNav.classList.contains("is-open"));
    });
    mainNav.querySelectorAll("a").forEach(function (link) {
      link.addEventListener("click", function () {
        setNavOpen(false);
      });
    });
    document.addEventListener("keydown", function (event) {
      if (event.key === "Escape" && mainNav.classList.contains("is-open")) {
        setNavOpen(false);
        navToggle.focus();
      }
    });
    document.addEventListener("click", function (event) {
      if (mainNav.classList.contains("is-open") &&
          !mainNav.contains(event.target) && !navToggle.contains(event.target)) {
        setNavOpen(false);
      }
    });
  }

  /* Home hero slideshow */
  var slides = document.querySelectorAll(".hero-slide");
  var dots = document.querySelectorAll(".hero-dots button");
  if (slides.length && dots.length) {
    var current = 0;
    var setSlide = function (index) {
      slides[current].classList.remove("active");
      dots[current].classList.remove("active");
      current = index;
      slides[current].classList.add("active");
      dots[current].classList.add("active");
    };
    dots.forEach(function (dot, i) {
      dot.addEventListener("click", function () { setSlide(i); });
    });
    if (!reduceMotion) {
      setInterval(function () {
        setSlide((current + 1) % slides.length);
      }, 5000);
    }
  }

  /* Scroll reveal for .reveal groups (one orchestrated entrance) */
  var revealGroups = document.querySelectorAll(".reveal");
  if (revealGroups.length) {
    if (reduceMotion || !("IntersectionObserver" in window)) {
      revealGroups.forEach(function (el) { el.classList.add("is-visible"); });
    } else {
      var io = new IntersectionObserver(
        function (entries) {
          entries.forEach(function (entry) {
            if (entry.isIntersecting) {
              entry.target.classList.add("is-visible");
              io.unobserve(entry.target);
            }
          });
        },
        { threshold: 0.2 }
      );
      revealGroups.forEach(function (el) { io.observe(el); });
    }
  }

  /* Projects filter */
  var filterButtons = document.querySelectorAll(".filter-btn");
  var projectCards = document.querySelectorAll(".project-card");
  if (filterButtons.length && projectCards.length) {
    filterButtons.forEach(function (btn) {
      btn.setAttribute("aria-pressed", btn.classList.contains("active") ? "true" : "false");
    });
    filterButtons.forEach(function (btn) {
      btn.addEventListener("click", function () {
        filterButtons.forEach(function (b) {
          b.classList.remove("active");
          b.setAttribute("aria-pressed", "false");
        });
        btn.classList.add("active");
        btn.setAttribute("aria-pressed", "true");
        var filter = btn.getAttribute("data-filter");
        projectCards.forEach(function (card) {
          var categories = (card.getAttribute("data-category") || "").split(/\s+/);
          var match = filter === "all" || categories.indexOf(filter) !== -1;
          card.classList.toggle("is-hidden", !match);
        });
      });
    });
  }

  /* Existing project records and their source-supported regional map searches */
  var projectRecords = {
    "arakkonam-solar-belt": {
      title: "Arakkonam Solar Belt",
      category: "Solar",
      image: "assets/images/solar-1.jpg",
      alt: "Solar panels at a ground-mount site",
      location: "Near Arakkonam",
      capacity: "25 MW",
      description: "25 MW ground-mount — land aggregation & evacuation planning near Arakkonam.",
      mapQuery: "Arakkonam, Tamil Nadu"
    },
    "vadamambakkam-solar-parcel": {
      title: "Vadamambakkam Solar Parcel",
      category: "Solar",
      image: "assets/images/solar-2.jpg",
      alt: "Solar installation at a distributed site",
      location: "Vadamambakkam",
      capacity: "5 MW",
      description: "5 MW distributed site with structured land parcels for local IPP.",
      mapQuery: "Vadamambakkam, Tamil Nadu"
    },
    "coastal-wind-corridor": {
      title: "Coastal Wind Corridor",
      category: "Wind",
      image: "assets/images/wind-3.jpg",
      alt: "Wind turbines in an open coastal landscape",
      location: "Coastal corridor",
      description: "Multi-turbine land block with access road & clearance support."
    },
    "highland-wind-ridge": {
      title: "Highland Wind Ridge",
      category: "Wind",
      image: "assets/images/wind-2.jpg",
      alt: "Wind turbine on a highland ridge",
      scale: "12 turbine slots",
      description: "Phase-wise land promotion for 12 turbine slots."
    },
    "green-haven-estates": {
      title: "Green Haven Estates",
      category: "Farmhouse",
      image: "assets/images/farm-1.jpg",
      alt: "Green landscaped farmhouse plots",
      description: "Gated farmhouse plots with clubhouse zone and landscaped entry."
    },
    "jayanagar-farm-villas": {
      title: "Jayanagar Farm Villas",
      category: "Farmhouse",
      image: "assets/images/farm-2.jpg",
      alt: "Farmhouse villas near Mangammapettai",
      location: "Near Mangammapettai corridor",
      description: "Premium weekend villa plots near Mangammapettai corridor.",
      mapQuery: "Mangammapettai, Tamil Nadu"
    }
  };

  /* Project details route: project.html?project=<existing-project-id> */
  var projectDetailPage = document.querySelector(".project-detail-page");
  if (projectDetailPage) {
    var projectId = new URLSearchParams(window.location.search).get("project");
    var projectRecord = projectId ? projectRecords[projectId] : null;
    var projectTitle = document.getElementById("projectTitle");
    var projectSummary = document.getElementById("projectSummary");

    if (projectRecord) {
      var projectPageTitle = projectRecord.title + " | Projects | Karam Land Promoters";
      var projectPageDescription = projectRecord.description;
      var projectCanonical = "https://karamlandpromoters.in/project.html?project=" + encodeURIComponent(projectId);
      document.title = projectPageTitle;
      var descriptionMeta = document.getElementById("pageDescription");
      var canonicalLink = document.getElementById("pageCanonical");
      var ogUrlMeta = document.getElementById("pageOgUrl");
      var ogTitleMeta = document.getElementById("pageOgTitle");
      var ogDescriptionMeta = document.getElementById("pageOgDescription");
      if (descriptionMeta) descriptionMeta.content = projectPageDescription;
      if (canonicalLink) canonicalLink.href = projectCanonical;
      if (ogUrlMeta) ogUrlMeta.content = projectCanonical;
      if (ogTitleMeta) ogTitleMeta.content = projectPageTitle;
      if (ogDescriptionMeta) ogDescriptionMeta.content = projectPageDescription;
      if (projectTitle) projectTitle.textContent = projectRecord.title;
      var typeEl = document.getElementById("projectType");
      if (typeEl) typeEl.textContent = projectRecord.category;
      if (projectSummary) projectSummary.textContent = projectRecord.description;

      var descriptionEl = document.getElementById("projectDescription");
      if (descriptionEl) descriptionEl.textContent = projectRecord.description;
      var imageEl = document.getElementById("projectImage");
      if (imageEl) {
        imageEl.src = projectRecord.image;
        imageEl.alt = projectRecord.alt;
      }

      var factsEl = document.getElementById("projectFacts");
      if (factsEl) {
        var facts = [];
        if (projectRecord.location) facts.push(["Location", projectRecord.location]);
        if (projectRecord.capacity) facts.push(["Capacity", projectRecord.capacity]);
        if (projectRecord.scale) facts.push(["Project scale", projectRecord.scale]);
        facts.forEach(function (fact) {
          var wrapper = document.createElement("div");
          var term = document.createElement("dt");
          var detail = document.createElement("dd");
          term.textContent = fact[0];
          detail.textContent = fact[1];
          wrapper.appendChild(term);
          wrapper.appendChild(detail);
          factsEl.appendChild(wrapper);
        });
      }

      var enquiryLink = document.getElementById("projectEnquiry");
      if (enquiryLink) enquiryLink.href = "contact.html?project=" + encodeURIComponent(projectId);

      var mapFrame = document.getElementById("projectLocationMap");
      var mapNote = document.getElementById("projectMapNote");
      var mapUnavailable = document.getElementById("projectMapUnavailable");
      if (projectRecord.mapQuery && mapFrame) {
        mapFrame.src = "https://www.google.com/maps?q=" + encodeURIComponent(projectRecord.mapQuery) + "&output=embed";
        mapFrame.hidden = false;
        if (mapNote) mapNote.textContent = "Regional map search based on the location in the project description; this is not an exact parcel pin.";
        if (mapUnavailable) mapUnavailable.hidden = true;
      } else {
        if (mapNote) mapNote.textContent = "No specific map location is included in the available project details.";
        if (mapUnavailable) mapUnavailable.hidden = false;
      }
    } else {
      if (projectTitle) projectTitle.textContent = "Project details unavailable";
      if (projectSummary) projectSummary.textContent = "Choose a project from the current Karam Land Promoters portfolio.";
      var missingMap = document.getElementById("projectMapUnavailable");
      if (missingMap) missingMap.hidden = false;
      var missingMapNote = document.getElementById("projectMapNote");
      if (missingMapNote) missingMapNote.textContent = "No project was selected.";
      var missingEnquiry = document.getElementById("projectEnquiry");
      if (missingEnquiry) missingEnquiry.hidden = true;
    }
  }

  /* Regional map selector for the three locations named in existing records */
  var projectAreaSelect = document.getElementById("project-area");
  var projectRegionMap = document.getElementById("project-region-map");
  var projectMapEmpty = document.getElementById("project-map-empty");
  if (projectAreaSelect && projectRegionMap && projectMapEmpty) {
    projectAreaSelect.addEventListener("change", function () {
      var selectedArea = projectAreaSelect.value;
      if (!selectedArea) {
        projectRegionMap.removeAttribute("src");
        projectRegionMap.hidden = true;
        projectMapEmpty.hidden = false;
        return;
      }
      projectRegionMap.src = "https://www.google.com/maps?q=" + encodeURIComponent(selectedArea) + "&output=embed";
      projectRegionMap.title = "Regional map search for " + selectedArea;
      projectRegionMap.hidden = false;
      projectMapEmpty.hidden = true;
    });
  }

  /* Contact form: pre-fill from a Careers "Apply" link (?role=...) */
  var interestSelect = document.getElementById("interest");
  var messageField = document.getElementById("message");
  if (interestSelect && messageField) {
    var params = new URLSearchParams(window.location.search);
    var roleParam = params.get("role");
    var roleTitles = {
      land: "Land Acquisition Executive",
      project: "Project Coordinator — Renewable Energy",
      sales: "Farmhouse Sales Consultant",
      site: "Site Supervisor"
    };
    if (roleParam && roleTitles[roleParam]) {
      interestSelect.value = "career";
      messageField.value = "Applying for: " + roleTitles[roleParam] + "\n\n";
      messageField.focus();
      var len = messageField.value.length;
      messageField.setSelectionRange(len, len);
    }

    var projectParam = params.get("project");
    var projectInquiries = {
      "arakkonam-solar-belt": { title: "Arakkonam Solar Belt", interest: "solar" },
      "vadamambakkam-solar-parcel": { title: "Vadamambakkam Solar Parcel", interest: "solar" },
      "coastal-wind-corridor": { title: "Coastal Wind Corridor", interest: "wind" },
      "highland-wind-ridge": { title: "Highland Wind Ridge", interest: "wind" },
      "green-haven-estates": { title: "Green Haven Estates", interest: "farmhouse" },
      "jayanagar-farm-villas": { title: "Jayanagar Farm Villas", interest: "farmhouse" }
    };
    if (projectParam && projectInquiries[projectParam]) {
      interestSelect.value = projectInquiries[projectParam].interest;
      messageField.value = "Project inquiry: " + projectInquiries[projectParam].title + "\n\n";
      messageField.focus();
      var projectMessageLength = messageField.value.length;
      messageField.setSelectionRange(projectMessageLength, projectMessageLength);
    }
  }

  /* Contact form: build a pre-filled email to info@karamlandpromoters.in */
  var contactForm = document.querySelector(".contact-form form");
  if (contactForm) {
    var CONTACT_EMAIL = "info@karamlandpromoters.in";
    var interestLabels = {
      land: "Land only (we provide the land)",
      solar: "Land + solar development",
      wind: "Land + wind development",
      farmhouse: "Land + farmhouse development",
      career: "Career / job application",
      other: "Other"
    };
    contactForm.addEventListener("submit", function (e) {
      e.preventDefault();
      var name = (document.getElementById("name") || {}).value || "";
      var phone = (document.getElementById("phone") || {}).value || "";
      var interestEl = document.getElementById("interest");
      var interest = interestEl ? (interestLabels[interestEl.value] || interestEl.value) : "";
      var message = (document.getElementById("message") || {}).value || "";
      var landArea = (document.getElementById("land-area") || {}).value || "Not specified";
      var preferredRegion = (document.getElementById("preferred-region") || {}).value || "Not specified";
      var projectTimeline = (document.getElementById("project-timeline") || {}).value || "Not specified";

      var subject = "Website inquiry — " + (name || "New lead") + " (" + interest + ")";
      var body =
        "Name: " + name + "\n" +
        "Phone: " + phone + "\n" +
        "Interested in: " + interest + "\n\n" +
        "Approximate land area (acres): " + landArea + "\n" +
        "Preferred location or region: " + preferredRegion + "\n" +
        "Expected timeframe: " + projectTimeline + "\n\n" +
        "Message:\n" + message;

      var mailtoUrl =
        "mailto:" + CONTACT_EMAIL +
        "?subject=" + encodeURIComponent(subject) +
        "&body=" + encodeURIComponent(body);

      window.location.href = mailtoUrl;

      var successMsg = contactForm.querySelector(".form-success");
      if (successMsg) {
        successMsg.hidden = false;
        successMsg.textContent = "Opening your email app to send this to us — if nothing opens, write to info@karamlandpromoters.in directly.";
        successMsg.setAttribute("role", "status");
      }
      contactForm.reset();
    });
  }
})();
