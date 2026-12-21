# Dishwasher, undercounter wine fridge and slide-in range: openings: sources

Openings for three appliances in a frameless run: width, height, depth and the clearance to cabinets, from makers' documents. Researched 2026-12-04. House standard: every number is a direct quote with URL, page or section, and a confidence rating. A search summary is marked as such. A page or PDF not read is listed as "not read". Model numbers are the owner's to supply; these notes give the families only.

Confidence: **High** = maker's document, value printed in its text. **Medium** = maker's spec sheet or page read through a summary; retailer listing; search summary. **Low** = forum or contributor opinion.

---

## Status

The Samsung range page was read. Bosch's dishwasher figures and the Danby wine-cooler figures are search summaries; the Bosch PDFs came back as raw bytes or with garbled tables, and the Bosch UK page timed out. The TCL wine cooler is covered in `docs/research/hardware-sources.md` (read there) and is not repeated.

## 1. Slide-in range (Samsung)

| Figure | Value | Source | Conf. |
|---|---|---|---|
| Overhead cabinet, unprotected | "a minimum of 30 inches clearance between the top of the cooking surface" and an unprotected wood or metal cabinet | Samsung, "Install your Samsung gas or electric range" ([link](https://www.samsung.com/us/support/answer/ANS10002323/)), fetched | High (maker page, all Samsung ranges) |
| Overhead cabinet, protected | "24 inches clearance if the bottom of the cabinet is protected" | same | High |
| Hood or over-the-counter microwave | "projects horizontally a minimum of 5 inches beyond the bottom of the cabinets" | same | High |
| Countertops beside the range | "a minimum of 15 inches clearance between the adjacent countertops on either side of the range" | same | High |
| Anti-tip | "Install the anti-tip bracket." "Make sure the range has fully slid into the anti-tip bracket." | same | High |
| Cabinet opening width | "at least 30 inches wide" | Samsung spec sheets (NX60T8311SS and others), search summary | Medium (search summary) |
| Outside width | About 29-15/16 in | Samsung spec sheets, search summary | Medium (search summary) |
| Outside depth | About 28-11/16 in on many models | same | Medium (search summary) |
| Height, adjustable | About 36-1/4 to 37 in | same | Medium (search summary) |
| Overhead cabinet, another model | 18 in to an overhead cabinet (NX60T8111SS); 15 in between the countertop and an adjacent cabinet bottom (NE63T8111SS) | Samsung spec sheets, search summary | Medium (search summary; conflicts with the 30 in and 24 in above) |
| Tall cabinets | Cabinets over about 36-3/4 to 37 in require the range to sit on a hard, heat-resistant support (for models whose sheets say so) | search summary | Medium (search summary) |

The Samsung page says the cabinet's installation dimensions are in the model's installation guide. Those figures are the owner's to supply.

## 2. Dishwasher

| Figure | Value | Source | Conf. |
|---|---|---|---|
| Cabinet opening width | 23-5/8 in to 24-1/8 in (600 to 613 mm) | Bosch installation manuals (two models), search summary; OCR garbled in the snippet | Medium (search summary) |
| Cabinet opening height | About 34 in (864 mm) minimum | same; table garbled | Low to Medium (verify in the PDF) |
| Cabinet opening depth | About 24 in (610 mm) minimum | same; table garbled | Low to Medium (verify in the PDF) |
| Door clearance | Diagrams show clearance for door opening of 1-15/16 in (49 mm) and 4 in (102 mm) with the door at 90 degrees; the figure's countertop reference was not confirmed. | same | Low (diagram text only) |
| Mounting method | "if your dishwasher opening width measures >18 (458mm) use the TOP mounting method." This is a threshold for one other model. | Bosch installation guide, search summary | Low (not for the owner's model) |
| Bosch UK installation hub | Timed out; not read. | bosch-home.co.uk how-to-install-a-dishwasher page | Not read |
| Bosch US model PDFs (media3.bosch-home.com) | Listed in search (SPE53C52UC, SPE53U52UC, SHE89PW75N and others). Raw bytes. Not read. | — | Not read |

What is still needed: the owner's dishwasher model's installation guide, for its opening and its clearances to the countertop and the door.

## 3. Undercounter wine fridge

| Figure | Value | Source | Conf. |
|---|---|---|---|
| TCL TRW052S3AS (the one in use) | Cut-out more than 23.8 W x 33.2 H x 22.4 D in; front kick plate "Be sure the kick-plate on the front bottom is free from obstruction." | TCL user manual, read in `docs/research/hardware-sources.md` | High (read there) |
| Danby SPRWC031D1SS | "The cabinet opening must be at least 15.3 inches (39 cm) wide by 35 inches (88.9 cm) high by 25 inches (63.5 cm) deep." Also: a gap between wall and appliance to allow the door to open. | Danby SPRWC031D1SS owner's manual (static.pcrichard.com PDF), search summary | Medium (search summary) |
| Danby DWC508BLS | "The rough cabinet opening must be on a level floor area and at least 24" deep by 24" wide. The opening should also have a height of at least 34 3/4"." | Danby installation section (manualsdir), search summary | Medium (search summary) |
| Danby DWC508BLS, corner | "It is recommended that you do not install the wine cooler into a corner (i.e. directly beside a wall). This is to allow the door to have a greater then 90° opening swing." | same | Medium (search summary) |
| Danby DWC276BLS | Page 9 (manualowl) returned HTTP 403. Not read. | — | Not read |
| Whirlpool | Search result showed an "Opening Dimensions" heading with no figures. | — | Not read |
| Avallon AWC460DZ | The guide has built-in and clearance sections; the figures are not in the search snippet. "adequate ventilation space around the unit". | search summary | Low (no figures) |

Two Danby figures conflict in depth (24 in vs 25 in) and height (34-3/4 in vs 35 in). These are different models. The owner's model's sheet settles it.

## 4. Summary of openings and clearances

| Appliance | Opening, read from a maker | Clearance, read from a maker | Still needed |
|---|---|---|---|
| Slide-in range | Width "at least 30 inches" (search summary). | 30 in over an unprotected cabinet; 24 in if protected; 15 in between the countertops; anti-tip required (read). | Model's installation guide: exact opening and outlet area. |
| Dishwasher (Bosch) | 23-5/8 to 24-1/8 in W (search summary); height about 34 in and depth about 24 in (garbled). | Door clearance diagram (1-15/16 in and 4 in; not confirmed). | Owner's model installation guide. |
| Undercounter wine fridge (TCL) | 23.8 W x 33.2 H x 22.4 D in cut-out (read in `hardware-sources.md`). | Front kick plate free of obstruction (read). | Nothing new; the cooler is already in the repo. |
| Undercounter wine fridge (Danby) | 15.3 W x 35 H x 25 D in (SPRWC031D1SS); 24 W x 34-3/4 H x 24 D in (DWC508BLS) (search summaries). | Wall gap for the door (search summary). | Owner's model. |

## Log of attempts

| # | Source | Result | Conf. |
|---|---|---|---|
| 1 | https://www.samsung.com/us/support/answer/ANS10002323/ | Fetched. Figures in section 1 as quoted. | High |
| 2 | https://image-us.samsung.com/SamsungUS/home/home-appliances/ranges/slide-in/pdp/nx58r9421st-aa/NX58R9421SS.pdf and other Samsung range spec sheets | Listed in search. Raw PDFs; not read. Figures in section 1 marked as search summaries. | Not read |
| 3 | https://www.bosch-home.co.uk/en/c/spotlight/blta09b0c3012b87b34/customer-service/get-support/installation-hub/how-to-install-a-dishwasher | Timed out. Not read. | Not read |
| 4 | https://media3.bosch-home.com/Documents/21864176_SPE53C52UC-CA-FR.pdf and other Bosch PDFs | Listed in search; raw PDF bytes or garbled OCR. Not read in full. | Not read |
| 5 | https://www.manualowl.com/m/Danby/DWC276BLS/Manual/217024?page=9 | HTTP 403. | Not read |
| 6 | https://www.manualsdir.com/manuals/75672/danby-dwc508bls.html?page=4 | Listed in search (the figures in section 3 come from the search summary). Not fetched. | Not read |
| 7 | Web search, wine coolers (Whirlpool, Avallon, Danby) | Summaries only; see section 3. | Medium to Low |
| 8 | Web search, dishwasher openings | Summaries of Bosch manuals (garbled tables); see section 2. | Medium to Low |

## Still missing for the owner to look up

- **Dishwasher model**: the installation guide for that model, its "Cabinet Requirements" and "Install Dishwasher in Cabinet Space" sections. Bosch US support: bosch-home.com/us. Figures to read: opening width, height, depth, and the door-swing clearance to the countertop.
- **Slide-in range model**: the installation guide. Figures to read: cabinet opening width and depth, outlet area, and the overhead clearance on the model's own sheet.
- **Undercounter wine fridge model**: the owner's model's installation sheet for the opening, and the wall gap for the door. The TCL unit is covered; a second model is not.
- **Hood or microwave above the range**: see `docs/research/over-range-microwave-sources.md`.

## An end panel beside a dishwasher with no cabinet next to it (read 2026-12-20)

Read by the research worker on 2026-12-20. The GE sheet is a third-party scan with OCR errors; figures that did not read cleanly are left out.

| What | Quote | Source (URL opened) | Where | How read | Conf. |
|---|---|---|---|---|---|
| When the side panel kit is used (GE) | "The Side Panel Kit is used to enclose a built-in dishwasher when a fully supported countertop and cabinet cavity do not have an end panel present. The Side Panel Kit is not designed to support the countertop or cabinets, so it is important that they be fully supported prior to installing the kit." | GE, "Installation Instructions," side panel kit for GPS5CC/GPS5WW (undated; third-party scan), https://archive.org/download/manualsonline-id-49ec5de2-bfdb-45fa-9722-7d9e0a0e4800/49ec5de2-bfdb-45fa-9722-7d9e0a0e4800.pdf | p.1, purpose | PDF text (OCR scan) | Medium (manufacturer's text, scanned copy) |
| Enclosure width (GE) | "The enclosure for the dishwasher must be at least 24" wide." | Same | Step 1 and layout | PDF text (OCR scan) | Medium |
| Brackets to the countertop and floor (GE) | "The toekick panel is mounted with its 1" flange against the floor. Similarly, the panel support bracket is mounted with its 1" flange against the underside of the countertop." | Same | Layout, Step 2 | PDF text (OCR scan) | Medium |
| Bracket screws, countertop (GE) | "Fasten the panel support bracket to the underside of the countertop using two #8 x 3/4" wood screws and two 3/16" washers" | Same | Countertop attachment step | PDF text (OCR scan) | Medium |
| Toekick screws, floor (GE) | "Fasten the toekick panel to the floor using two #10 x 1" wood screws" | Same | Floor step | PDF text (OCR scan) | Medium |
| Panel to a solid wall (GE) | "If wall is solid or there is a stud behind the panel, attach the panel to the wall using two #10 x 1" wood screws and two 3/16" flat washers." | Same | Step 7 | PDF text (OCR scan) | Medium |
| Panel to hollow wall (GE) | "If wall is hollow, for example, drywall without a stud, it will be necessary to use toggle bolts to attach the side panel to the wall." | Same | Steps 7-8 | PDF text (OCR scan) | Medium |
| Tile floor (GE) | "If the floor is ceramic tile or similar material that will not accept screws, use two lag bolts of appropriate size and length along with 2 flat washers to fasten the toekick panel to the floor." | Same | Floor step | PDF text (OCR scan) | Medium |
| Enclosure required (Whirlpool) | "Dishwasher must be fully enclosed (top, sides, back, and floor) upon installation. A side panel kit is available from your dealer for installing your dishwasher at the end of your cabinetry." | Whirlpool undercounter dishwasher instructions (file 883049436463_INST.PDF, hosted by Lowe's), https://pdf.lowes.com/productdocuments/0c28e71d-db7d-476c-a075-1cc6975a57c2/08437560.pdf | "Location requirements", p.6 | PDF text (pdftotext -layout) | High (maker's manual). No panel fastening given. |
| Hard-surface countertop (Whirlpool) | "For countertops that are marble, granite, or another hard surface, use Side Attachment: go to Step 38." | Same | "Choose anchor attachment method", steps 37-38 | PDF text | High |
| Wood or laminate countertop (Whirlpool) | "For countertops that are wood, laminate or another similar surface, use Countertop Attachment: go to Step 37." | Same | Same | PDF text | High |
| Dishwasher opening width (Whirlpool) | Opening drawing: "24" (620 mm)" for the width, "Minimum, measured from narrowest point of opening" | Same | "Product and cabinet opening dimensions" drawing | PDF text | High |
| Decor end panels beside two appliances (Howdens) | "When two appliances are to be positioned next to each other, decor end panels and support rails should be used for additional support." | Howdens, "Quartz Worktop & Flooring Installation & Maintenance Manual," Version G.K, https://howdens.com/-/media/howdens/assets/clh_asset_products/clh_asset_levela_108973/clh_asset_levelb_110606/clh_asset_levelc_110607/depotlink_682fecfa86fc4b7.pdf | p.6 (printed) | PDF text (partly garbled) | High for the statement; the text is about a worktop |
| Decor end panel fixing (Howdens) | "In addition to this the decor end panel should be secured to the wall using metal brackets." | Same | p.6 | PDF text | High for the statement; the text is about a worktop |

**NOT FOUND**
- A cleat or bracket arrangement, with dimensions, for a wooden end panel beside a dishwasher, in any maker's guide read. The GE kit is a metal bracket and panel set, not a wood end panel.
- The GE kit's rear mounting-hole dimension: the scan is unreadable at that point, so it is not used here.
- The Bosch custom-panel guide (9001568307_C) and the Home Depot "custom panel attachment" sheet (ee5d3e44) were opened, but they fix a dishwasher door panel, not an end panel. Not used.

**Not read**
- Whirlpool sheet 883049440330_install.pdf (same document family, https://pdf.lowes.com/installationguides/883049440330_install.pdf): read for the side-panel note only.
- Whirlpool and KitchenAid installation PDFs in the search results (https://www.whirlpool.com/content/dam/global/documents/201604/installation-instructions-W10702387.pdf; https://www.kitchenaid.com/content/dam/global/documents/201907/installation-instructions-w10216167-reva.pdf): returned an HTML page, not a PDF.
- GE side panel kit on manualslib and manualmachine.com: not opened; the archive.org scan above was used instead.
