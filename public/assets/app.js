    (function () {
      "use strict";

      var clockApp = document.getElementById("clock-app");
      var arcadeApp = document.getElementById("arcade-app");
      var pageTitle = document.getElementById("page-title");
      var pageSubtitle = document.getElementById("page-subtitle");
      var headerStatus = document.getElementById("header-status");
      var codeStatus = document.getElementById("code-status");
      var colorModeSelect = document.getElementById("color-mode");
      var appearanceStatus = document.getElementById("appearance-status");
      var themeColorMeta = document.querySelector('meta[name="theme-color"]');
      var systemColorPreference = window.matchMedia("(prefers-color-scheme: light)");
      var arcadeUnlocked = false;
      var unlockAlarmTime = null;
      var clockTabs = document.querySelectorAll("[data-tab]");
      var clockViews = document.querySelectorAll("[data-view]");
      var liveClock = document.getElementById("live-clock");
      var liveDate = document.getElementById("live-date");
      var alarmInput = document.getElementById("alarm-time");
      var alarmEnabled = false;
      var alarmRinging = false;
      var alarmTriggeredKey = "";
      var alarmToggle = document.getElementById("alarm-toggle");
      var alarmStatus = document.getElementById("alarm-status");
      var alarmDismissRow = document.getElementById("alarm-dismiss-row");
      var timerMinutes = document.getElementById("timer-minutes");
      var timerSeconds = document.getElementById("timer-seconds");
      var timerDisplay = document.getElementById("timer-display");
      var timerStatus = document.getElementById("timer-status");
      var timerToggle = document.getElementById("timer-toggle");
      var timerRunning = false;
      var timerUnlockAttempt = null;
      var timerRemaining = 0;
      var timerDeadline = 0;
      var stopwatchRunning = false;
      var stopwatchElapsed = 0;
      var stopwatchStartedAt = 0;
      var stopwatchInterval = null;
      var timerInterval = null;
      var worldList = document.getElementById("world-list");
      var worldSearch = document.getElementById("world-clock-search");
      var worldStatus = document.getElementById("world-status");
      var worldForm = document.getElementById("world-clock-form");
      var worldTimeZones = typeof Intl.supportedValuesOf === "function"
        ? Intl.supportedValuesOf("timeZone").slice()
        : [];
      var worldCatalogAvailable = worldTimeZones.length > 0;
      var defaultWorldZones = [];
      var worldZoneLookup = Object.create(null);
      var worldZonesByCity = Object.create(null);
      var worldClocks = [];
      var worldZones = [];
      var worldStorageAvailable = true;
      var worldStorageMessage = "";
      var worldCatalogStatus = "";
      var lastWorldUpdateSecond = -1;

      function applyColorMode(mode) {
        document.documentElement.setAttribute("data-color-mode", mode);
        themeColorMeta.setAttribute("content", mode === "light" ||
          (mode === "system" && systemColorPreference.matches) ? "#E9E9E9" : "#161616");
      }

      var savedColorMode = "system";
      try {
        var storedColorMode = window.localStorage.getItem("oras.colorMode.v1");
        if (storedColorMode === "dark" || storedColorMode === "light" || storedColorMode === "system") {
          savedColorMode = storedColorMode;
        }
      } catch (error) {
        appearanceStatus.textContent = "This browser cannot save your color preference.";
        appearanceStatus.hidden = false;
      }
      colorModeSelect.value = savedColorMode;
      applyColorMode(savedColorMode);

      colorModeSelect.addEventListener("change", function () {
        var mode = colorModeSelect.value;
        if (mode !== "dark" && mode !== "light" && mode !== "system") return;
        applyColorMode(mode);
        appearanceStatus.hidden = true;
        try {
          window.localStorage.setItem("oras.colorMode.v1", mode);
        } catch (error) {
          appearanceStatus.textContent = "Your mode changed, but this browser cannot save it.";
          appearanceStatus.hidden = false;
        }
      });

      systemColorPreference.addEventListener("change", function () {
        if (colorModeSelect.value === "system") applyColorMode("system");
      });

      if (worldCatalogAvailable) {
        if (worldTimeZones.indexOf("UTC") === -1) worldTimeZones.push("UTC");
        worldTimeZones.sort();
        for (var zoneIndex = 0; zoneIndex < worldTimeZones.length; zoneIndex += 1) {
          var zoneId = worldTimeZones[zoneIndex];
          worldZoneLookup[zoneId.toLowerCase()] = zoneId;
          var city = zoneId.split("/").pop().replace(/_/g, " ");
          var cityKey = city.toLowerCase();
          if (!worldZonesByCity[cityKey]) worldZonesByCity[cityKey] = [];
          worldZonesByCity[cityKey].push(zoneId);
          var zoneOption = document.createElement("option");
          zoneOption.value = zoneId;
          zoneOption.label = city + " · " + zoneId;
          document.getElementById("world-time-zones").appendChild(zoneOption);
        }
      } else {
        worldCatalogStatus = "This browser cannot list all time zones. Update it to enable the complete catalog.";
        worldTimeZones = defaultWorldZones.concat(["UTC"]);
        for (var fallbackIndex = 0; fallbackIndex < worldTimeZones.length; fallbackIndex += 1) {
          worldZoneLookup[worldTimeZones[fallbackIndex].toLowerCase()] = worldTimeZones[fallbackIndex];
        }
        worldSearch.disabled = true;
        worldForm.querySelector("button[type='submit']").disabled = true;
      }

      function setWorldStatus(message, isError) {
        worldStatus.textContent = message;
        worldStatus.style.color = isError ? "var(--pink)" : "";
      }

      function getCityName(zone) {
        return zone === "UTC" ? "UTC" : zone.split("/").pop().replace(/_/g, " ");
      }

      function loadWorldZones() {
        var saved;
        try {
          saved = window.localStorage.getItem("timeMachine.worldClocks.v1");
        } catch (error) {
          worldStorageAvailable = false;
          worldStorageMessage = "Browser storage is blocked; clock changes will last only for this visit.";
          return defaultWorldZones.slice();
        }
        if (saved === null) return defaultWorldZones.slice();
        if (saved.length > 32768) {
          worldStorageMessage = "Saved clock settings were too large, so the defaults were restored.";
          return defaultWorldZones.slice();
        }

        var parsed;
        try {
          parsed = JSON.parse(saved);
        } catch (error) {
          if (!(error instanceof SyntaxError)) throw error;
          worldStorageMessage = "Saved clock settings were invalid, so the defaults were restored.";
          return defaultWorldZones.slice();
        }
        if (!Array.isArray(parsed) || parsed.length > 500) {
          worldStorageMessage = "Saved clock settings were invalid, so the defaults were restored.";
          return defaultWorldZones.slice();
        }

        var validated = [];
        for (var i = 0; i < parsed.length; i += 1) {
          if (typeof parsed[i] === "string" && worldZoneLookup[parsed[i].toLowerCase()]) {
            var canonical = worldZoneLookup[parsed[i].toLowerCase()];
            if (validated.indexOf(canonical) === -1) validated.push(canonical);
          }
        }
        if (validated.length !== parsed.length) {
          worldStorageMessage = "Unsupported or duplicate saved zones were removed from your clock list.";
        }
        return validated;
      }

      function saveWorldZones() {
        if (!worldStorageAvailable) return;
        try {
          window.localStorage.setItem("timeMachine.worldClocks.v1", JSON.stringify(worldZones));
        } catch (error) {
          worldStorageAvailable = false;
          worldStorageMessage = "Your clocks changed, but browser storage blocked saving them.";
        }
      }

      function createWorldClock(zone) {
        var row = document.createElement("div");
        row.className = "world-row";

        var place = document.createElement("span");
        place.className = "world-city";
        place.textContent = getCityName(zone);
        var zoneLabel = document.createElement("span");
        zoneLabel.className = "world-zone";
        zoneLabel.textContent = zone;
        place.appendChild(zoneLabel);

        var timeBlock = document.createElement("span");
        timeBlock.className = "world-time-block";
        var time = document.createElement("time");
        time.className = "world-time";
        var date = document.createElement("span");
        date.className = "world-date";
        timeBlock.appendChild(time);
        timeBlock.appendChild(date);

        var remove = document.createElement("button");
        remove.className = "world-remove";
        remove.type = "button";
        remove.textContent = "×";
        remove.setAttribute("aria-label", "Remove " + getCityName(zone) + " world clock");
        remove.setAttribute("data-remove-zone", zone);

        row.appendChild(place);
        row.appendChild(timeBlock);
        row.appendChild(remove);
        worldList.appendChild(row);
        return {
          zone: zone,
          time: time,
          date: date,
          timeFormatter: new Intl.DateTimeFormat(undefined, {
            timeZone: zone,
            hour: "2-digit",
            minute: "2-digit",
            second: "2-digit",
            hourCycle: "h23"
          }),
          dateFormatter: new Intl.DateTimeFormat(undefined, {
            timeZone: zone,
            weekday: "short",
            month: "short",
            day: "numeric"
          }),
          offsetFormatter: new Intl.DateTimeFormat("en", {
            timeZone: zone,
            timeZoneName: "shortOffset"
          })
        };
      }

      function renderWorldClocks(now) {
        worldList.replaceChildren();
        worldClocks = [];
        if (worldZones.length === 0) {
          var empty = document.createElement("p");
          empty.className = "world-empty";
          empty.textContent = "No clocks yet. Search for a city or time zone to add one.";
          worldList.appendChild(empty);
        } else {
          for (var i = 0; i < worldZones.length; i += 1) {
            worldClocks.push(createWorldClock(worldZones[i]));
          }
        }
        updateWorldClockDisplays(now || new Date());
      }

      function updateWorldClockDisplays(now) {
        for (var i = 0; i < worldClocks.length; i += 1) {
          var clock = worldClocks[i];
          clock.time.textContent = clock.timeFormatter.format(now);
          clock.time.dateTime = now.toISOString();
          var offsetParts = clock.offsetFormatter.formatToParts(now);
          var offset = "";
          for (var partIndex = 0; partIndex < offsetParts.length; partIndex += 1) {
            if (offsetParts[partIndex].type === "timeZoneName") {
              offset = offsetParts[partIndex].value;
              break;
            }
          }
          clock.date.textContent = clock.dateFormatter.format(now) + " · " + offset;
        }
      }

      function updateWorldStatus(message, isError) {
        if (message) {
          setWorldStatus(message, isError);
        } else if (worldCatalogStatus) {
          setWorldStatus(worldCatalogStatus, true);
        } else if (worldStorageMessage) {
          setWorldStatus(worldStorageMessage, true);
        } else {
          setWorldStatus(worldZones.length + " clock" + (worldZones.length === 1 ? "" : "s") +
            " · " + worldTimeZones.length + " time zones available.", false);
        }
      }

      function resolveWorldZone(query) {
        var normalized = query.trim().toLowerCase();
        if (!normalized) return { zone: null, ambiguous: false };
        if (worldZoneLookup[normalized]) return { zone: worldZoneLookup[normalized], ambiguous: false };
        var matches = worldZonesByCity[normalized] || [];
        if (matches.length === 1) return { zone: matches[0], ambiguous: false };
        return { zone: null, ambiguous: matches.length > 1 };
      }

      worldZones = loadWorldZones();
      for (var savedZoneIndex = worldZones.length - 1; savedZoneIndex >= 0; savedZoneIndex -= 1) {
        if (!worldZoneLookup[worldZones[savedZoneIndex].toLowerCase()]) {
          worldZones.splice(savedZoneIndex, 1);
        }
      }
      renderWorldClocks(new Date());
      updateWorldStatus(worldStorageMessage || worldCatalogStatus, Boolean(worldStorageMessage || worldCatalogStatus));

      worldForm.addEventListener("submit", function (event) {
        event.preventDefault();
        var result = resolveWorldZone(worldSearch.value);
        if (!result.zone) {
          updateWorldStatus(result.ambiguous
            ? "That city name matches multiple zones. Enter its full region/city time-zone ID."
            : "Choose a listed city or enter a valid IANA time-zone ID.", true);
          return;
        }
        if (worldZones.indexOf(result.zone) !== -1) {
          updateWorldStatus(getCityName(result.zone) + " is already on your clock list.", true);
          return;
        }
        worldZones.push(result.zone);
        worldSearch.value = "";
        renderWorldClocks(new Date());
        saveWorldZones();
        updateWorldStatus(worldStorageMessage || ("Added " + getCityName(result.zone) + " · " + result.zone + "."), Boolean(worldStorageMessage));
      });

      worldList.addEventListener("click", function (event) {
        if (!(event.target instanceof Element)) return;
        var removeButton = event.target.closest("button[data-remove-zone]");
        if (!removeButton) return;
        var zone = removeButton.getAttribute("data-remove-zone");
        if (worldZones.indexOf(zone) === -1) return;
        worldZones = worldZones.filter(function (savedZone) { return savedZone !== zone; });
        renderWorldClocks(new Date());
        saveWorldZones();
        updateWorldStatus(worldStorageMessage || ("Removed " + getCityName(zone) + "."), Boolean(worldStorageMessage));
      });

      function setClockTab(name, focusTab) {
        for (var i = 0; i < clockTabs.length; i += 1) {
          var selected = clockTabs[i].getAttribute("data-tab") === name;
          clockTabs[i].setAttribute("aria-selected", selected ? "true" : "false");
          clockTabs[i].tabIndex = selected ? 0 : -1;
          if (selected && focusTab) clockTabs[i].focus();
        }
        for (var j = 0; j < clockViews.length; j += 1) {
          clockViews[j].hidden = clockViews[j].getAttribute("data-view") !== name;
        }
      }

      for (var tabIndex = 0; tabIndex < clockTabs.length; tabIndex += 1) {
        (function (tab) {
          tab.addEventListener("click", function () {
            setClockTab(tab.getAttribute("data-tab"), false);
          });
          tab.addEventListener("keydown", function (event) {
            var current = Array.prototype.indexOf.call(clockTabs, tab);
            var next = current;
            if (event.key === "ArrowRight") next = (current + 1) % clockTabs.length;
            else if (event.key === "ArrowLeft") next = (current - 1 + clockTabs.length) % clockTabs.length;
            else return;
            event.preventDefault();
            setClockTab(clockTabs[next].getAttribute("data-tab"), true);
          });
        }(clockTabs[tabIndex]));
      }
      setClockTab("clock", false);

      function updateClocks() {
        var now = new Date();
        var hour = now.getHours();
        var minute = now.getMinutes();
        var second = now.getSeconds();
        liveClock.textContent = [hour, minute, second].map(function (value) {
          return String(value).padStart(2, "0");
        }).join(":");
        liveDate.textContent = now.toLocaleDateString(undefined, {
          weekday: "long", year: "numeric", month: "long", day: "numeric"
        });
        document.getElementById("hour-hand").style.transform =
          "translateX(-50%) rotate(" + ((hour % 12) * 30 + minute * 0.5) + "deg)";
        document.getElementById("minute-hand").style.transform =
          "translateX(-50%) rotate(" + (minute * 6 + second * 0.1) + "deg)";
        document.getElementById("second-hand").style.transform =
          "translateX(-50%) rotate(" + (second * 6) + "deg)";

        if (second !== lastWorldUpdateSecond) {
          updateWorldClockDisplays(now);
          lastWorldUpdateSecond = second;
        }

        if (alarmEnabled && !alarmRinging) {
          var alarmKey = now.getFullYear() + "-" + now.getMonth() + "-" +
            now.getDate() + " " + String(hour).padStart(2, "0") + ":" + String(minute).padStart(2, "0");
          if (liveClock.textContent.slice(0, 5) === alarmInput.value && alarmKey !== alarmTriggeredKey) {
            alarmTriggeredKey = alarmKey;
            alarmRinging = true;
            alarmStatus.textContent = "ALARM! It's " + alarmInput.value + " — time to wake up.";
            alarmStatus.className = "tool-status ringing";
            alarmDismissRow.hidden = false;
          }
        }
      }
      updateClocks();
      window.setInterval(updateClocks, 250);

      function formatStopwatch(milliseconds) {
        var centiseconds = Math.floor(milliseconds / 10);
        var minutes = Math.floor(centiseconds / 6000);
        var seconds = Math.floor((centiseconds % 6000) / 100);
        var fraction = centiseconds % 100;
        return String(minutes).padStart(2, "0") + ":" +
          String(seconds).padStart(2, "0") + "." + String(fraction).padStart(2, "0");
      }

      function readStopwatch() {
        return stopwatchElapsed + (stopwatchRunning ? performance.now() - stopwatchStartedAt : 0);
      }

      function renderStopwatch() {
        document.getElementById("stopwatch-display").textContent = formatStopwatch(readStopwatch());
      }

      document.getElementById("stopwatch-toggle").addEventListener("click", function (event) {
        if (stopwatchRunning) {
          stopwatchElapsed = readStopwatch();
          stopwatchRunning = false;
          window.clearInterval(stopwatchInterval);
          event.currentTarget.textContent = "Resume";
        } else {
          stopwatchStartedAt = performance.now();
          stopwatchRunning = true;
          window.clearInterval(stopwatchInterval);
          stopwatchInterval = window.setInterval(renderStopwatch, 20);
          event.currentTarget.textContent = "Pause";
        }
        renderStopwatch();
      });

      document.getElementById("stopwatch-lap").addEventListener("click", function () {
        if (!stopwatchRunning && stopwatchElapsed === 0) return;
        var lap = document.createElement("li");
        var count = document.getElementById("lap-list").children.length + 1;
        var lapNumber = document.createElement("span");
        var lapTime = document.createElement("span");
        lapNumber.textContent = "LAP " + String(count).padStart(2, "0");
        lapTime.textContent = formatStopwatch(readStopwatch());
        lap.appendChild(lapNumber);
        lap.appendChild(lapTime);
        document.getElementById("lap-list").prepend(lap);
      });

      document.getElementById("stopwatch-reset").addEventListener("click", function () {
        stopwatchRunning = false;
        stopwatchElapsed = 0;
        window.clearInterval(stopwatchInterval);
        document.getElementById("stopwatch-toggle").textContent = "Start";
        document.getElementById("lap-list").replaceChildren();
        renderStopwatch();
      });

      function updateCodeStatus(message, active) {
        codeStatus.textContent = message;
        codeStatus.className = active ? "tool-status active" : "tool-status";
      }

      alarmToggle.addEventListener("click", function () {
        alarmEnabled = !alarmEnabled;
        alarmRinging = false;
        alarmDismissRow.hidden = true;
        alarmToggle.textContent = alarmEnabled ? "Clear alarm" : "Set alarm";
        if (alarmEnabled) {
          unlockAlarmTime = alarmInput.value;
          alarmStatus.textContent = "Alarm set for " + alarmInput.value + ".";
          alarmStatus.className = "tool-status active";
        } else {
          alarmStatus.textContent = "No alarm set.";
          alarmStatus.className = "tool-status";
        }
      });

      document.getElementById("alarm-dismiss").addEventListener("click", function () {
        alarmEnabled = false;
        alarmRinging = false;
        alarmDismissRow.hidden = true;
        alarmToggle.textContent = "Set alarm";
        alarmStatus.textContent = "Alarm dismissed.";
        alarmStatus.className = "tool-status";
      });

      function getTimerInputSeconds() {
        var minutes = Math.max(0, Math.min(99, Number(timerMinutes.value) || 0));
        var seconds = Math.max(0, Math.min(59, Number(timerSeconds.value) || 0));
        timerMinutes.value = String(minutes);
        timerSeconds.value = String(seconds);
        return minutes * 60 + seconds;
      }

      function renderTimer(seconds) {
        var displaySeconds = Math.ceil(Math.max(0, seconds));
        timerDisplay.textContent = String(Math.floor(displaySeconds / 60)).padStart(2, "0") +
          ":" + String(displaySeconds % 60).padStart(2, "0");
      }

      async function verifyArcadeUnlock(attempt) {
        var response;
        try {
          response = await fetch("/api/verify", {
            method: "POST",
            credentials: "same-origin",
            cache: "no-store",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(attempt)
          });
        } catch (error) {
          timerStatus.textContent = window.location.protocol === "file:"
            ? "Arcade unlock requires the hosted Cloudflare service."
            : "Arcade unlock service is unavailable.";
          timerStatus.className = "tool-status ringing";
          return;
        }

        if (response.status === 429) {
          timerStatus.textContent = "Please wait before trying again.";
          timerStatus.className = "tool-status ringing";
          return;
        }
        if (!response.ok) {
          timerStatus.textContent = window.location.protocol === "file:"
            ? "Arcade unlock requires the hosted Cloudflare service."
            : response.status === 503
            ? "Arcade unlock service is not configured."
            : response.status === 404 || response.status === 405
              ? "Arcade verifier isn't deployed. Redeploy with Wrangler."
              : "Arcade unlock service is unavailable.";
          timerStatus.className = "tool-status ringing";
          return;
        }

        var result;
        try {
          result = await response.json();
        } catch (error) {
          if (!(error instanceof SyntaxError)) throw error;
          timerStatus.textContent = "Game service returned an invalid response.";
          timerStatus.className = "tool-status ringing";
          return;
        }
        if (!result || result.unlocked !== true) return;

        arcadeUnlocked = true;
        updateCodeStatus("ARCADE READY.", true);
        headerStatus.textContent = "Arcade ready";
        pageTitle.textContent = "STAR PATROL";
        pageSubtitle.textContent = "The year is 2084. The galaxy needs a hero. Keep your finger on the trigger.";
        clockApp.hidden = true;
        arcadeApp.hidden = false;
        document.title = "Oras";
        window.scrollTo(0, 0);
      }

      function finishTimer() {
        timerRunning = false;
        timerRemaining = 0;
        window.clearInterval(timerInterval);
        timerToggle.textContent = "Start";
        timerMinutes.disabled = false;
        timerSeconds.disabled = false;
        renderTimer(0);
        timerStatus.textContent = "Time's up!";
        timerStatus.className = "tool-status ringing";
        var attempt = timerUnlockAttempt;
        timerUnlockAttempt = null;
        if (attempt) verifyArcadeUnlock(attempt);
      }

      function tickTimer() {
        timerRemaining = Math.max(0, timerDeadline - Date.now());
        renderTimer(timerRemaining / 1000);
        if (timerRemaining <= 0) finishTimer();
      }

      timerToggle.addEventListener("click", function () {
        if (timerRunning) {
          timerRemaining = Math.max(0, timerDeadline - Date.now());
          timerRunning = false;
          window.clearInterval(timerInterval);
          timerToggle.textContent = "Resume";
          timerMinutes.disabled = false;
          timerSeconds.disabled = false;
          timerStatus.textContent = "Countdown paused.";
          timerStatus.className = "tool-status";
          renderTimer(timerRemaining / 1000);
          return;
        }

        if (timerRemaining <= 0) timerRemaining = getTimerInputSeconds() * 1000;
        if (timerRemaining <= 0) {
          timerStatus.textContent = "Choose a countdown longer than zero.";
          timerStatus.className = "tool-status ringing";
          return;
        }
        if (!timerRunning && timerRemaining === getTimerInputSeconds() * 1000) {
          timerUnlockAttempt = unlockAlarmTime === null ? null : {
            alarmTime: unlockAlarmTime,
            timerSeconds: getTimerInputSeconds()
          };
        }
        timerDeadline = Date.now() + timerRemaining;
        timerRunning = true;
        timerMinutes.disabled = true;
        timerSeconds.disabled = true;
        timerToggle.textContent = "Pause";
        timerStatus.textContent = "Counting down…";
        timerStatus.className = "tool-status active";
        window.clearInterval(timerInterval);
        timerInterval = window.setInterval(tickTimer, 50);
        tickTimer();
      });

      function resetTimer() {
        timerRunning = false;
        timerUnlockAttempt = null;
        timerRemaining = 0;
        window.clearInterval(timerInterval);
        timerToggle.textContent = "Start";
        timerMinutes.disabled = false;
        timerSeconds.disabled = false;
        renderTimer(getTimerInputSeconds());
        timerStatus.textContent = "Set a time and start the countdown.";
        timerStatus.className = "tool-status";
      }

      document.getElementById("timer-reset").addEventListener("click", resetTimer);
      timerMinutes.addEventListener("input", resetTimer);
      timerSeconds.addEventListener("input", resetTimer);
      renderTimer(getTimerInputSeconds());

      document.getElementById("back-to-clock").addEventListener("click", function () {
        if (mode === "playing") mode = "paused";
        arcadeApp.hidden = true;
        clockApp.hidden = false;
        pageTitle.textContent = "TIME MACHINE";
        pageSubtitle.textContent = "A pocket-sized time console. Keep an eye on every second.";
        headerStatus.textContent = "Arcade ready";
        document.title = "Oras";
        window.scrollTo(0, 0);
      });

      var canvas = document.getElementById("game");
      var ctx = canvas.getContext("2d");
      var overlay = document.getElementById("overlay");
      var overlayTitle = document.getElementById("overlay-title");
      var overlayCopy = document.getElementById("overlay-copy");
      var startButton = document.getElementById("start-button");
      var scoreDisplay = document.getElementById("score");
      var waveDisplay = document.getElementById("wave");
      var livesDisplay = document.getElementById("lives");
      var pressed = Object.create(null);
      var mode = "ready";
      var score = 0;
      var wave = 1;
      var lives = 3;
      var player = { x: 152, y: 216, width: 16, height: 10, speed: 150 };
      var shots = [];
      var enemyShots = [];
      var enemies = [];
      var enemyDirection = 1;
      var enemySpeed = 20;
      var fireCooldown = 0;
      var enemyFireCooldown = 1;
      var lastFrame = 0;
      var invulnerable = 0;
      var stars = [
        [16, 20], [48, 65], [82, 16], [113, 48], [145, 22], [177, 70],
        [209, 18], [242, 46], [276, 24], [300, 75], [30, 116], [92, 96],
        [163, 128], [228, 105], [291, 133], [61, 158], [255, 164]
      ];

      var alienSprites = [
        ["00111100", "01111110", "11111111", "11011011", "11111111", "00100100", "01011010", "10100101"],
        ["00011000", "00111100", "01111110", "11011011", "11111111", "00100100", "01011010", "10000001"],
        ["00100100", "00011000", "00111100", "01111110", "11011011", "11111111", "01011010", "10000001"]
      ];
      var playerSprite = ["00011000", "00111100", "01111110", "11111111", "11011011"];

      function makeWave() {
        enemies = [];
        for (var row = 0; row < 3; row += 1) {
          for (var col = 0; col < 8; col += 1) {
            enemies.push({
              x: 24 + col * 34,
              y: 30 + row * 22,
              width: 16,
              height: 16,
              row: row,
              sprite: alienSprites[row]
            });
          }
        }
        enemyDirection = 1;
        enemySpeed = 20 + (wave - 1) * 5;
        enemyFireCooldown = 1;
      }

      function updateStats() {
        scoreDisplay.textContent = String(score).padStart(4, "0");
        waveDisplay.textContent = String(wave).padStart(2, "0");
        livesDisplay.textContent = lives > 0 ? Array(lives + 1).join("♥ ") : "—";
      }

      function startGame() {
        score = 0;
        wave = 1;
        lives = 3;
        player.x = 152;
        shots = [];
        enemyShots = [];
        invulnerable = 0;
        fireCooldown = 0;
        makeWave();
        updateStats();
        mode = "playing";
        overlay.hidden = true;
        lastFrame = performance.now();
      }

      function endGame(won) {
        mode = won ? "won" : "over";
        overlayTitle.textContent = won ? "GALAXY SAVED!" : "SHIP DESTROYED";
        overlayCopy.textContent = won
          ? "You cleared the sector with " + String(score).padStart(4, "0") + " points. A legend is born."
          : "Final score: " + String(score).padStart(4, "0") + ". The galaxy still believes in you.";
        startButton.textContent = "Play again";
        overlay.hidden = false;
      }

      function overlaps(a, b) {
        return a.x < b.x + b.width && a.x + a.width > b.x &&
          a.y < b.y + b.height && a.y + a.height > b.y;
      }

      function update(dt) {
        if (mode !== "playing") return;
        if (pressed.ArrowLeft || pressed.KeyA || pressed.left) player.x -= player.speed * dt;
        if (pressed.ArrowRight || pressed.KeyD || pressed.right) player.x += player.speed * dt;
        player.x = Math.max(4, Math.min(canvas.width - player.width - 4, player.x));
        invulnerable = Math.max(0, invulnerable - dt);

        fireCooldown -= dt;
        if ((pressed.Space || pressed.fire) && fireCooldown <= 0) {
          shots.push({ x: player.x + 7, y: player.y - 5, width: 2, height: 7, speed: 210 });
          fireCooldown = 0.28;
        }

        for (var i = shots.length - 1; i >= 0; i -= 1) {
          shots[i].y -= shots[i].speed * dt;
          if (shots[i].y + shots[i].height < 0) shots.splice(i, 1);
        }

        enemyFireCooldown -= dt;
        if (enemyFireCooldown <= 0 && enemies.length) {
          var shooter = enemies[Math.floor(Math.random() * enemies.length)];
          enemyShots.push({ x: shooter.x + 7, y: shooter.y + shooter.height, width: 3, height: 7, speed: 72 + wave * 4 });
          enemyFireCooldown = Math.max(0.35, 1.25 - wave * 0.06) + Math.random() * 0.6;
        }

        for (var j = enemyShots.length - 1; j >= 0; j -= 1) {
          enemyShots[j].y += enemyShots[j].speed * dt;
          if (enemyShots[j].y > canvas.height) enemyShots.splice(j, 1);
          else if (invulnerable <= 0 && overlaps(enemyShots[j], player)) {
            enemyShots.splice(j, 1);
            loseShip();
          }
        }
        if (mode !== "playing") return;

        var left = canvas.width;
        var right = 0;
        var bottom = 0;
        for (var k = 0; k < enemies.length; k += 1) {
          left = Math.min(left, enemies[k].x);
          right = Math.max(right, enemies[k].x + enemies[k].width);
          bottom = Math.max(bottom, enemies[k].y + enemies[k].height);
        }
        if (enemies.length) {
          var step = enemyDirection * enemySpeed * dt;
          if ((right + step > canvas.width - 8 && enemyDirection > 0) ||
              (left + step < 8 && enemyDirection < 0)) {
            enemyDirection *= -1;
            for (var n = 0; n < enemies.length; n += 1) enemies[n].y += 8;
          } else {
            for (var m = 0; m < enemies.length; m += 1) enemies[m].x += step;
          }
          if (bottom >= player.y - 4) {
            endGame(false);
            return;
          }
        }

        for (var shotIndex = shots.length - 1; shotIndex >= 0; shotIndex -= 1) {
          var hit = -1;
          for (var enemyIndex = 0; enemyIndex < enemies.length; enemyIndex += 1) {
            if (overlaps(shots[shotIndex], enemies[enemyIndex])) {
              hit = enemyIndex;
              break;
            }
          }
          if (hit !== -1) {
            score += (3 - enemies[hit].row) * 10;
            enemies.splice(hit, 1);
            shots.splice(shotIndex, 1);
            updateStats();
          }
        }

        if (!enemies.length) {
          if (wave >= 5) {
            endGame(true);
            return;
          }
          wave += 1;
          makeWave();
          updateStats();
        }
      }

      function loseShip() {
        lives -= 1;
        updateStats();
        if (lives <= 0) {
          endGame(false);
        } else {
          player.x = 152;
          enemyShots = [];
          invulnerable = 1.4;
        }
      }

      function drawSprite(sprite, x, y, color) {
        ctx.fillStyle = color;
        for (var row = 0; row < sprite.length; row += 1) {
          for (var col = 0; col < sprite[row].length; col += 1) {
            if (sprite[row][col] === "1") ctx.fillRect(x + col * 2, y + row * 2, 2, 2);
          }
        }
      }

      function draw() {
        ctx.fillStyle = "#090b17";
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.fillStyle = "#a9a0c9";
        for (var i = 0; i < stars.length; i += 1) {
          ctx.globalAlpha = i % 3 === 0 ? 0.95 : 0.45;
          ctx.fillRect(stars[i][0], stars[i][1], 2, 2);
        }
        ctx.globalAlpha = 1;

        for (var j = 0; j < enemies.length; j += 1) {
          drawSprite(enemies[j].sprite, Math.round(enemies[j].x), Math.round(enemies[j].y),
            enemies[j].row === 0 ? "#ff79b5" : enemies[j].row === 1 ? "#ffd66e" : "#83f7bd");
        }

        ctx.fillStyle = "#f8f2dd";
        for (var k = 0; k < shots.length; k += 1) ctx.fillRect(shots[k].x, shots[k].y, shots[k].width, shots[k].height);
        ctx.fillStyle = "#ff789f";
        for (var n = 0; n < enemyShots.length; n += 1) ctx.fillRect(enemyShots[n].x, enemyShots[n].y, enemyShots[n].width, enemyShots[n].height);

        if (invulnerable <= 0 || Math.floor(invulnerable * 12) % 2 === 0) {
          drawSprite(playerSprite, Math.round(player.x), player.y, "#83f7bd");
        }
        ctx.fillStyle = "#49445d";
        ctx.fillRect(8, 232, 304, 1);
      }

      function frame(time) {
        var dt = Math.min((time - lastFrame) / 1000, 0.05);
        lastFrame = time;
        update(dt);
        draw();
        window.requestAnimationFrame(frame);
      }

      document.addEventListener("keydown", function (event) {
        if (!arcadeUnlocked || arcadeApp.hidden) return;
        if (["ArrowLeft", "ArrowRight", "Space"].indexOf(event.code) !== -1) event.preventDefault();
        pressed[event.code] = true;
        if (event.code === "Space" && mode !== "playing") startGame();
      });

      document.addEventListener("keyup", function (event) { pressed[event.code] = false; });
      window.addEventListener("blur", function () { pressed = Object.create(null); });
      startButton.addEventListener("click", startGame);

      var controlButtons = document.querySelectorAll("[data-control]");
      for (var i = 0; i < controlButtons.length; i += 1) {
        (function (button) {
          var control = button.getAttribute("data-control");
          button.addEventListener("pointerdown", function (event) {
            event.preventDefault();
            button.setPointerCapture(event.pointerId);
            pressed[control] = true;
            if (control === "fire" && mode !== "playing") startGame();
          });
          function release() { pressed[control] = false; }
          button.addEventListener("pointerup", release);
          button.addEventListener("pointercancel", release);
          button.addEventListener("lostpointercapture", release);
        }(controlButtons[i]));
      }

      updateStats();
      window.requestAnimationFrame(function (time) {
        lastFrame = time;
        frame(time);
      });
    }());
