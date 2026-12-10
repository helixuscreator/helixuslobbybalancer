/*
 * HelixusLobbyBalancer for 0 A.D.
 * Host-side UI mod: rating-aware teams, ready reminders and safe auto-start.
 * Settings: moddata/helixuslobbybalancer.json
 */

var g_HelixusLobbyBalancer = {
    active: false,
    timer: null,
    config: null,
    lastBalanceAt: 0,
    lastObservedSlotCount: null,
    colorWarningSent: false,
    lastReminderAt: 0,
    countdownRemaining: null,
    greeted: false,
    knownPlayerGuids: {},
    playerTrackingInitialized: false,
    lastStatusAnnouncementKey: null,
    teamSortPlan: null,
    teamSortWarningSent: false,
    netMessages: null,
    chatMessageHandler: null,
    messageMarkers: {
        green: "\u2063\u200B\u2063",
        orange: "\u2063\u200B\u2062",
        red: "\u2063\u200B\u2061",
        command: "\u2063\u200B\u2064"
    },

    civilizationChoices: [
        { number: 1, name: "Athenians", codes: ["athen", "athenians", "athens"], aliases: ["athenian", "athenians", "athens"] },
        { number: 2, name: "Britons", codes: ["brit", "britons"], aliases: ["briton", "britons", "britain", "british"] },
        { number: 3, name: "Carthaginians", codes: ["cart", "carthaginians", "carthage"], aliases: ["carthaginian", "carthaginians", "carthage"] },
        { number: 4, name: "Gauls", codes: ["gaul", "gauls"], aliases: ["gaul", "gauls", "gallic"] },
        { number: 5, name: "Germans", codes: ["germ", "german", "germans"], aliases: ["german", "germans", "germany"] },
        { number: 6, name: "Han", codes: ["han"], aliases: ["han", "china", "chinese"] },
        { number: 7, name: "Iberians", codes: ["iber", "iberians"], aliases: ["iberian", "iberians", "iberia"] },
        { number: 8, name: "Kushites", codes: ["kush", "kushites"], aliases: ["kushite", "kushites", "kush"] },
        { number: 9, name: "Macedonians", codes: ["mace", "macedonians"], aliases: ["macedonian", "macedonians", "macedonia"] },
        { number: 10, name: "Mauryans", codes: ["maur", "mauryans"], aliases: ["mauryan", "mauryans", "maurya"] },
        { number: 11, name: "Persians", codes: ["pers", "persians"], aliases: ["persian", "persians", "persia"] },
        { number: 12, name: "Ptolemies", codes: ["ptol", "ptolemies"], aliases: ["ptolemy", "ptolemies", "ptolemaic", "egypt"] },
        { number: 13, name: "Romans", codes: ["rome", "romans"], aliases: ["roman", "romans", "rome"] },
        { number: 14, name: "Seleucids", codes: ["sele", "seleucids"], aliases: ["seleucid", "seleucids"] },
        { number: 15, name: "Spartans", codes: ["spart", "spartans"], aliases: ["spartan", "spartans", "sparta"] },
        { number: 16, name: "Random", codes: ["random"], aliases: ["random", "rnd"] }
    ],

    defaults: {
        autoTeamBalance: true,
        teamBalanceIntervalSeconds: 5,
        autoStart: true,
        countdownSeconds: 30,
        requireAllPlayerSlotsFilled: true,
        minimumPlayersToStart: 2,
        reminderIntervalSeconds: 10,
        greetingEnabled: true,
        greetingMessage: "Welcome, {player}!",
        civilizationChatEnabled: true,
        civilizationSelectionList1: "1 Athenians, 2 Britons, 3 Carthaginians, 4 Gauls, 5 Germans, 6 Han, 7 Iberians, 8 Kushites,",
        civilizationSelectionList2: "9 Macedonians, 10 Mauryans, 11 Persians, 12 Ptolemies, 13 Romans, 14 Seleucids, 15 Spartans, 16 Random.",
        civilizationSelectedMessage: "{player} selected {civilization} (#{number}).",
        announceCountdown: true,
        countdownStartedMessage: "All player slots are filled and everyone is ready. Starting in {seconds} seconds.",
        countdownTickMessage: "Game starts in {seconds} seconds.",
        notReadyMessage: "Not ready yet: {players}. Please ready up.",
        unknownRating: 1000,
        announceAtSeconds: [20, 10, 5, 4, 3, 2, 1]
    },

    loadConfig: function() {
        var loaded = null;
        try {
            if (Engine.ReadJSONFile)
                loaded = Engine.ReadJSONFile("moddata/helixuslobbybalancer.json");
        } catch (e) {
            warn("HelixusLobbyBalancer: Could not read configuration file: " + e);
        }

        var cfg = {};
        var key;
        for (key in this.defaults)
            cfg[key] = this.defaults[key];

        if (loaded && typeof loaded == "object") {
            for (key in this.defaults) {
                if (Object.prototype.hasOwnProperty.call(loaded, key))
                    cfg[key] = loaded[key];
            }
        }

        cfg.autoTeamBalance = cfg.autoTeamBalance === true;
        cfg.autoStart = cfg.autoStart === true;
        cfg.requireAllPlayerSlotsFilled = cfg.requireAllPlayerSlotsFilled !== false;
        cfg.greetingEnabled = cfg.greetingEnabled !== false;
        cfg.civilizationChatEnabled = cfg.civilizationChatEnabled !== false;
        cfg.announceCountdown = cfg.announceCountdown !== false;
        cfg.teamBalanceIntervalSeconds = this.numberInRange(cfg.teamBalanceIntervalSeconds, 5, 120, 5);
        cfg.countdownSeconds = this.numberInRange(cfg.countdownSeconds, 5, 600, 30);
        cfg.minimumPlayersToStart = this.numberInRange(cfg.minimumPlayersToStart, 2, 8, 2);
        cfg.reminderIntervalSeconds = this.numberInRange(cfg.reminderIntervalSeconds, 10, 300, 30);
        cfg.unknownRating = this.numberInRange(cfg.unknownRating, 0, 10000, 1000);

        var messageKeys = [
            "greetingMessage", "civilizationSelectionList1", "civilizationSelectionList2",
            "civilizationSelectedMessage", "countdownStartedMessage", "countdownTickMessage",
            "notReadyMessage"
        ];
        for (var i = 0; i < messageKeys.length; ++i) {
            key = messageKeys[i];
            if (typeof cfg[key] != "string")
                cfg[key] = this.defaults[key];
        }

        if (!Array.isArray(cfg.announceAtSeconds))
            cfg.announceAtSeconds = this.defaults.announceAtSeconds.slice();
        else
            cfg.announceAtSeconds = cfg.announceAtSeconds
                .map(function(value) { return Number(value); })
                .filter(function(value) { return Number.isInteger(value) && value > 0; });

        return cfg;
    },

    numberInRange: function(value, min, max, fallback) {
        var number = Number(value);
        if (!Number.isFinite(number))
            return fallback;
        return Math.max(min, Math.min(max, Math.floor(number)));
    },

    start: function() {
        if (this.active)
            return;

        this.config = this.loadConfig();
        // Only the host/controller should change shared setup or start the game.
        try {
            if (typeof g_IsController == "undefined" || !g_IsController || !Engine.HasNetClient())
                return;
        } catch (e) {
            return;
        }
        this.active = true;
        this.lastBalanceAt = 0;
        this.lastObservedSlotCount = null;
        this.colorWarningSent = false;
        this.lastReminderAt = Date.now();
        this.countdownRemaining = null;
        this.greeted = false;
        this.knownPlayerGuids = {};
        this.playerTrackingInitialized = false;
        this.lastStatusAnnouncementKey = null;
        this.teamSortPlan = null;
        this.teamSortWarningSent = false;
        this.registerChatHandler();
        this.tick();
    },

    stop: function() {
        this.active = false;
        if (this.netMessages && this.chatMessageHandler &&
            typeof this.netMessages.unregisterNetMessageHandler === "function") {
            try { this.netMessages.unregisterNetMessageHandler("chat", this.chatMessageHandler); }
            catch (e) { warn("HelixusLobbyBalancer: Could not unregister chat handler: " + e); }
        }
        this.netMessages = null;
        this.chatMessageHandler = null;
        if (this.timer !== null)
            clearTimeout(this.timer);
        this.timer = null;
        this.teamSortPlan = null;
    },

    tick: function() {
        if (!this.active)
            return;

        try {
            this.processTick();
        } catch (e) {
            // Fail closed: never let a lobby helper error crash the setup GUI.
            warn("HelixusLobbyBalancer: Caught error: " + (e && e.stack ? e.stack : e));
        }

        if (this.active)
            this.timer = setTimeout(function() { g_HelixusLobbyBalancer.tick(); }, 1000);
    },

    processTick: function() {
        if (typeof g_SetupWindow == "undefined" || !g_SetupWindow ||
            typeof g_GameSettings == "undefined" || !g_GameSettings)
            return;

        var controls = g_SetupWindow.controls;
        if (controls && controls.gameSettingsController && controls.gameSettingsController.gameStarted) {
            this.stop();
            return;
        }

        var now = Date.now();
        var currentSlotCount = this.getSlotCount();
        // If the host changes the player/team count while a swap plan is running,
        // discard the stale plan and immediately rebuild the layout for the new size.
        if (this.teamSortPlan && this.teamSortPlan.slots !== currentSlotCount) {
            this.teamSortPlan = null;
            this.countdownRemaining = null;
        }
        if (this.config.autoTeamBalance) {
            if (this.lastObservedSlotCount !== currentSlotCount) {
                this.lastObservedSlotCount = currentSlotCount;
                this.balanceTeams();
                this.lastBalanceAt = now;
            } else if (this.teamSortPlan)
                this.advanceTeamSortPlan();
            // Pause periodic balancing while the countdown is active. balanceTeams()
            // initializes a sort plan and resets countdownRemaining; running it every
            // five seconds can therefore announce "Starting in 30 seconds" repeatedly.
            // A real player-slot-count change is still handled by the branch above.
            else if (this.countdownRemaining === null &&
                now - this.lastBalanceAt >= this.config.teamBalanceIntervalSeconds * 1000) {
                this.balanceTeams();
                this.lastBalanceAt = now;
            }
        }

        this.checkForNewPlayers();
        this.tryWelcome();
        this.updateCountdown(now);
    },

    sendChat: function(text, marker) {
        if (!text || typeof Engine.SendNetworkChat != "function")
            return;
        try {
            if (!Engine.HasNetClient())
                return;
            // Lobby chat lines are length-limited by the game. Send one clean line.
            text = String(text).replace(/[\r\n]+/g, " ").trim();
            var chatMarker = marker || this.messageMarkers.green;
            var maxMessageLength = 240 - chatMarker.length;
            if (text.length > maxMessageLength)
                text = text.slice(0, maxMessageLength - 3) + "...";
            if (text)
                Engine.SendNetworkChat(chatMarker + text);
        } catch (e) {
            warn("HelixusLobbyBalancer: Could not send chat message: " + e);
        }
    },

    sendCommandChat: function(text) {
        // A separate invisible marker lets the setup chat color only slash-command replies red.
        this.sendChat(text, this.messageMarkers.command);
    },

    sendCountdownChat: function(text) {
        this.sendChat(text, this.messageMarkers.orange);
    },

    sendNotReadyChat: function(text) {
        this.sendChat(text, this.messageMarkers.red);
    },

    template: function(text, values) {
        return String(text).replace(/\{([a-zA-Z0-9_]+)\}/g, function(match, key) {
            return Object.prototype.hasOwnProperty.call(values, key) ? String(values[key]) : match;
        });
    },

    sendWelcomeMessages: function(playerName) {
        var sent = false;
        var welcome = this.config.greetingEnabled ? String(this.config.greetingMessage || "").trim() : "";
        if (welcome) {
            welcome = this.template(welcome, { player: playerName || "player" });
            this.sendChat(welcome, this.messageMarkers.green);
            sent = true;
        }

        if (this.config.civilizationChatEnabled) {
            var list1 = String(this.config.civilizationSelectionList1 || "").trim().replace(/[.,;\\s]+$/, "");
            var list2 = String(this.config.civilizationSelectionList2 || "").trim();
            var choices = [list1, list2].filter(Boolean).join(", ");
            // Keep the full civilization list in one message. The shorter
            // prompt leaves enough room for all 16 choices and the hidden marker.
            var selectionPrompt = "Choose a civ by number or name:";
            this.sendChat(selectionPrompt + (choices ? " " + choices : ""), this.messageMarkers.green);
            sent = true;
        }
        return sent;
    },

    tryWelcome: function() {
        if (this.greeted ||
            ((!this.config.greetingEnabled || !this.config.greetingMessage.trim()) && !this.config.civilizationChatEnabled))
            return;

        var assignments = typeof g_PlayerAssignments != "undefined" ? g_PlayerAssignments : null;
        if (!assignments)
            return;
        // A welcome for a newly detected player is sent by checkForNewPlayers().
        // Do not then send a second welcome using the host/first-slot player's name.
        // This fallback is only for a lobby that already has multiple players when
        // tracking starts and no join event can be distinguished reliably.
        var records = this.getPlayerRecords(this.getSlotCount());
        if (records.length < 2)
            return;

        var firstHuman = null;
        for (var i = 0; i < records.length; ++i) {
            if (!records[i].isAI && records[i].guid) {
                firstHuman = records[i];
                break;
            }
        }
        if (!firstHuman)
            return;

        this.sendWelcomeMessages(firstHuman.name);
        this.greeted = true;
    },

    checkForNewPlayers: function() {
        var assignments = typeof g_PlayerAssignments != "undefined" ? g_PlayerAssignments : null;
        if (!assignments)
            return;

        var currentGuids = {};
        var slotCount = this.getSlotCount();
        for (var guid in assignments) {
            if (!Object.prototype.hasOwnProperty.call(assignments, guid))
                continue;
            var assignment = assignments[guid];
            if (!assignment)
                continue;
            var slot = Number(assignment.player);
            // Only greet real player slots, not observers or non-player clients.
            if (!Number.isInteger(slot) || slot < 1 || slot > slotCount)
                continue;

            currentGuids[guid] = true;
            if (this.playerTrackingInitialized && !this.knownPlayerGuids[guid]) {
                // Use the assignment that actually appeared in the lobby update.
                // Previously this required `this.greeted` to be true; on the second
                // player's arrival that condition was false, so tryWelcome() then
                // announced the first/host player's name instead of the joiner's.
                var playerName = this.displayName(assignment.name || "Player " + slot);
                if (this.sendWelcomeMessages(playerName))
                    this.greeted = true;
            }
        }

        // The first sample establishes the existing lobby members, avoiding a burst
        // of duplicate welcomes to everyone already present when the mod is loaded.
        this.knownPlayerGuids = currentGuids;
        this.playerTrackingInitialized = true;
    },

    registerChatHandler: function() {
        var netMessages = g_SetupWindow && g_SetupWindow.controls && g_SetupWindow.controls.netMessages;
        if (!netMessages || typeof netMessages.registerNetMessageHandler !== "function") {
            warn("HelixusLobbyBalancer: Chat handler is unavailable in this game version.");
            return;
        }

        if (this.netMessages && this.chatMessageHandler &&
            typeof this.netMessages.unregisterNetMessageHandler === "function") {
            try { this.netMessages.unregisterNetMessageHandler("chat", this.chatMessageHandler); }
            catch (e) {}
        }

        this.netMessages = netMessages;
        this.chatMessageHandler = function(message) {
            g_HelixusLobbyBalancer.handleBotCommand(message);
            g_HelixusLobbyBalancer.handleCivilizationChat(message);
        };
        netMessages.registerNetMessageHandler("chat", this.chatMessageHandler);
    },

    handleBotCommand: function(message) {
        if (!this.active || !this.config || !message ||
            message.type !== "chat" || message.translate ||
            typeof message.text !== "string")
            return false;

        // Only accept commands typed by the local host/controller.
        if (typeof g_IsController == "undefined" || !g_IsController)
            return false;

        var localGuid = null;
        try {
            localGuid = Engine.GetPlayerGUID();
        } catch (e) {
            return false;
        }
        if (!localGuid || message.guid !== localGuid)
            return false;

        var commandText = message.text.trim().toLowerCase();

        if (commandText === "/autoteam off") {
            if (this.config.autoTeamBalance) {
                this.config.autoTeamBalance = false;
                // Cancel an unfinished rating-based swap plan immediately.
                this.teamSortPlan = null;
                this.lastBalanceAt = Date.now();
                this.sendCommandChat("Automatic team sorting disabled.");
            } else
                this.sendCommandChat("Automatic team sorting already disabled.");
            return true;
        }

        if (commandText === "/autoteam on") {
            if (!this.config.autoTeamBalance) {
                this.config.autoTeamBalance = true;
                this.teamSortPlan = null;
                // Force a fresh balance on the next lobby tick.
                this.lastObservedSlotCount = null;
                this.lastBalanceAt = 0;
                this.sendCommandChat("Automatic team sorting enabled.");
            } else
                this.sendCommandChat("Automatic team sorting is already enabled.");
            return true;
        }

        if (commandText === "/autostart off") {
            if (this.config.autoStart) {
                this.config.autoStart = false;
                // Cancel any active countdown and stop all not-ready reminders.
                this.countdownRemaining = null;
                this.lastReminderAt = Date.now();
                this.lastStatusAnnouncementKey = null;
                this.sendCommandChat("Automatic start disabled.");
            } else
                this.sendCommandChat("Automatic start disabled.");
            return true;
        }

        if (commandText === "/autostart on") {
            if (!this.config.autoStart) {
                this.config.autoStart = true;
                // Start with a fresh countdown; do not inherit an old timer.
                this.countdownRemaining = null;
                this.lastReminderAt = Date.now();
                this.lastStatusAnnouncementKey = null;
                this.sendCommandChat("Automatic start enabled.");
            } else
                this.sendCommandChat("Automatic start enabled.");
            return true;
        }

        if (commandText === "/autoteam")
            this.sendCommandChat("Usage: /autoteam on or /autoteam off.");
        else if (commandText === "/autostart")
            this.sendCommandChat("Usage: /autostart on or /autostart off.");

        return false;
    },

    normalizeCivilizationText: function(value) {
        return String(value || "").toLowerCase().replace(/[^a-z0-9]/g, "");
    },

    findCivilizationChoice: function(text) {
        var normalized = this.normalizeCivilizationText(text);
        if (!normalized)
            return null;

        if (/^\d+$/.test(normalized)) {
            var number = Number(normalized);
            for (var i = 0; i < this.civilizationChoices.length; ++i)
                if (this.civilizationChoices[i].number === number)
                    return this.civilizationChoices[i];
            return null;
        }

        for (var j = 0; j < this.civilizationChoices.length; ++j) {
            var choice = this.civilizationChoices[j];
            if (this.normalizeCivilizationText(choice.name) === normalized)
                return choice;
            for (var a = 0; a < choice.aliases.length; ++a)
                if (this.normalizeCivilizationText(choice.aliases[a]) === normalized)
                    return choice;
        }
        return null;
    },

    resolveCivilizationCode: function(choice, listData) {
        if (!choice || !Array.isArray(listData))
            return null;

        // Prefer known internal codes, but verify them against this game's actual dropdown.
        for (var i = 0; i < choice.codes.length; ++i)
            if (listData.indexOf(choice.codes[i]) !== -1)
                return choice.codes[i];

        // The current game's civ data can bridge renamed internal codes or mods.
        if (typeof g_CivData != "undefined" && g_CivData) {
            var keys = Object.keys(g_CivData);
            for (var k = 0; k < keys.length; ++k) {
                var civ = g_CivData[keys[k]];
                if (!civ)
                    continue;
                var matchesName = this.normalizeCivilizationText(civ.Name) ===
                    this.normalizeCivilizationText(choice.name);
                var code = civ.Code || keys[k];
                if (matchesName && listData.indexOf(code) !== -1)
                    return code;
            }
        }
        return null;
    },

    handleCivilizationChat: function(message) {
        if (!this.active || !this.config || !this.config.civilizationChatEnabled || !message ||
            message.type !== "chat" || message.translate || typeof message.text !== "string")
            return;

        // Chat selections only affect the assigned sender's own player slot.
        var guid = message.guid;
        var assignments = typeof g_PlayerAssignments != "undefined" ? g_PlayerAssignments : null;
        var assignment = assignments && guid !== undefined ? assignments[guid] : null;
        if (!assignment)
            return;

        var slot = Number(assignment.player);
        var slotCount = this.getSlotCount();
        if (!Number.isInteger(slot) || slot < 1 || slot > slotCount)
            return; // Ignore observers and non-player chatters.

        var choice = this.findCivilizationChoice(message.text.trim());
        if (!choice)
            return;

        var page = g_SetupWindow.pages && g_SetupWindow.pages.GameSetupPage;
        var manager = page && page.gameSettingControlManager;
        var playerManager = manager && manager.playerSettingControlManagers && manager.playerSettingControlManagers[slot - 1];
        var playerCiv = playerManager && playerManager.playerSettingControls && playerManager.playerSettingControls.PlayerCiv;
        var listData = playerCiv && playerCiv.dropdown && playerCiv.dropdown.list_data;
        var civCode = this.resolveCivilizationCode(choice, listData);
        if (!playerCiv || typeof playerCiv.onSelectionChange !== "function" || civCode === null) {
            this.sendChat("That civilization is not available in the current game setup.");
            return;
        }

        var civIndex = listData.indexOf(civCode);
        if (civIndex === -1)
            return;

        try {
            var currentCiv = g_GameSettings.playerCiv && Array.isArray(g_GameSettings.playerCiv.values) ?
                g_GameSettings.playerCiv.values[slot - 1] : null;
            if (currentCiv !== civCode)
                playerCiv.onSelectionChange(civIndex);

            this.sendChat(this.template(this.config.civilizationSelectedMessage, {
                player: this.displayName(assignment.name || ("Player " + slot)),
                civilization: choice.name,
                number: choice.number
            }));
        } catch (e) {
            warn("HelixusLobbyBalancer: Could not set civilization for player slot " + slot + ": " +
                (e && e.stack ? e.stack : e));
        }
    },

    isScenario: function() {
        try {
            return g_GameSettings.mapType === "scenario" ||
                (g_GameSettings.map && g_GameSettings.map.type === "scenario");
        } catch (e) {
            return false;
        }
    },

    getSlotCount: function() {
        var count = 0;
        try {
            // In 0 A.D. playerTeam.values can retain entries for all possible slots,
            // while playerCount.nbPlayers is the number actually enabled in this lobby.
            // Using the array length here incorrectly treats a 3v3 as a 4v4 and assigns
            // the wrong team split and colors whenever the host changes player count.
            var configuredCount = Number(g_GameSettings.playerCount && g_GameSettings.playerCount.nbPlayers);
            if (Number.isInteger(configuredCount) && configuredCount >= 1 && configuredCount <= 8)
                count = configuredCount;
            else {
                var teamValues = g_GameSettings.playerTeam && g_GameSettings.playerTeam.values;
                count = Array.isArray(teamValues) ? teamValues.length : 0;
            }
        } catch (e) {
            count = 0;
        }
        return this.numberInRange(count, 0, 8, 0);
    },

    getAIForSlot: function(slot) {
        // playerAI is indexed from zero, whereas lobby player slots start at one.
        try {
            if (!g_GameSettings.playerAI)
                return null;
            var ai = typeof g_GameSettings.playerAI.get === "function" ?
                g_GameSettings.playerAI.get(slot - 1) :
                (g_GameSettings.playerAI.values || [])[slot - 1];
            // An object without a bot identifier is an unassigned slot, not a player.
            return ai && typeof ai === "object" && typeof ai.bot === "string" && ai.bot.length ? ai : null;
        } catch (e) {
            return null;
        }
    },

    getPlayerRecords: function(slotCount) {
        var assignments = typeof g_PlayerAssignments != "undefined" ? g_PlayerAssignments : null;
        var assignmentBySlot = {};
        var records = [];

        // Map human clients to their assigned game slot. Observers (player == -1)
        // intentionally do not occupy a playable slot.
        if (assignments) {
            for (var guid in assignments) {
                var assignment = assignments[guid];
                if (!assignment)
                    continue;
                var assignedSlot = Number(assignment.player);
                if (!Number.isInteger(assignedSlot) || assignedSlot < 1 || assignedSlot > slotCount || assignmentBySlot[assignedSlot])
                    continue;
                assignmentBySlot[assignedSlot] = { guid: guid, data: assignment };
            }
        }

        var teamValues = g_GameSettings.playerTeam && g_GameSettings.playerTeam.values || [];
        for (var slot = 1; slot <= slotCount; ++slot) {
            var human = assignmentBySlot[slot];
            if (human) {
                var assignmentData = human.data;
                records.push({
                    guid: human.guid,
                    slot: slot,
                    rawName: String(assignmentData.name || "Player " + slot),
                    name: this.displayName(assignmentData.name || "Player " + slot),
                    rating: this.extractRating(assignmentData.name),
                    ready: Number(assignmentData.status) >= 1,
                    isAI: false,
                    currentTeam: teamValues[slot - 1]
                });
                continue;
            }

            // AI players are in game settings, not in g_PlayerAssignments. Count
            // them as occupied and ready, otherwise an AI-only slot blocks start.
            var ai = this.getAIForSlot(slot);
            if (ai) {
                var aiLabel = String(ai.bot).replace(/[_-]+/g, " ");
                records.push({
                    guid: null,
                    slot: slot,
                    rawName: "AI (" + aiLabel + ")",
                    name: "AI (" + aiLabel + ")",
                    rating: this.config.unknownRating,
                    ready: true,
                    isAI: true,
                    currentTeam: teamValues[slot - 1]
                });
            }
        }

        records.sort(function(a, b) { return a.slot - b.slot; });
        for (var i = 0; i < records.length; ++i) {
            if (!Number.isFinite(records[i].rating))
                records[i].rating = this.config.unknownRating;
        }
        return records;
    },

    displayName: function(value) {
        return String(value || "Player").replace(/\s*\([^()]*\)\s*$/, "").trim();
    },

    extractRating: function(value) {
        if (typeof value != "string")
            return NaN;
        // Standard 0 A.D. lobby name format: "Nickname (rating)".
        // Also accepts a numeric rating in square brackets.
        var match = /\(\s*(-?\d+(?:[.,]\d+)?)\s*\)\s*$/.exec(value);
        if (!match)
            match = /\[\s*(-?\d+(?:[.,]\d+)?)\s*\]\s*$/.exec(value);
        if (!match)
            return NaN;
        var rating = Number(match[1].replace(",", "."));
        return Number.isFinite(rating) ? rating : NaN;
    },

    balanceTeams: function() {
        if (this.isScenario())
            return;

        var slots = this.getSlotCount();
        var teamSetting = g_GameSettings.playerTeam;
        if (slots < 2 || !teamSetting || !Array.isArray(teamSetting.values))
            return;

        // Keep Team 1 and Team 2 in contiguous slot blocks, even while the lobby
        // is still filling. The layout and team colors must not depend on every
        // slot already containing a human or an AI.
        var team0Size = Math.ceil(slots / 2);
        var currentTeams = teamSetting.values;
        // Preserve the engine's full team-values array (it may contain all 8 possible
        // slots) and only rewrite the currently enabled player slots. Never truncate
        // the array to the active player count: doing so can break later 6->8 changes.
        var desiredTeams = currentTeams.slice();
        while (desiredTeams.length < slots)
            desiredTeams.push(0);
        for (var t = 0; t < slots; ++t)
            desiredTeams[t] = t < team0Size ? 0 : 1;

        var teamsChanged = currentTeams.length !== desiredTeams.length;
        if (!teamsChanged) {
            for (var k = 0; k < desiredTeams.length; ++k) {
                if (currentTeams[k] !== desiredTeams[k]) {
                    teamsChanged = true;
                    break;
                }
            }
        }
        if (teamsChanged) {
            teamSetting.values = desiredTeams;
            if (typeof teamSetting.trigger === "function")
                teamSetting.trigger("values");
        }

        var controls = g_SetupWindow.controls || {};
        var settingsController = controls.gameSettingsController;
        var players = this.getPlayerRecords(slots);

        // Apply a real in-game color from 0 A.D.'s own palette immediately. If the
        // roster is complete, the later slot swaps may move colors with players, so
        // apply them again after sorting has finished.
        var colorsChanged = this.applyTeamColors(slots, team0Size);
        if ((teamsChanged || colorsChanged) && settingsController &&
            typeof settingsController.setNetworkInitAttributes === "function")
            settingsController.setNetworkInitAttributes();

        // Team layout/colors are already fixed above. Rating-based player reordering
        // waits until the active roster is fully occupied, avoiding races with new joins.
        if (players.length !== slots)
            return;

        var assignmentsController = controls.playerAssignmentsController;
        if (!assignmentsController || typeof assignmentsController.assignPlayer !== "function") {
            var page = g_SetupWindow.pages && g_SetupWindow.pages.GameSetupPage;
            var manager = page && page.gameSettingControlManager;
            var playerManagers = manager && manager.playerSettingControlManagers;
            var assignmentControl = playerManagers && playerManagers[0] &&
                playerManagers[0].playerSettingControls && playerManagers[0].playerSettingControls.PlayerAssignment;
            assignmentsController = assignmentControl && assignmentControl.playerAssignmentsController;
        }
        if (!settingsController || typeof settingsController.setNetworkInitAttributes !== "function" ||
            !assignmentsController || typeof assignmentsController.assignPlayer !== "function") {
            if (!this.teamSortWarningSent) {
                warn("HelixusLobbyBalancer: Player slot reordering API is unavailable; the player roster could not be sorted.");
                this.teamSortWarningSent = true;
            }
            return;
        }

        var activeTeam0Size = Math.min(team0Size, Math.ceil(players.length / 2));
        var activeTeam1Size = players.length - activeTeam0Size;
        var targetSlots = [];
        for (var activeSlot0 = 0; activeSlot0 < activeTeam0Size; ++activeSlot0)
            targetSlots.push(activeSlot0 + 1);
        for (var activeSlot1 = 0; activeSlot1 < activeTeam1Size; ++activeSlot1)
            targetSlots.push(team0Size + activeSlot1 + 1);

        var totalRating = players.reduce(function(total, player) { return total + player.rating; }, 0);
        var bestMask = -1;
        var bestDifference = Infinity;
        var bestMoves = Infinity;
        var maskLimit = 1 << players.length;

        // Find the equal-sized split with the smallest rating-sum difference.
        // Ties prefer the current contiguous grouping, so the roster does not oscillate.
        for (var mask = 0; mask < maskLimit; ++mask) {
            var count0 = 0;
            var sum0 = 0;
            var moves = 0;
            for (var i = 0; i < players.length; ++i) {
                var team = (mask & (1 << i)) ? 0 : 1;
                if (team === 0) {
                    ++count0;
                    sum0 += players[i].rating;
                }
                var currentSlotTeam = players[i].slot <= team0Size ? 0 : 1;
                if (currentSlotTeam !== team)
                    ++moves;
            }
            if (count0 !== activeTeam0Size)
                continue;

            var difference = Math.abs(sum0 - (totalRating - sum0));
            if (difference < bestDifference - 0.0001 ||
                (Math.abs(difference - bestDifference) <= 0.0001 && moves < bestMoves)) {
                bestDifference = difference;
                bestMoves = moves;
                bestMask = mask;
            }
        }

        if (bestMask === -1)
            return;

        // If the current team membership is already the best balanced split, leave
        // assignments untouched and avoid creating a no-op sorting plan.
        if (bestMoves === 0)
            return;

        var team0Players = [];
        var team1Players = [];
        for (var p = 0; p < players.length; ++p) {
            players[p].currentSlot = players[p].slot;
            if (bestMask & (1 << p))
                team0Players.push(players[p]);
            else
                team1Players.push(players[p]);
        }
        team0Players.sort(function(a, b) { return a.slot - b.slot; });
        team1Players.sort(function(a, b) { return a.slot - b.slot; });
        var desiredOrder = team0Players.concat(team1Players);

        this.countdownRemaining = null;
        this.teamSortPlan = {
            order: desiredOrder,
            targetSlots: targetSlots,
            slots: slots,
            team0Size: team0Size,
            index: 0,
            awaiting: null,
            settingsController: settingsController,
            assignmentsController: assignmentsController
        };
        this.advanceTeamSortPlan();
    },

    advanceTeamSortPlan: function() {
        var plan = this.teamSortPlan;
        if (!plan)
            return;

        var currentAssignments = typeof g_PlayerAssignments != "undefined" ? g_PlayerAssignments : null;
        if (!currentAssignments) {
            this.teamSortPlan = null;
            return;
        }

        // A swap of human player assignments is relayed by the game server.
        // Wait for confirmation before issuing the next swap to avoid racing it.
        if (plan.awaiting) {
            var expected = plan.awaiting.expected;
            for (var e = 0; e < expected.length; ++e) {
                var assignment = currentAssignments[expected[e].guid];
                if (!assignment || Number(assignment.player) !== expected[e].slot)
                    return;
            }
            plan.awaiting.recordA.currentSlot = plan.awaiting.targetSlot;
            if (plan.awaiting.recordB)
                plan.awaiting.recordB.currentSlot = plan.awaiting.sourceSlot;
            plan.awaiting = null;
            ++plan.index;
            this.countdownRemaining = null;
            return;
        }

        // Abort if the roster changed while an ordered rearrangement was running.
        var currentPlayers = this.getPlayerRecords(plan.slots);
        if (currentPlayers.length !== plan.order.length) {
            this.teamSortPlan = null;
            this.countdownRemaining = null;
            return;
        }
        for (var r = 0; r < plan.order.length; ++r) {
            var rec = plan.order[r];
            if (!rec.isAI && (!currentAssignments[rec.guid] || !currentAssignments[rec.guid].player)) {
                this.teamSortPlan = null;
                this.countdownRemaining = null;
                return;
            }
        }

        while (plan.index < plan.order.length) {
            var targetSlot = plan.targetSlots[plan.index];
            var desiredRecord = plan.order[plan.index];
            if (desiredRecord.currentSlot === targetSlot) {
                ++plan.index;
                continue;
            }

            var sourceSlot = desiredRecord.currentSlot;
            var targetRecord = null;
            for (var j = 0; j < plan.order.length; ++j)
                if (plan.order[j].currentSlot === targetSlot) {
                    targetRecord = plan.order[j];
                    break;
                }

            // If the desired slot is empty, move the selected player directly into it.
            // AI settings must be swapped manually because no network player GUID exists.
            if (!targetRecord && desiredRecord.isAI) {
                var aiFrom = sourceSlot - 1;
                var aiTo = targetSlot - 1;
                if (!g_GameSettings.playerAI || typeof g_GameSettings.playerAI.swap !== "function") {
                    this.teamSortPlan = null;
                    warn("HelixusLobbyBalancer: Could not move an AI into an empty team slot.");
                    return;
                }
                g_GameSettings.playerAI.swap(aiFrom, aiTo);
                if (!this.isScenario()) {
                    if (g_GameSettings.playerCiv && typeof g_GameSettings.playerCiv.swap === "function")
                        g_GameSettings.playerCiv.swap(aiFrom, aiTo);
                    if (g_GameSettings.playerColor && typeof g_GameSettings.playerColor.swap === "function")
                        g_GameSettings.playerColor.swap(aiFrom, aiTo);
                }
                plan.settingsController.setNetworkInitAttributes();
                desiredRecord.currentSlot = targetSlot;
                this.countdownRemaining = null;
                return;
            }

            // If the player to move is human, move that player to the target slot.
            // If the player to move is AI and the target is human, move that human
            // to the AI's slot, which swaps the AI into the desired target slot.
            var movingHuman = desiredRecord.isAI ? targetRecord : desiredRecord;
            var moveSourceSlot = desiredRecord.isAI ? targetSlot : sourceSlot;
            var moveTargetSlot = desiredRecord.isAI ? sourceSlot : targetSlot;

            if (desiredRecord.isAI && targetRecord.isAI) {
                // An AI-to-AI swap has no network player GUID to reassign.
                if (g_GameSettings.playerAI && typeof g_GameSettings.playerAI.swap === "function")
                    g_GameSettings.playerAI.swap(sourceSlot - 1, targetSlot - 1);
                if (g_GameSettings.playerCiv && typeof g_GameSettings.playerCiv.swap === "function")
                    g_GameSettings.playerCiv.swap(sourceSlot - 1, targetSlot - 1);
                if (g_GameSettings.playerColor && typeof g_GameSettings.playerColor.swap === "function")
                    g_GameSettings.playerColor.swap(sourceSlot - 1, targetSlot - 1);
                plan.settingsController.setNetworkInitAttributes();
                desiredRecord.currentSlot = targetSlot;
                targetRecord.currentSlot = sourceSlot;
                this.countdownRemaining = null;
                return;
            }

            if (!movingHuman || movingHuman.isAI || !movingHuman.guid) {
                this.teamSortPlan = null;
                warn("HelixusLobbyBalancer: Could not find a human player for a slot swap.");
                return;
            }

            var fromIndex = moveSourceSlot - 1;
            var toIndex = moveTargetSlot - 1;
            if (g_GameSettings.playerAI && typeof g_GameSettings.playerAI.swap === "function" &&
                this.getAIForSlot(moveTargetSlot))
                g_GameSettings.playerAI.swap(fromIndex, toIndex);
            if (!this.isScenario()) {
                if (g_GameSettings.playerCiv && typeof g_GameSettings.playerCiv.swap === "function")
                    g_GameSettings.playerCiv.swap(fromIndex, toIndex);
                if (g_GameSettings.playerColor && typeof g_GameSettings.playerColor.swap === "function")
                    g_GameSettings.playerColor.swap(fromIndex, toIndex);
            }

            try {
                plan.assignmentsController.assignPlayer(movingHuman.guid, toIndex);
                plan.settingsController.setNetworkInitAttributes();
            } catch (e) {
                this.teamSortPlan = null;
                warn("HelixusLobbyBalancer: Player slot swap failed: " + (e && e.stack ? e.stack : e));
                return;
            }

            var expected = [];
            expected.push({ guid: movingHuman.guid, slot: moveTargetSlot });
            if (targetRecord && !desiredRecord.isAI && !targetRecord.isAI && desiredRecord.guid && targetRecord.guid)
                expected.push({ guid: desiredRecord === movingHuman ? targetRecord.guid : desiredRecord.guid,
                    slot: desiredRecord === movingHuman ? sourceSlot : targetSlot });
            // At least one of the two players will move. For a human-to-human swap,
            // verify that the displaced player also arrived in the source slot.
            if (targetRecord && !desiredRecord.isAI && !targetRecord.isAI && desiredRecord.guid && targetRecord.guid) {
                expected = [
                    { guid: desiredRecord.guid, slot: targetSlot },
                    { guid: targetRecord.guid, slot: sourceSlot }
                ];
            }

            plan.awaiting = {
                recordA: desiredRecord,
                recordB: targetRecord,
                sourceSlot: sourceSlot,
                targetSlot: targetSlot,
                expected: expected
            };
            this.countdownRemaining = null;
            return;
        }

        // Everyone is now in the correct contiguous group. Apply team-colored
        // palettes once, while leaving the teams themselves attached to slot order.
        var colorsChanged = this.applyTeamColors(plan.slots, plan.team0Size);
        if (colorsChanged)
            plan.settingsController.setNetworkInitAttributes();
        this.teamSortPlan = null;
        this.countdownRemaining = null;
    },

    applyTeamColors: function(slots, team0Size) {
        // Team sorting and automatic team-color assignment share one switch.
        // Leave the currently selected colors untouched while /autoteam is off.
        if (!this.config || !this.config.autoTeamBalance)
            return false;

        var colorSetting = g_GameSettings.playerColor;
        if (!colorSetting || typeof colorSetting.setColor !== "function")
            return false;

        // Map the actual native palette entries visible in the user's lobby color picker.
        // The palette follows the swatch order in the screenshot, not a team grouping.
        // Team 1: swatches 1 (blue), 11 (light blue), 7 (cyan), 10 (turquoise/mint).
        // The former fourth blue-ish tone is placed between the second and third slots
        // as requested: blue, light blue, cyan, turquoise/mint.
        // Team 2: swatches 14 (last dark-magenta swatch), 2 (red), 6 (orange), 4 (yellow).
        // Indices are zero-based into colorSetting.available in the visual lobby order.
        // Never invent RGB values: pass the real palette objects back to setColor().
        var available = Array.isArray(colorSetting.available) ? colorSetting.available : [];
        var teamOnePalette = [0, 10, 6, 9]; // swatches 1, 11, 7, 10
        var teamTwoPalette = [13, 1, 5, 3]; // swatches 14, 2, 6, 4
        if (available.length < 14 && !this.colorWarningSent) {
            warn("HelixusLobbyBalancer: The native color palette has fewer than 14 entries; unavailable team colors will be skipped.");
            this.colorWarningSent = true;
        }
        if (!available.length) {
            if (!this.colorWarningSent) {
                warn("HelixusLobbyBalancer: 0 A.D. did not expose its available player-color palette; team colors were left unchanged.");
                this.colorWarningSent = true;
            }
            return false;
        }

        var changed = false;
        for (var slotIndex = 0; slotIndex < slots; ++slotIndex) {
            var teamIndex = slotIndex < team0Size ? 0 : 1;
            var teamSlot = teamIndex === 0 ? slotIndex : slotIndex - team0Size;
            // Preserve team-specific color families even when teams are smaller:
            // 2v2 uses the first two colors of each team, 3v3 the first three, etc.
            var paletteIndex = teamIndex === 0 ? teamOnePalette[teamSlot] : teamTwoPalette[teamSlot];
            var wanted = paletteIndex !== undefined ? available[paletteIndex] : null;
            if (!wanted || !Number.isFinite(Number(wanted.r)) ||
                !Number.isFinite(Number(wanted.g)) || !Number.isFinite(Number(wanted.b)))
                continue;

            var current = typeof colorSetting.get === "function" ? colorSetting.get(slotIndex) :
                (colorSetting.values || [])[slotIndex];
            if (current && Number(current.r) === Number(wanted.r) &&
                Number(current.g) === Number(wanted.g) && Number(current.b) === Number(wanted.b))
                continue;

            try {
                colorSetting.setColor(slotIndex, wanted);
                changed = true;
            } catch (e) {
                warn("HelixusLobbyBalancer: Could not assign native palette color to slot " + (slotIndex + 1) + ": " + e);
            }
        }
        return changed;
    },

    getStatus: function() {
        var slots = this.getSlotCount();
        var players = this.getPlayerRecords(slots);
        var bySlot = {};
        for (var i = 0; i < players.length; ++i)
            bySlot[players[i].slot] = true;

        var missingSlots = [];
        for (var slot = 1; slot <= slots; ++slot)
            if (!bySlot[slot])
                missingSlots.push(slot);
        var full = slots > 0 && missingSlots.length === 0;

        var notReady = players.filter(function(player) { return !player.isAI && !player.ready; });
        var buttonEveryoneReady = true;
        try {
            var page = g_SetupWindow.pages && g_SetupWindow.pages.GameSetupPage;
            var button = page && page.panelButtons && page.panelButtons.startGameButton;
            if (button && typeof button.isEveryoneReady === "function")
                buttonEveryoneReady = !!button.isEveryoneReady();
        } catch (e) {
            buttonEveryoneReady = false;
        }

        var ready = players.length >= this.config.minimumPlayersToStart &&
            notReady.length === 0 && buttonEveryoneReady;
        var allowedBySlotRule = !this.config.requireAllPlayerSlotsFilled || full;

        return {
            slots: slots,
            filled: players.length,
            full: full,
            missingSlots: missingSlots,
            players: players,
            notReady: notReady,
            ready: ready,
            canStart: ready && allowedBySlotRule
        };
    },

    updateCountdown: function(now) {
        if (!this.config.autoStart || this.teamSortPlan)
            return;

        var status = this.getStatus();
        if (!status.canStart) {
            // Empty slots are visible in the setup UI already. Stay quiet while
            // the lobby is not full; only remind about humans who are not ready.
            this.countdownRemaining = null;
            if (!status.full || !status.notReady.length) {
                this.lastReminderAt = now;
                return;
            }
            if (now - this.lastReminderAt >= this.config.reminderIntervalSeconds * 1000) {
                this.announceStatus(status);
                this.lastReminderAt = now;
            }
            return;
        }

        this.lastReminderAt = now;
        this.lastStatusAnnouncementKey = null;
        if (this.countdownRemaining === null) {
            this.countdownRemaining = this.config.countdownSeconds;
            if (this.config.announceCountdown)
                this.sendCountdownChat(this.template(this.config.countdownStartedMessage, { seconds: this.countdownRemaining }));
            return;
        }

        --this.countdownRemaining;
        if (this.config.announceCountdown && this.config.announceAtSeconds.indexOf(this.countdownRemaining) !== -1) {
            var tickMessage = this.countdownRemaining === 1 ?
                "Game starts in 1 second." :
                this.template(this.config.countdownTickMessage, { seconds: this.countdownRemaining });
            this.sendCountdownChat(tickMessage);
        }

        if (this.countdownRemaining > 0)
            return;

        // Recheck both requirements immediately before the actual start action.
        var finalStatus = this.getStatus();
        if (!finalStatus.canStart) {
            this.countdownRemaining = null;
            return;
        }

        var startButton = g_SetupWindow.pages && g_SetupWindow.pages.GameSetupPage &&
            g_SetupWindow.pages.GameSetupPage.panelButtons &&
            g_SetupWindow.pages.GameSetupPage.panelButtons.startGameButton;
        if (!startButton || typeof startButton.onPress !== "function") {
            this.countdownRemaining = null;
            warn("HelixusLobbyBalancer: Start button is unavailable; the game was not started automatically.");
            return;
        }

        this.countdownRemaining = null;
        startButton.onPress();
    },

    announceStatus: function(status) {
        if (!status.full || !status.notReady.length)
            return;

        var notReady = status.notReady.slice().sort(function(a, b) { return a.slot - b.slot; });
        var names = notReady.map(function(player) { return player.name; });
        var message = this.template(this.config.notReadyMessage, { players: names.join(", ") });
        // Deliberately send the same reminder every configured interval while
        // the lobby is full but one or more human players remain unready.
        this.lastStatusAnnouncementKey = "notready:" + notReady.map(function(player) {
            return player.slot + ":" + player.name;
        }).join("|");
        this.sendNotReadyChat(message);
    }
};

// The game's GUI loader appends this file to gamesetup.js when this mod is enabled.
// Wrap the original init instead of replacing the game's setup implementation.
var g_HelixusLobbyBalancerOriginalInit = init;
init = function(initData, hotloadData) {
    var result = g_HelixusLobbyBalancerOriginalInit.apply(this, arguments);
    try {
        g_HelixusLobbyBalancer.start();
    } catch (e) {
        warn("HelixusLobbyBalancer: Initialization skipped: " + (e && e.stack ? e.stack : e));
    }
    return result;
};
