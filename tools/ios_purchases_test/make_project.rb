# Makes PurchasesTest.xcodeproj: a small app and its test that compile the
# app's own ios/App/App/PurchasesPlugin.swift and ask it the way the app does,
# against Apple's test store on a simulator (ios/App/Products.storekit).
# Nothing here ends up in the app.
#
# Run on GitHub's Mac by .github/workflows/ios-purchases-test.yml. It needs the
# xcodeproj gem, which comes with the CocoaPods those Macs already have.
require 'xcodeproj'

# The app's own version (ios/App/CapApp-SPM/Package.swift).
spm = File.read(File.join(__dir__, '../../ios/App/CapApp-SPM/Package.swift'))
CAPACITOR = spm[/capacitor-swift-pm\.git", exact: "([\d.]+)"/, 1] or abort 'no Capacitor version in Package.swift'

project = Xcodeproj::Project.new(File.join(__dir__, 'PurchasesTest.xcodeproj'))
# iOS 17: the test store's purchase call needs it; the app itself supports 15.
host = project.new_target(:application, 'Host', :ios, '17.0', nil, :swift)
tests = project.new_target(:unit_test_bundle, 'Tests', :ios, '17.0', nil, :swift)
tests.add_dependency(host)

package = project.new(Xcodeproj::Project::Object::XCRemoteSwiftPackageReference)
package.repositoryURL = 'https://github.com/ionic-team/capacitor-swift-pm.git'
package.requirement = { 'kind' => 'exactVersion', 'version' => CAPACITOR }
project.root_object.package_references << package
%w[Capacitor Cordova].each do |name|
  product = project.new(Xcodeproj::Project::Object::XCSwiftPackageProductDependency)
  product.package = package
  product.product_name = name
  host.package_product_dependencies << product
  linked = project.new(Xcodeproj::Project::Object::PBXBuildFile)
  linked.product_ref = product
  host.frameworks_build_phase.files << linked
end

host.add_file_references([project.new_file('Host/HostApp.swift'),
                          project.new_file('../../ios/App/App/PurchasesPlugin.swift')])
tests.add_file_references([project.new_file('Tests/RenewalTests.swift')])
tests.add_resources([project.new_file('../../ios/App/Products.storekit')])

[host, tests].each do |target|
  # The gem links a Foundation.framework by the path of an older SDK; Swift links it by itself.
  target.frameworks_build_phase.files.select { |f| f.display_name == 'Foundation.framework' }.each(&:remove_from_project)
  target.build_configurations.each do |config|
    config.build_settings.update(
      'PRODUCT_NAME' => '$(TARGET_NAME)',
      'PRODUCT_BUNDLE_IDENTIFIER' => "io.yardscout.purchasestest.#{target.name.downcase}",
      'SWIFT_VERSION' => '5.0',
      'GENERATE_INFOPLIST_FILE' => 'YES',
      'ENABLE_TESTABILITY' => 'YES'
    )
  end
end
tests.build_configurations.each do |config|
  config.build_settings.update('TEST_HOST' => '$(BUILT_PRODUCTS_DIR)/Host.app/Host', 'BUNDLE_LOADER' => '$(TEST_HOST)')
end
project.save

scheme = Xcodeproj::XCScheme.new
scheme.configure_with_targets(host, tests)
scheme.save_as(project.path, 'Host')
puts "made #{project.path.basename} with Capacitor #{CAPACITOR}"
