const NodeHelper = require("node_helper");
const { exec } = require("child_process");
const path = require("path");
const fs = require("fs");
const { google } = require("googleapis");
const { OAuth2Client } = require("google-auth-library");

module.exports = NodeHelper.create({
	start: function () {},

	socketNotificationReceived: function (notification, payload) {
		if (notification === "TAKE_PICTURE") {
			this.takePicture(payload);
		} else if (notification === "PRINT_PHOTO") {
			this.printPhoto(payload);
		} else if (notification === "UPLOAD_PHOTO") {
			this.uploadToGoogleDrive(payload.path, payload.fileName, payload.folderId, () => {
				try {
					fs.unlinkSync(payload.path);
					console.log(`[MMM-LiveCamera] Successfully deleted local final file: ${payload.path}`);
				} catch (e) {
					console.error(`[MMM-LiveCamera] Error deleting local file: ${e}`);
				}
			});
		}
	},

	// --- FUNKCJA OBLICZAJĄCA ZOOM (ROI) ---
	getRoi: function(zoomFactor) {
		const zoom = zoomFactor || 1.0;
		if (zoom <= 1.0) return null; 

		// Obliczamy środek sensora
		const size = 1.0 / zoom;
		const start = (1.0 - size) / 2;

		// Format: x,y,width,height
		return `${start},${start},${size},${size}`;
	},

	takePicture: function (config) {
		console.log("[MMM-LiveCamera] Taking a high-resolution photo...");
		const selfiePath = path.resolve(global.root_path, config.selfiePath);
		if (!fs.existsSync(selfiePath)) {
			try {
				fs.mkdirSync(selfiePath, { recursive: true });
			} catch (e) {
				console.error("[MMM-LiveCamera] Could not create selfie path:", e);
				return;
			}
		}
		const timestamp = new Date().getTime();
		const rawFileName = `selfie_raw_${timestamp}.jpg`;
		const finalFileName = `selfie_template_${timestamp}.jpg`;
		const rawFilePath = path.join(selfiePath, rawFileName);
		const finalFilePath = path.join(selfiePath, finalFileName);
		
		let command = `rpicam-still -o "${rawFilePath}" --width ${config.photo_width || 4608} --height ${config.photo_height || 2592} --timeout 1 --vflip 1 --nopreview`;
		
		if (config.hflip) { command += " --hflip"; }

		// --- ZASTOSOWANIE ZOOMU ---
		const roi = this.getRoi(config.zoom);
		if (roi) {
			command += ` --roi ${roi}`;
		}
		
		console.log("[MMM-LiveCamera] Executing picture command:", command);
		
		exec(command, (error, stdout, stderr) => {
			if (error) {
				console.error(`[MMM-LiveCamera] Error taking picture: ${error.message}`);
				return;
			}
			
			if (config.template && config.template.enabled) {
				this.applyTemplate(rawFilePath, finalFilePath, config, (success) => {
					if (success) {
						try {
							if (fs.existsSync(rawFilePath)) {
								fs.unlinkSync(rawFilePath);
								console.log(`[MMM-LiveCamera] Deleted raw intermediate file: ${rawFilePath}`);
							}
						} catch (e) {
							console.warn(`[MMM-LiveCamera] Failed to delete raw file: ${e}`);
						}
						// ----------------------------------------------

						this.sendSocketNotification("PICTURE_SAVED", { path: finalFilePath });
					} else {
						// W razie błędu ImageMagick, wyślij surowe zdjęcie (więc go NIE usuwamy)
						this.sendSocketNotification("PICTURE_SAVED", { path: rawFilePath });
					}
				});
			} else {
				// Jeśli szablon jest wyłączony, od razu wyślij surowe zdjęcie (zostanie usunięte dopiero po Uploadzie w innej funkcji)
				this.sendSocketNotification("PICTURE_SAVED", { path: rawFilePath });
			}
		});
	},

	applyTemplate: function(inputPath, outputPath, config, callback) {
		const t = config.template;
		const borderColor = t.border_color || "white";
		const borderWidth = t.border_width || 50;
		const logoPath = path.resolve(global.root_path, t.logo_path);
		const logoPosition = t.logo_position || "southeast";
		const logoMargin = t.logo_margin || 20;

		let magickCommand = `convert "${inputPath}" `; 
		magickCommand += `-bordercolor "${borderColor}" -border ${borderWidth}x${borderWidth} `;
		
		if (fs.existsSync(logoPath)) {
			magickCommand += `"${logoPath}" -gravity ${logoPosition} -geometry +${logoMargin}+${logoMargin} -composite `;
		}
		
		magickCommand += `"${outputPath}" `;

		console.log("[MMM-LiveCamera] Applying template with ImageMagick...");
		exec(magickCommand, (error, stdout, stderr) => {
			if (error) {
				console.error(`[MMM-LiveCamera] ImageMagick failed: ${error.message}`);
				callback(false);
				return;
			}
			console.log(`[MMM-LiveCamera] Final photo with template saved to: ${outputPath}`);
			callback(true);
		});
	},

	printPhoto: function(payload) {
		if (!payload.printerName) {
			console.error("[MMM-LiveCamera] Printer name is not configured.");
			return;
		}
		if (!fs.existsSync(payload.path)) {
			console.error(`[MMM-LiveCamera] Print failed. File not found: ${payload.path}`);
			return;
		}
		const command = `lp -d ${payload.printerName} -o media=A5 "${payload.path}"`;

		console.log(`[MMM-LiveCamera] Executing print command: ${command}`);
		exec(command, (error, stdout, stderr) => {
			if (error) {
				console.error(`[MMM-LiveCamera] Printing failed: ${error.message}`);
				return;
			}
			console.log("[MMM-LiveCamera] Print command sent successfully.");
		});
	},

	uploadToGoogleDrive: async function(filePath, fileName, folderId, callback) {
		if (!folderId) {
			console.warn("[MMM-LiveCamera] Google Drive Folder ID not set.");
			if (callback) callback();
			return;
		}
		try {
			const credentials = JSON.parse(fs.readFileSync(path.join(__dirname, "credentials.json")));
			const token = JSON.parse(fs.readFileSync(path.join(__dirname, "token.json")));
			const { client_secret, client_id, redirect_uris } = credentials.installed;
			const oAuth2Client = new OAuth2Client(client_id, client_secret, redirect_uris[0]);
			oAuth2Client.setCredentials(token);
			const drive = google.drive({ version: "v3", auth: oAuth2Client });
			const fileMetadata = { name: fileName, parents: [folderId] };
			const media = { mimeType: "image/jpeg", body: fs.createReadStream(filePath) };
			console.log(`[MMM-LiveCamera] Uploading ${fileName} to Google Drive...`);
			const response = await drive.files.create({ resource: fileMetadata, media: media, fields: "id" });
			console.log(`[MMM-LiveCamera] File uploaded successfully. File ID: ${response.data.id}`);
		} catch (err) {
			console.error("[MMM-LiveCamera] Error during Google Drive upload:", err);
		} finally {
			if (callback) callback();
		}
	},
});
