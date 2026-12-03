# App Store listing update (Karl, 2 Dec 2026): new screenshots + What's New,
# attached to an uploaded build, optionally submitted for review.
# Driven by appstore/submission.json; run by .github/workflows/appstore-submit.yml.
require "json"
require "fileutils"

platform :ios do
  desc "Upload screenshots + What's New for a version; submit when submission.json says so"
  lane :store do
    repo = File.expand_path("..", MOBILE_DIR) # MOBILE_DIR is <repo>/mobile
    cfg = JSON.parse(File.read(File.join(repo, "appstore/submission.json")))

    api_key = app_store_connect_api_key(
      key_id: ENV["ASC_KEY_ID"],
      issuer_id: ENV["ASC_ISSUER_ID"],
      key_filepath: ENV["ASC_KEY_PATH"],
      in_house: false
    )

    # deliver reads screenshots from <dir>/<locale>/ and picks the device slot
    # from each image's pixel size (1320x2868 = iPhone 6.9", 2064x2752 = iPad 13").
    shots_dir = File.join(MOBILE_DIR, "fastlane/screenshots_upload")
    FileUtils.rm_rf(shots_dir)
    FileUtils.mkdir_p(File.join(shots_dir, "en-US"))
    src = File.join(repo, "appstore/screenshots")
    cfg["screenshots"].each_with_index do |name, i|
      %w[iphone-6.9 ipad-13].each do |dev|
        f = File.join(src, "#{dev}-#{name}.jpg")
        UI.user_error!("missing #{f}") unless File.exist?(f)
        FileUtils.cp(f, File.join(shots_dir, "en-US", format("%s-%02d-%s.jpg", dev, i + 1, name)))
      end
    end

    submit = cfg["submit"] == true
    deliver(
      api_key: api_key,
      app_identifier: APP_IDENTIFIER,
      app_version: cfg["version"],
      build_number: cfg["build"],
      skip_binary_upload: true,
      skip_app_version_update: false,
      screenshots_path: shots_dir,
      overwrite_screenshots: true,
      skip_metadata: false,
      metadata_path: File.join(MOBILE_DIR, "fastlane/metadata_empty"),
      release_notes: { "en-US" => cfg["whats_new"] },
      force: true,
      run_precheck_before_submit: false,
      submit_for_review: submit,
      automatic_release: true,
      submission_information: {
        add_id_info_uses_idfa: false,
        export_compliance_uses_encryption: false
      }
    )
    UI.success(submit ? "Submitted #{cfg['version']} (#{cfg['build']}) for review" : "Listing updated; not submitted")
  end
end
