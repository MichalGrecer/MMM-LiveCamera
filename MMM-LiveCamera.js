/* global Module, Log */

Module.register("MMM-LiveCamera", {
	defaults: {
		photo_width: 4608,
		photo_height: 2592,
		selfiePath: "modules/MMM-LiveCamera/photos/",
		countdownSeconds: 10,
		printDecisionTimeout: 10000,
		postPrintMessageDuration: 10000,
		googleDriveFolderId: null,
		printerName: null
	},

	start: function () {
		Log.info(`Starting module: ${this.name}`);
		this.state = "IDLE"; // Stany: IDLE, TAKING_PICTURE, AWAITING_PRINT, FINALIZING
		this.lastPhotoPath = null;
		this.timers = {};
	},

	notificationReceived: function (notification, payload) {
		if (notification === "START_PHOTO") {
			Log.log(`${this.name} received CAMERA_ACTION. Current state: ${this.state}`);
			switch (this.state) {
				case "IDLE":
					this.sendNotification("SHOW_HIDDEN_PAGE", "photo");
					this.takePicture();
					break;
				case "AWAITING_PRINT":
					this.printConfirmed();
					break;
			}
		}
	},

	socketNotificationReceived: function (notification, payload) {
		if (notification === "PICTURE_SAVED") {
			this.lastPhotoPath = payload.path;
			this.askToPrint();
		}
	},

	takePicture: function () {
		if (this.state !== "IDLE") return;
		Log.log(this.name + ": Take picture initiated.");
		this.state = "TAKING_PICTURE";
		this.showCountdown();
		setTimeout(() => {
			this.sendSocketNotification("TAKE_PICTURE", this.config);
		}, this.config.countdownSeconds * 1000);
	},

	askToPrint: function () {
		this.state = "AWAITING_PRINT";
		this.hideCountdown();
		this.showPrintMessage();
		this.setTimer("printDecision", this.config.printDecisionTimeout, () => {
			this.finalizeProcess(false);
		});
	},

	printConfirmed: function() {
		if (this.state !== "AWAITING_PRINT") return;
		this.clearTimer("printDecision");
		this.hidePrintMessage(true);
		this.finalizeProcess(true);
	},
	
	finalizeProcess: function(shouldPrint) {
		if (this.state !== "AWAITING_PRINT" && this.state !== "TAKING_PICTURE") return;
		this.state = "FINALIZING";

		if (this.lastPhotoPath) {
			if (shouldPrint) {
				this.sendSocketNotification("PRINT_PHOTO", {
					path: this.lastPhotoPath,
					printerName: this.config.printerName
				});
			}
			this.sendSocketNotification("UPLOAD_PHOTO", {
				path: this.lastPhotoPath,
				fileName: this.lastPhotoPath.split('/').pop(),
				folderId: this.config.googleDriveFolderId
			});
		}
		this.showFinishedMessage();
		setTimeout(() => this.resetSystem(), this.config.postPrintMessageDuration);
	},

	resetSystem: function () {
		Log.log(this.name + ": System is resetting to IDLE state.");
		this.sendNotification("LEAVE_HIDDEN_PAGE");
		this.clearAllTimers();
		this.hideCountdown();
		this.hidePrintMessage(false);
		this.hideFinishedMessage();
		this.state = "IDLE";
		this.lastPhotoPath = null;
	},
	// --- Funkcje pomocnicze ---
	setTimer: function (name, duration, callback) { this.clearTimer(name); this.timers[name] = setTimeout(() => callback.call(this), duration); },
	clearTimer: function (name) { if (this.timers[name]) { clearTimeout(this.timers[name]); this.timers[name] = null; } },
	clearAllTimers: function () { for (const timerName in this.timers) { this.clearTimer(timerName); } },

	// --- Funkcje interfejsu ---
	showCountdown: function () {
		let countdown = this.config.countdownSeconds;
		const countdownElement = this.getCountdownElement();
		document.body.appendChild(countdownElement);
		const timer = setInterval(() => {
			countdownElement.innerHTML = countdown > 0 ? countdown : "";
			countdown--;
			if (countdown < -1) {
				countdownElement.innerHTML = "📸";
				clearInterval(timer);
				setTimeout(() => this.hideCountdown(), 2000);
			} else if (countdown === -1) {
				countdownElement.innerHTML = "Uśmiech!";
			}
		}, 1000);
	},
	hideCountdown: function () {
		const countdownElement = document.getElementById("SELFIE_COUNTDOWN");
		if (countdownElement) { countdownElement.parentNode.removeChild(countdownElement); }
	},
	getCountdownElement: function () {
		this.hideCountdown();
		const el = document.createElement("div");
		el.id = "SELFIE_COUNTDOWN";
		return el;
	},
	showPrintMessage: function () {
		this.hidePrintMessage();
		const messageElement = document.createElement("div");
		messageElement.id = "PRINT_MESSAGE";
		messageElement.innerHTML = "Wydrukować zdjęcie? <br/> <small>(Wykonaj gest ponownie)</small>";
		document.body.appendChild(messageElement);
	},
	hidePrintMessage: function (isPrinting) {
		const messageElement = document.getElementById("PRINT_MESSAGE");
		if (messageElement) {
			if (isPrinting) {
				messageElement.innerHTML = "Drukowanie...";
			} else {
				messageElement.parentNode.removeChild(messageElement);
			}
		}
	},
	showFinishedMessage: function() {
		this.hideFinishedMessage();
		const el = document.createElement("div");
		el.id = "FINISHED_MESSAGE";
		el.innerHTML = "Gotowe!";
		document.body.appendChild(el);
	},
	hideFinishedMessage: function() {
		const el = document.getElementById("FINISHED_MESSAGE");
		if (el) el.parentNode.removeChild(el);
	},
	getDom: function () { return document.createElement("div"); },
	getStyles: function () { return ["MMM-LiveCamera.css"]; }
});
